import { existsSync } from "node:fs";
import { MongoClient } from "mongodb";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
if (!process.env.MONGODB_URI) {
  console.error("Set MONGODB_URI in .env.local or your server environment first.");
  process.exit(1);
}
let client;
try {
  client = new MongoClient(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 8_000,
    connectTimeoutMS: 8_000,
  });
  await client.connect();
  const db = client.db(process.env.MONGODB_DB || "love_arcade");
  await db.command({ ping: 1 });
  const topology = await db.admin().command({ hello: 1 });
  if (!topology.setName && topology.msg !== "isdbgrid") throw new Error("ReplicaSetRequired");
  console.log("MongoDB authentication, ping, and transaction-capable topology verified.");
  console.log("This check did not write or delete any data.");
} catch (error) {
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
  console.error("MongoDB check failed.", {
    type: error instanceof Error ? error.name : "UnknownError",
    code,
  });
  console.error(
    "Check the connection string, Atlas database-user permissions, network access list, and DNS. A replica set or sharded cluster is required.",
  );
  process.exitCode = 1;
} finally {
  await client?.close();
}
