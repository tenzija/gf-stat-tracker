import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs, parseEnv } from "node:util";
import { pathToFileURL } from "node:url";
import { MongoClient } from "mongodb";
import { gift } from "../src/lib/gift.ts";

export async function initializeFreshDatabase(client, plan, databaseName, sourceDatabase) {
  if (databaseName === sourceDatabase || !/^[a-zA-Z0-9_-]{1,63}$/.test(databaseName)) {
    throw new Error("The fresh database must have its own valid name.");
  }
  const db = client.db(databaseName);
  const marker = await db.collection("provisioning").findOne({ _id: "fresh_start" });
  if (marker && marker.instanceId !== plan.instanceId) {
    throw new Error("This database belongs to another setup. Nothing was changed.");
  }
  if (!marker && (await db.listCollections({}, { nameOnly: true }).toArray()).length) {
    throw new Error("The target database already contains collections. Nothing was changed.");
  }
  if (!marker) {
    await db.collection("provisioning").insertOne({
      _id: "fresh_start",
      instanceId: plan.instanceId,
      createdAt: new Date(),
    });
  }
  await db.collection("boards").updateOne(
    { _id: "main" },
    {
      $setOnInsert: {
        name: plan.name,
        dedication: plan.dedication,
        positiveCount: 0,
        negativeCount: 0,
        totalStickers: 0,
      },
    },
    { upsert: true },
  );
}

function envText(values) {
  return (
    Object.entries(values)
      .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
      .join("\n") + "\n"
  );
}

async function main() {
  const { values } = parseArgs({
    options: { project: { type: "string" }, "prepare-only": { type: "boolean", default: false } },
  });
  const project = values.project;
  if (!project || !/^[a-z0-9][a-z0-9-]{0,35}$/.test(project)) {
    throw new Error(
      "Use --project followed by a new lowercase project name (up to 36 characters).",
    );
  }
  const directory = resolve("data", "fresh-start", project);
  mkdirSync(directory, { recursive: true });
  const originalPath = resolve(directory, "previous.env.local");
  if (!existsSync(originalPath)) {
    writeFileSync(originalPath, readFileSync(".env.local"), { mode: 0o600, flag: "wx" });
  }
  const original = parseEnv(readFileSync(originalPath, "utf8"));
  const currentText = readFileSync(".env.local", "utf8");
  const current = parseEnv(currentText);
  const uri = current.MONGODB_URI?.trim() || "";
  const completeConnection =
    /^mongodb(?:\+srv)?:\/\//.test(uri) && !uri.includes("*****") && !uri.includes("<");
  if (!values["prepare-only"] && !completeConnection) {
    throw new Error("Set a complete MONGODB_URI in .env.local before continuing.");
  }
  const planPath = resolve(directory, "plan.json");
  let plan;
  if (existsSync(planPath)) {
    plan = JSON.parse(readFileSync(planPath, "utf8"));
    if (plan.project !== project) throw new Error("Saved setup does not match this project.");
  } else {
    const database = `love_${project.replaceAll("-", "_")}_${randomBytes(4).toString("hex")}`;
    plan = {
      project,
      instanceId: randomUUID(),
      name: gift.name,
      dedication: gift.dedication,
      productionDatabase: database,
      developmentDatabase: `${database}_dev`,
      appUrl: `https://${project}.vercel.app`,
    };
    writeFileSync(planPath, JSON.stringify(plan, null, 2) + "\n", { mode: 0o600, flag: "wx" });
  }
  const accessPath = resolve(directory, "owner-access.txt");
  const productionPath = resolve(directory, ".env.production");
  if (!existsSync(productionPath)) {
    if (existsSync(accessPath)) {
      throw new Error(
        "An incomplete credential setup exists. Preserve owner-access.txt before retrying.",
      );
    }
    const password = randomBytes(24).toString("base64url");
    const salt = randomBytes(16).toString("hex");
    const passwordHash = `scrypt:${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
    writeFileSync(
      accessPath,
      `LOVE ARCADE — ${plan.name}\n\nSite: ${plan.appUrl}\nPassword: ${password}\n\nOpen Owner access in the footer and use this password.\nGenerate her new private invitation from Owner mode. Old invitations do not grant access here.\nSave this password in your password manager, then delete this file.\n`,
      { mode: 0o600, flag: "wx" },
    );
    writeFileSync(
      productionPath,
      envText({
        APP_URL: plan.appUrl,
        GIFT_NAME: plan.name,
        GIFT_DEDICATION: plan.dedication,
        MONGODB_URI: completeConnection ? uri : "",
        MONGODB_DB: plan.productionDatabase,
        OWNER_PASSWORD_HASH: passwordHash,
        TRUST_PROXY: "false",
      }),
      { mode: 0o600, flag: "wx" },
    );
  }
  const production = {
    ...parseEnv(readFileSync(productionPath, "utf8")),
    MONGODB_URI: completeConnection ? uri : "",
  };
  if (production.MONGODB_DB !== plan.productionDatabase || production.GIFT_NAME !== plan.name) {
    throw new Error("Saved configuration differs from the setup plan. Nothing was reset.");
  }
  if (
    current.MONGODB_DB !== original.MONGODB_DB &&
    current.MONGODB_DB !== plan.developmentDatabase
  ) {
    throw new Error(
      "Local configuration now points elsewhere. Preserved it; no database changes were made.",
    );
  }
  if (!values["prepare-only"]) {
    const client = new MongoClient(production.MONGODB_URI, {
      serverSelectionTimeoutMS: 8_000,
      connectTimeoutMS: 8_000,
    });
    try {
      await client.connect();
      for (const name of [plan.productionDatabase, plan.developmentDatabase]) {
        await initializeFreshDatabase(client, plan, name, original.MONGODB_DB || "love_arcade");
      }
    } finally {
      await client.close();
    }
  }
  if (readFileSync(".env.local", "utf8") !== currentText) {
    throw new Error(
      ".env.local changed during setup. Your edits were preserved; rerun to continue.",
    );
  }
  writeFileSync(productionPath, envText(production), { mode: 0o600 });
  writeFileSync(
    ".env.local",
    envText({
      ...production,
      APP_URL: "http://localhost:3000",
      MONGODB_URI: uri,
      MONGODB_DB: plan.developmentDatabase,
    }),
    { mode: 0o600 },
  );
  if (values["prepare-only"]) {
    console.log(
      `Configuration prepared for ${plan.name}. No database connection or verification was performed.`,
    );
    console.log(
      "Set a complete MONGODB_URI before running the app or deploying. A new database initializes on first use.",
    );
  } else {
    console.log(
      `Fresh setup ready for ${plan.name}. Existing data and credentials were preserved.`,
    );
  }
  console.log(`Production database: ${plan.productionDatabase}`);
  console.log(`Separate local database: ${plan.developmentDatabase}`);
  console.log(`Private owner password: data/fresh-start/${project}/owner-access.txt`);
  console.log(`Private Vercel environment: data/fresh-start/${project}/.env.production`);
  console.log("Rerunning this command preserves all progress and reuses the same credentials.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(
      error?.name === "Error"
        ? error.message
        : `Fresh setup failed (${error?.name || "UnknownError"}). Check MongoDB connectivity and permissions.`,
    );
    process.exitCode = 1;
  });
}
