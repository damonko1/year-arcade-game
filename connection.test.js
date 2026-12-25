import { test, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";

process.env.PORT = "0";
process.env.DB = ":memory:";
process.env.PLAYTEST = "true";
const { server } = await import("./server.js");
if (!server.listening) await once(server, "listening");
after(() => server.close());

function guest() {
  let cookie = "";
  return async (action = "status", data = {}) => {
    const r = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api",
      {
        method: "POST",
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify({ action, requireSession: !!cookie, ...data }),
      },
    );
    assert.equal(r.status, 200);
    cookie ||= r.headers.get("set-cookie").split(";")[0];
    return r.json();
  };
}

test("missing cookie cannot turn a reconnect into a new game", async () => {
  const player = guest();
  const lost = await player("play", { mode: "daily", requireSession: true });
  assert.deepEqual(lost, { sessionLost: true });
  assert.equal((await player()).daily, null);
});

test("stale tabs cannot target a different game at the same round", async () => {
  const player = guest();
  const first = await player("play", { mode: "practice" });
  const stale = { gameId: first.gameId, round: 0 };
  await player("leave", stale);
  const second = await player("play", { mode: "practice" });
  assert.notEqual(first.gameId, second.gameId);
  await player("guess", { ...stale, guess: 1900 });
  await player("skip", { ...stale, clue: 1 });
  const current = await player("leave", stale);
  assert.equal(current.gameId, second.gameId);
  assert.equal(current.history.length, 0);
  assert.equal(current.clues.length, 1);
});

test("lost responses and duplicate submissions count a Daily only once", async () => {
  const player = guest();
  const { gameId } = await player("play", { mode: "daily" });
  for (let round = 0; round < 5; round++) {
    await player("guess", { gameId, round, guess: 1999 });
    const retry = await player("guess", { gameId, round, guess: 1800 });
    const restored = await player();
    assert.equal(restored.history.length, round + 1);
    assert.equal(restored.history[round].guess, 1999);
    assert.equal(restored.points, retry.points);
    if (round < 4) await player("next", { gameId, round });
  }
  const summary = await player("leave", { gameId });
  assert.equal(summary.played, 1);
  assert.equal(summary.streak, 1);
});

test("duel reconnect keeps the same round and clock, late cancel cannot forfeit", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const host = guest(),
    friend = guest();
  const { code } = await host("play", { mode: "host" });
  const { gameId } = await friend("play", { mode: "join", code });
  const joined = await host("leave", { roomCode: code, gameId: null });
  assert.equal(joined.gameId, gameId);
  assert.equal(joined.done, false);
  t.mock.timers.tick(9100);
  assert.equal((await host()).rivalAway, true);
  const reconnect = await friend();
  assert.equal(reconnect.elapsed, 6100);
  assert.equal(reconnect.gameId, gameId);
  assert.equal((await host()).rivalAway, false);
  await host("leave", { gameId });
  assert.equal((await friend()).forfeit, "Opponent left");
});

test("expired Daily requests leave today's rounds untouched at UTC rollover", async (t) => {
  t.mock.timers.enable({
    apis: ["Date"],
    now: Date.UTC(2026, 11, 30, 23, 59, 59),
  });
  const player = guest();
  const { gameId } = await player("play", { mode: "daily" });
  t.mock.timers.tick(1100);
  const expired = await player("guess", { gameId, round: 0, guess: 1900 });
  assert.equal(expired.dailyExpired, true);
  assert.equal(expired.played, 0);
  const fresh = await player("play", { mode: "daily", gameId: null });
  assert.notEqual(fresh.gameId, gameId);
  assert.equal(fresh.history.length, 0);
});

test("a returning player sees a timeout, never a false lock-in", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const host = guest(),
    friend = guest();
  const { code } = await host("play", { mode: "host" });
  const { gameId } = await friend("play", { mode: "join", code });
  t.mock.timers.tick(3100);
  for (const clue of [1, 2]) await host("skip", { gameId, round: 0, clue });
  t.mock.timers.tick(10100);
  const reconnect = await friend();
  assert.equal(reconnect.rivalTimedOut, true);
  assert.equal(reconnect.rivalLocked, false);
  assert.equal(reconnect.history.length, 0);
  const result = await friend("guess", { gameId, round: 0, guess: 1900 });
  assert.equal(result.history[0].opponent.points, 0);
  assert.equal(result.history[0].opponent.guess, null);
});

test("a failed final write can be retried without double counting", async () => {
  const { db } = await import("./storage.js");
  const player = guest();
  const { gameId } = await player("play", { mode: "practice" });
  for (let round = 0; round < 4; round++) {
    await player("guess", { gameId, round, guess: 1999 });
    await player("next", { gameId, round });
  }
  db.exec("PRAGMA query_only=ON");
  try {
    await assert.rejects(
      player("guess", { gameId, round: 4, guess: 1999 }),
      /500/,
    );
  } finally {
    db.exec("PRAGMA query_only=OFF");
  }
  const result = await player();
  assert.equal(result.history.length, 5);
  assert.equal(result.done, true);
  assert.equal((await player("leave", { gameId })).played, 1);
});
