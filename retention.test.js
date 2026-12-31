import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

test("12-month analytics cleanup preserves guest and linked progress with collection off", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "rb-retention-"));
  const DB = join(dir, "synthetic.sqlite");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  Object.assign(process.env, {
    DB,
    ANALYTICS: "false",
    BACKUP_INTERVAL_HOURS: "0",
    GUEST_RETENTION_DAYS: "0",
  });
  // Initialize the production schema, seed synthetic data, then restart.
  execFileSync(process.execPath, ["storage.js"]);
  const db = new DatabaseSync(DB);
  const expired = "2024-02-29",
    recent = "2024-03-01";
  const progress = {
    streak: 19,
    best: 4050,
    played: 120,
    last: expired,
    exact: 43,
    stats: {
      daily: { history: [[expired, 4050, 2]] },
      friend: { opponents: { pair: { wins: 4, last: expired } } },
    },
    daily: {
      date: expired,
      game: { round: 2, history: [{ year: 1804 }], answers: {} },
    },
    recent: { practice: ["practice-001-01"] },
    profileRef: "stable",
  };
  const insert = db.prepare("INSERT INTO players VALUES (?, ?, ?)");
  for (const [id, lastActivity] of [
    ["guest", expired],
    ["linked", recent],
    ["legacy", undefined],
  ]) {
    const player = { id, ...structuredClone(progress), lastActivity };
    if (lastActivity) player.daily.game.metricDay = expired;
    insert.run(id, JSON.stringify(player), 123);
  }
  db.exec(`INSERT INTO accounts VALUES ('subject','linked');
    INSERT INTO sessions VALUES ('session','linked',2000000000000);
    INSERT INTO counters VALUES ('2023-04-01','all','players',10),
      ('2024-02-29','daily','seen/rb-001-01',2),
      ('2024-03-01','friend','starts',7);`);
  db.close();

  t.mock.timers.enable({
    apis: ["Date", "setInterval"],
    now: Date.parse("2025-02-28T23:00:00Z"),
  });
  const {
    db: store,
    cleanup,
    firstAnalyticsDay,
  } = await import("./storage.js");
  const rows = () =>
    store
      .prepare("SELECT day,amount FROM counters")
      .all()
      .map((r) => [r.day, r.amount]);
  const profile = (id) =>
    JSON.parse(
      store.prepare("SELECT data FROM players WHERE id=?").get(id).data,
    );
  assert.deepEqual(rows(), [[recent, 7]]);
  assert.equal(
    firstAnalyticsDay(Date.parse("2024-02-29T23:59:59Z")),
    "2023-03-01",
  );
  assert.equal(
    firstAnalyticsDay(Date.parse("2025-02-27T23:59:59Z")),
    "2024-02-28",
  );
  assert.equal(profile("guest").lastActivity, undefined);
  assert.equal(profile("linked").lastActivity, recent);
  assert.equal(profile("linked").daily.game.metricDay, undefined);

  // The timer must retry a failed sweep without committing partial deletions.
  const log = t.mock.method(console, "error", () => {});
  store.exec(
    "CREATE TRIGGER fail BEFORE UPDATE ON players BEGIN SELECT RAISE(ABORT,'simulated failure'); END",
  );
  t.mock.timers.tick(3600000);
  assert.equal(
    log.mock.calls[0].arguments[0],
    JSON.stringify({ event: "cleanup_failed" }),
  );
  assert.deepEqual(rows(), [[recent, 7]]);
  assert.equal(profile("linked").lastActivity, recent);
  store.exec("DROP TRIGGER fail");
  t.mock.timers.tick(3600000);
  assert.deepEqual(rows(), []);
  assert.equal(profile("linked").lastActivity, undefined);
  cleanup();
  store.close();

  const check = new DatabaseSync(DB, { readOnly: true });
  t.after(() => check.close());
  const saved = check.prepare("SELECT * FROM players ORDER BY id").all();
  assert.deepEqual(
    saved.map((r) => r.id),
    ["guest", "legacy", "linked"],
  );
  for (const { id, data, seen } of saved) {
    assert.equal(seen, 123);
    assert.deepEqual(JSON.parse(data), { id, ...progress });
  }
  assert.equal(
    check.prepare("SELECT player FROM accounts WHERE subject='subject'").get()
      .player,
    "linked",
  );
  assert.equal(
    check.prepare("SELECT player FROM sessions WHERE token='session'").get()
      .player,
    "linked",
  );
});
