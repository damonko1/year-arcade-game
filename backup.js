import { mkdirSync, mkdtempSync } from "node:fs";
import { dirname, join } from "node:path";
import { snapshot } from "./snapshot.js";

const source = process.env.DB || "recall.sqlite";
const root = process.env.BACKUP_DIR || join(dirname(source), "backups");
mkdirSync(root, { recursive: true, mode: 0o700 });
const folder = mkdtempSync(
  join(root, new Date().toISOString().slice(0, 10) + "-"),
);
const path = join(folder, "recall.sqlite");
await snapshot(source, path);
console.log(path);
