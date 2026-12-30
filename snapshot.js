import { DatabaseSync, backup } from "node:sqlite";
import { chmodSync } from "node:fs";

export function verifySnapshot(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    db.prepare("SELECT id FROM players LIMIT 1").get();
    // Check the application records as well as SQLite's page structure.
    const columns = db.prepare("PRAGMA table_info(players)").all();
    if (
      columns.some((c) => c.name === "data") &&
      db
        .prepare(
          `
      SELECT 1 FROM players WHERE CASE WHEN json_valid(data)
      THEN json_extract(data,'$.id') IS NOT id ELSE 1 END LIMIT 1`,
        )
        .get()
    )
      throw Error("Invalid player record");
    if (db.prepare("PRAGMA user_version").get().user_version >= 1) {
      for (const table of ["sessions", "accounts"]) {
        if (
          db
            .prepare(
              `SELECT 1 FROM ${table} AS t WHERE NOT EXISTS
          (SELECT 1 FROM players AS p WHERE p.id=t.player) LIMIT 1`,
            )
            .get()
        )
          throw Error("Missing account profile");
      }
    }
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
