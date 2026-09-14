import { resolve } from "node:path";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";

// Always start an isolated loopback replica set. Never use MONGODB_URI from .env.
export async function startTestMongo() {
  return MongoMemoryReplSet.create({
    binary: { downloadDir: resolve("test-results/mongodb-binaries") },
    replSet: {
      count: 1,
      ip: "127.0.0.1",
      storageEngine: "wiredTiger",
      spawn: { windowsHide: true },
    },
  });
}
