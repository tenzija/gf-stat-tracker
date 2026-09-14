import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { database, closeDatabase } from "../src/lib/database";
import { importSqlite } from "./lib/import-sqlite";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const source = resolve(process.env.SQLITE_IMPORT_PATH || "./data/love-arcade.sqlite");
async function main() {
  if (!existsSync(source)) {
    console.log("No legacy SQLite file found. No import is needed.");
    return;
  }
  try {
    const result = await importSqlite(source, await database());
    console.log(
      result.imported
        ? "Legacy board imported into MongoDB."
        : "This exact legacy board was already imported; no changes made.",
    );
    console.log(
      `Preserved ${result.stickers} stickers and ${result.milestones} milestones. The SQLite source file was not modified.`,
    );
    console.log("Use the same owner password to sign in again.");
  } catch (error) {
    if (
      error instanceof Error &&
      /^(Import stopped:|The legacy|The database|Configure a complete)/.test(error.message)
    )
      console.error(error.message);
    else
      console.error(
        "Import failed. Check the database connection and legacy file; no credentials have been printed.",
      );
    process.exitCode = 1;
  } finally {
    await closeDatabase();
  }
}
void main();
