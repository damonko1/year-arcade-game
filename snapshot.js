import { DatabaseSync, backup } from "node:sqlite";
import { chmodSync } from "node:fs";

export function verifySnapshot(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    db.prepare("SELECT id FROM players LIMIT 1").get();
    if (db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
      throw Error("SQLite verification failed");
  } finally {
    db.close();
  }
}

export async function snapshot(source, path) {
  const db = new DatabaseSync(source, { readOnly: true, timeout: 5000 });
  try {
    await backup(db, path);
    chmodSync(path, 0o600);
    verifySnapshot(path);
  } finally {
    db.close();
  }
}
