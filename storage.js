import { DatabaseSync } from "node:sqlite";
import { isAbsolute } from "node:path";
import { execFile } from "node:child_process";

export const playtest = process.env.PLAYTEST === "true";
const path = process.env.DB || "recall.sqlite";
if (process.env.NODE_ENV === "production" && !playtest && !isAbsolute(path))
  throw Error(
    "Saved production profiles require an absolute DB path on persistent storage",
  );

export const db = new DatabaseSync(path, { timeout: 1500 });
export function transaction(write) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const value = write();
    db.exec("COMMIT");
    return value;
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
}

const migrations = [
  // Version zero also covers the original unversioned playtest schema.
  `CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY, data TEXT);
   CREATE TABLE IF NOT EXISTS accounts(subject TEXT PRIMARY KEY, player TEXT UNIQUE);
   CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, player TEXT, expires INTEGER);
   CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
   ALTER TABLE players ADD COLUMN seen INTEGER NOT NULL DEFAULT 0;
   UPDATE players SET seen=unixepoch()*1000;
   CREATE INDEX player_activity ON players(seen);`,
  `CREATE TABLE counters(day TEXT,mode TEXT,name TEXT,amount INTEGER NOT NULL,
    PRIMARY KEY(day,mode,name));`,
];
const version = db.prepare("PRAGMA user_version").get().user_version;
if (version > migrations.length)
  throw Error("This database needs a newer game release");
if (db.prepare("PRAGMA quick_check").get().quick_check !== "ok")
  throw Error("Database integrity check failed");
transaction(() => {
  for (let i = version; i < migrations.length; i++)
    db.exec(migrations[i] + " PRAGMA user_version=" + (i + 1));
});

export function ready() {
  // Exercise the write path without persisting a probe or creating guests.
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec("UPDATE players SET seen=seen WHERE 0");
    db.prepare("SELECT 1 FROM players LIMIT 1").get();
  } finally {
    if (db.isTransaction) db.exec("ROLLBACK");
  }
}

function setting(name, max) {
  const n = Number(process.env[name] || 0);
  if (!Number.isInteger(n) || n < 0 || n > max) throw Error("Invalid " + name);
  return n;
}
const retention = setting("GUEST_RETENTION_DAYS", 3650);
// The first retained UTC day is tomorrow's date one year ago. This expires
// Feb 29 on Feb 28 the following year without assuming every year has 365 days.
export function firstAnalyticsDay(now = Date.now()) {
  const day = new Date(now + 86400000);
  day.setUTCFullYear(day.getUTCFullYear() - 1);
  return day.toISOString().slice(0, 10);
}

function expireAnalytics(firstDay) {
  // Only remove analytics metadata. Daily dates, history, seen and account
  // links have separate purposes and must survive analytics expiration.
  transaction(() => {
    db.prepare("DELETE FROM counters WHERE day < ?").run(firstDay);
    const remove = db.prepare(`UPDATE players SET data=json_remove(data, ?)
      WHERE CASE WHEN json_valid(data) THEN json_extract(data, ?) < ? END`);
    for (const path of ["$.lastActivity", "$.daily.game.metricDay"])
      remove.run(path, path, firstDay);
  });
}

let lastSweep;
export function cleanup(now = Date.now()) {
  db.prepare("DELETE FROM sessions WHERE expires<=?").run(now);
  if (retention)
    db.prepare(
      `DELETE FROM players WHERE seen<? AND
    id NOT IN (SELECT player FROM accounts)`,
    ).run(now - retention * 86400000);
  // Check hourly, but scan profiles only at startup and when the cutoff moves.
  const firstDay = firstAnalyticsDay(now);
  if (firstDay !== lastSweep) {
    expireAnalytics(firstDay);
    lastSweep = firstDay;
  }
}
cleanup();
setInterval(() => {
  try {
    cleanup();
  } catch {
    console.error(JSON.stringify({ event: "cleanup_failed" }));
  }
}, 3600000).unref();

// Opt in only after selecting a durable, private destination. No automatic deletion.
const hours = setting("BACKUP_INTERVAL_HOURS", 168);
if (hours) {
  if (path === ":memory:" || !isAbsolute(process.env.BACKUP_DIR || ""))
    throw Error("Automatic backups need a file DB and absolute BACKUP_DIR");
  let busy = false;
  const run = () => {
    if (busy) return;
    busy = true;
    execFile(process.execPath, ["backup.js"], { timeout: 300000 }, (error) => {
      busy = false;
      console.log(
        JSON.stringify({ event: error ? "backup_failed" : "backup_verified" }),
      );
    });
  };
  run();
  setInterval(run, hours * 3600000).unref();
}
