import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { verifySnapshot } from "./snapshot.js";
import { createMonitor, checkStorage } from "./monitor.js";

test("coverage includes missing, failed, late and oversized backups independent of readiness", () => {
  let time = Date.parse("2026-12-30T23:50:00Z");
  const m = createMonitor({ now: () => time });
  assert.equal(m.healthy(), false);
  assert.deepEqual(m.status(), {
    database: null,
    backup: null,
    verifiedDay: null,
  });
  m.storage(true);
  assert.equal(m.healthy(), true);
  time += 21 * 60000;
  assert.equal(m.healthy(), false);
  const receipt = {
    event: "r2_restore_verified",
    day: "2026-12-30",
    bytes: 200,
    bucketBytes: 1400,
  };
  m.backup(receipt);
  assert.deepEqual(m.status(), {
    database: true,
    backup: true,
    verifiedDay: receipt.day,
  });
  assert.equal(m.healthy(), true);
  time += 15 * 60000;
  assert.equal(m.healthy(), false);
  receipt.day = "2026-12-31";
  m.backup(receipt);
  assert.equal(m.healthy(), true);
  m.backup(null);
  assert.equal(m.status().backup, false);
  assert.equal(m.healthy(), false);
  m.backup({ ...receipt, bucketBytes: 7_000_000_000 });
  assert.equal(m.healthy(), false);
  m.backup(receipt);
  m.storage(false);
  assert.equal(m.healthy(), false);
  m.storage(true);
  assert.equal(m.healthy(), true);
  time += 81 * 60000;
  assert.equal(m.status().database, false);
  assert.equal(m.healthy(), false);
});
test("restore verification catches broken profile data and dangling account references", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "rb-check-"));
  const path = join(dir, "copy.sqlite");
  const db = new DatabaseSync(path);
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  db.exec(
    "CREATE TABLE players(id TEXT PRIMARY KEY, data TEXT);CREATE TABLE sessions(player TEXT);CREATE TABLE accounts(player TEXT);PRAGMA user_version=2;",
  );
  checkStorage(db, path);
  db.exec("INSERT INTO players VALUES('a','oops')");
  assert.throws(() => verifySnapshot(path), /Invalid player/);
  db.exec("UPDATE players SET data=json_object('id','b')");
  assert.throws(() => verifySnapshot(path), /Invalid player/);
  db.exec(
    "UPDATE players SET data=json_object('id','a'); INSERT INTO accounts VALUES('missing')",
  );
  assert.throws(() => verifySnapshot(path), /Missing account/);
  db.exec("UPDATE accounts SET player='a'");
  verifySnapshot(path);
});
