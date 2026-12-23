import { test } from "node:test";
import assert from "node:assert/strict";
import { score, available } from "./public/rules.js";
import { bank } from "./trivia.js";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
test("hybrid timing, distance, minimum and timeout", () => {
  assert.deepEqual(
    [0, 9900, 10000, 19900, 20000, 29999].map(available),
    [1000, 950.5, 850, 800.5, 700, 650.005],
  );
  assert.equal(score(2000, 2000, 10000), 850);
  assert.equal(score(1912, 1900, 3200, 2026), 597);
  assert.equal(score(1912, 1912, 3200, 2026), 984);
  assert.ok(score(1800, 1805, 0) > score(1950, 1955, 0));
  assert.ok(score(1950, 1955, 0) > score(2020, 2025, 0));
  assert.equal(score(2020, 1800, 29000), 10);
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
test("daily persistence and private duels", async (t) => {
  const PORT = 32000 + (process.pid % 10000);
  const proc = spawn(process.execPath, ["server.js"], {
    env: { ...process.env, DB: ":memory:", PORT },
    stdio: "inherit",
  });
  t.after(() => proc.kill());
  function client() {
    let cookie = "";
    return async (action, mode, round, guess, code) => {
      const r = await fetch("http://localhost:" + PORT + "/api", {
        method: "POST",
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify({ action, mode, round, guess, code }),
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
  const c = client();
  assert.equal((await a("play", "ranked")).mode, undefined);
  const cancelled = await a("play", "host");
  assert.match(cancelled.code, /^[A-Z0-9]{6}$/);
  await a("leave");
  assert.ok((await b("play", "join", null, null, cancelled.code)).error);
  const room = await a("play", "host");
  assert.equal((await a("status")).code, room.code);
  assert.ok((await b("play", "join", null, null, "000000")).error);
  const joined = await b("play", "join", null, null, room.code);
  assert.equal(joined.mode, "friend");
  assert.deepEqual(joined.clues, []);
  assert.ok((await c("play", "join", null, null, room.code)).error);
  assert.equal((await a("guess", null, 0, 1912)).locked, undefined);
  await wait(3100);
  assert.deepEqual((await a("status")).clues, (await b("status")).clues);
  const first = await a("guess", null, 0, 1995);
  assert.equal(first.history.length, 0);
  assert.equal((await b("status")).rivalLocked, true);
  await a("guess", null, 0, 1800);
  const result = await b("guess", null, 0, 1990);
  assert.equal(result.history[0].opponent.guess, 1995);
  assert.equal(result.rival, (await a("status")).points);
  await a("leave");
  const won = await b("status");
  assert.equal(won.forfeit, "Opponent left");
  assert.equal(won.done, true);
  assert.equal((await b("leave")).played, 1);
  assert.equal((await c("status")).played, 0);
});

test("optional Google profile imports guest stats once and signs out", async (t) => {
  process.env.DB = ":memory:";
  process.env.GOOGLE_CLIENT_ID = "test-client";
  const { OAuth2Client } = await import("google-auth-library");
  const { identify, get, save, signIn, signOut } =
    await import("./profiles.js");
  t.mock.method(
    OAuth2Client.prototype,
    "verifyIdToken",
    async ({ audience, idToken }) => {
      assert.equal(audience, "test-client");
      if (idToken !== "sample") throw Error("Invalid token");
      return { getPayload: () => ({ sub: "example" }) };
    },
  );
  let cookie = "";
  const res = { appendHeader: (_, value) => (cookie = value.split(";")[0]) };
  const who = () => identify({ headers: { cookie } }, res);
  const guest = who().player;
  guest.played = 4;
  save(guest);
  await assert.rejects(signIn(res, "bad", guest));
  await signIn(res, "sample", guest);
  const { player, token } = who();
  assert.equal(player.played, 4);
  assert.notEqual(player.id, guest.id);
  player.played++;
  save(player);
  signOut(res, token);
  assert.equal(get(guest.id).played, 4);
  cookie = "rb_login=" + token;
  assert.notEqual(who().player.id, player.id);
  await signIn(res, "sample", guest);
  assert.equal(who().player.played, 5);
});
