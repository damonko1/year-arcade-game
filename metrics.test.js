import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";

test("opt-in counters and private dashboard aggregate sessions without player IDs", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "rb-metrics-"));
  Object.assign(process.env, {
    DB: join(dir, "test.sqlite"),
    PORT: "0",
    PLAYTEST: "true",
    ANALYTICS: "true",
  });
  const { server } = await import("./server.js");
  const { db } = await import("./storage.js");
  t.after(() => {
    server.close();
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  if (!server.listening) await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port + "/api";
  let cookie = "";
  async function api(action, data = {}) {
    const r = await fetch(url, {
      method: "POST",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...data }),
    });
    cookie ||= r.headers.get("set-cookie").split(";")[0];
    if (action === "share") {
      assert.equal(r.status, 204);
      return;
    }
    assert.equal(r.status, 200);
    return r.json();
  }
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 6, 7, 1) });
  const { gameId, analytics } = await api("play", { mode: "daily" });
  assert.equal(analytics, true);
  for (let round = 0; round < 5; round++) {
    if (round === 0) await api("skip", { clue: 1, round });
    if (round === 4) t.mock.timers.tick(30000);
    await api("guess", { round, guess: 1888 });
    if (round < 4) await api("next", { round });
  }
  await api("share", { gameId, kind: "copy" });
  await api("leave");
  await api("play", { mode: "daily" });
  await api("leave");
  await api("play", { mode: "practice" });
  await api("leave");
  t.mock.timers.tick(86400000);
  await api("play", { mode: "practice" });
  const count = (mode, name) =>
    db
      .prepare("SELECT sum(amount) n FROM counters WHERE mode=? AND name=?")
      .get(mode, name).n;
  for (const [name, n] of Object.entries({
    starts: 1,
    finishes: 1,
    copy: 1,
    clue1: 3,
    clue2: 1,
    timeouts: 1,
    attempts: 5,
    hintSamples: 5,
    hintUsed: 1,
  }))
    assert.equal(count("daily", name), n, name);
  assert.equal(count("all", "players"), 2);
  assert.equal(count("all", "consecutive"), 1);
  execFileSync(process.execPath, [resolve("scripts/dashboard.js")], {
    cwd: dir,
  });
  const report = readFileSync(
    join(dir, "output/private/dashboard.html"),
    "utf8",
  );
  assert.ok(report.includes("100.0%"));
  assert.ok(!report.includes(cookie.slice(3)) && !report.includes(gameId));

  // During the gap between midnight and maintenance, stale activity must
  // neither create a returning visit nor let delayed events revive old totals.
  const metrics = await import("./metrics.js");
  const inactive = { lastActivity: "2025-07-08" };
  metrics.started({ mode: "practice" }, [inactive]);
  assert.equal(inactive.lastActivity, "2026-07-08");
  assert.equal(count("all", "returning"), 1);
  metrics.shareClick({ metricDay: "2025-07-08", mode: "daily" }, "copy");
  assert.equal(count("daily", "copy"), 1);
});
