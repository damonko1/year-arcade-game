import { DatabaseSync, backup } from "node:sqlite";
import { chmodSync, mkdirSync, mkdtempSync } from "node:fs";
import { dirname, join } from "node:path";

const source = process.env.DB || "recall.sqlite";
const root = process.env.BACKUP_DIR || join(dirname(source), "backups");
const db = new DatabaseSync(source, { readOnly: true });
try {
  db.prepare("SELECT id FROM players LIMIT 1").get();
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const folder = mkdtempSync(
    join(root, new Date().toISOString().slice(0, 10) + "-"),
  );
  const path = join(folder, "recall.sqlite");
  await backup(db, path);
  chmodSync(path, 0o600);
  const copy = new DatabaseSync(path, { readOnly: true });
  try {
    if (copy.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
      throw Error("SQLite verification failed");
  } finally {
    copy.close();
  }
  console.log(path);
} finally {
  db.close();
}
