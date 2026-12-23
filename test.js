import { test } from "node:test";
import assert from "node:assert/strict";
import { score, available } from "./public/rules.js";
import { bank } from "./trivia.js";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
test("hybrid timing, distance, minimum and timeout", () => {
  assert.deepEqual(
    [0, 9900, 10000, 19900, 20000, 29999].map(available),
    [1000, 901, 750, 651, 500, 401],
  );
  assert.equal(score(2000, 2000, 10000), 750);
  assert.ok(score(1800, 1805, 0) > score(1950, 1955, 0));
  assert.ok(score(1950, 1955, 0) > score(2020, 2025, 0));
  assert.equal(score(2020, 1800, 29000), 5);
  assert.equal(score(2020, 2020, 30000), 0);
  assert.equal(score(2020, null, 0), 0);
});
test("distinct years and three different clues", () => {
  assert.equal(new Set(bank.map((q) => q.year)).size, bank.length);
  for (const q of bank) {
    assert.ok(q.year >= 1800 && q.year <= new Date().getUTCFullYear());
    assert.equal(q.clues.length, 3);
    assert.equal(new Set(q.clues).size, 3);
  }
});
test("daily persistence and ranked synchronization", async (t) => {
  const PORT = 32000 + (process.pid % 10000);
  const proc = spawn(process.execPath, ["server.js"], {
    env: { ...process.env, DB: ":memory:", PORT },
    stdio: "inherit",
  });
  t.after(() => proc.kill());
  function client() {
    let cookie = "";
    return async (action, mode, round, guess) => {
      const r = await fetch("http://localhost:" + PORT + "/api", {
        method: "POST",
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify({ action, mode, round, guess }),
      });
      cookie ||= r.headers.get("set-cookie").split(";")[0];
      return r.json();
    };
  }
  const a = client(),
    b = client();
  for (let i = 0; i < 50; i++) {
    try {
      await a("status");
      break;
    } catch {
      await wait(50);
    }
  }
  const daily = await a("play", "daily");
  assert.deepEqual(daily.clues, (await b("play", "daily")).clues);
  assert.equal(daily.clues.length, 1);
  assert.equal((await a("guess", null, 0, 1700)).history.length, 0);
  for (let i = 0; i < 5; i++) {
    const r = await a("guess", null, i, 1900);
    assert.equal(r.history.length, i + 1);
    assert.equal(r.done, i === 4);
    if (i < 4) {
      await a("next", null, i);
      await a("leave");
      assert.equal((await a("play", "daily")).round, i + 1);
    }
  }
  assert.equal((await a("leave")).played, 1);
  assert.equal((await a("play", "daily")).done, true);
  await b("leave");
  assert.equal((await a("play", "ranked")).waiting, true);
  await b("play", "ranked");
  await wait(1400);
  const first = await a("guess", null, 0, 1995);
  assert.equal(first.history.length, 0);
  assert.equal((await b("status")).rivalLocked, true);
  await a("guess", null, 0, 1800);
  const result = await b("guess", null, 0, 1990);
  assert.equal(result.history[0].opponent.guess, 1995);
  assert.equal(result.rival, (await a("status")).points);
  assert.equal((await a("leave")).rating, 984);
  assert.equal((await b("status")).rating, 1016);
});
