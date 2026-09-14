import { randomBytes, scryptSync } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const envPath = resolve(".env.local");
if (existsSync(envPath)) {
  console.log(".env.local already exists. Existing credentials were preserved.");
  process.exit(0);
}
const password = randomBytes(18).toString("base64url");
const salt = randomBytes(16).toString("hex");
const hash = scryptSync(password, salt, 64).toString("hex");
mkdirSync("data", { recursive: true });
writeFileSync(
  envPath,
  `OWNER_PASSWORD_HASH=scrypt:${salt}:${hash}\nAPP_URL=http://localhost:3000\nMONGODB_URI=\nMONGODB_DB=love_arcade\nTRUST_PROXY=false\n`,
  { mode: 0o600 },
);
writeFileSync(
  "data/owner-access.txt",
  `LOVE ARCADE — OWNER ACCESS\n\nPassword: ${password}\n\nOpen the app, choose Owner access in the footer, and enter this password.\nStore this password in your password manager, then delete this file.\nDo not share it with visitors. This file and .env.local are excluded from Git.\n`,
  { mode: 0o600 },
);
console.log("Owner access created. Your private password is in data/owner-access.txt.");
console.log(
  "Store it in your password manager. Set MONGODB_URI in .env.local, then run npm run dev.",
);
