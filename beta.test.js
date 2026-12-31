// No external services, live accounts, real room codes or persistent data.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { score } from "./public/rules.js";
Object.assign(process.env, {
  NODE_ENV: "test",
  PORT: "0",
  DB: ":memory:",
  PLAYTEST: "true",
  ANALYTICS: "false",
  CLIENT_ERRORS: "false",
});
const { server } = await import("./server.js");
const { db } = await import("./storage.js");
if (!server.listening) await once(server, "listening");
after(() => server.close());
const base = "http://127.0.0.1:" + server.address().port;
function post(body, cookie = "") {
  return fetch(base + "/api", {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie, origin: base },
    body: JSON.stringify(body),
  });
}
async function player() {
  const res = await post({ action: "status" });
  const cookie = res.headers.get("set-cookie").split(";")[0];
  const { profileRef } = await res.json();
  return async (action = "status", data = {}) => {
    const r = await post(
      { action, expectedProfile: profileRef, requireSession: true, ...data },
      cookie,
    );
    assert.equal(r.status, 200);
    return r.json();
  };
}

for (const mode of ["daily", "practice", "friend"]) {
  test(
    mode +
      ": consistent scoring, clue cuts, replayed clicks and the timeout boundary",
    async (t) => {
      t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 29, 17) });
      const a = await player();
      const b = mode === "friend" ? await player() : null;
      if (b) {
        const { code } = await a("play", { mode: "host" });
        await b("play", { mode: "join", code });
        t.mock.timers.tick(3000);
      } else await a("play", { mode });
      const { gameId } = await a();
      let total = 0;
      for (let round = 0; round < 5; round++) {
        const ref = { gameId, round };
        const ms = [9999, 10000, 22000, 29999, 30000][round];
        if (round === 2) {
          for (const clue of [1, 2]) {
            await a("skip", { ...ref, clue });
            const repeat = await a("skip", { ...ref, clue });
            assert.equal(repeat.elapsed, clue * 10000);
          }
          if (b) assert.equal((await b()).elapsed, 0);
        }
        const spent = round === 2 ? 2000 : ms;
        t.mock.timers.tick(spent);
        await a("guess", { ...ref, guess: 1912 });
        if (b) await b("guess", { ...ref, guess: 1912 });
        const state = await a("guess", { ...ref, guess: 1901 });
        const row = state.history[round];
        assert.equal(row.ms, ms);
        assert.equal(row.ms - row.skippedMs, spent);
        assert.equal(row.guess, ms === 30000 ? null : 1912);
        assert.equal(row.points, score(row.year, 1912, ms, 2026));
        total += row.points;
        assert.equal(state.points, total);
        if (b) {
          const rival = await b();
          assert.equal(rival.rival, total);
          assert.equal(row.opponent.ms, spent);
          assert.equal(row.opponent.points, score(row.year, 1912, spent, 2026));
        }
        if (round < 4) {
          if (b) t.mock.timers.tick(5500);
          else await a("next", ref);
          assert.equal((await a()).round, round + 1);
        }
      }
      const lobby = await a("leave", { gameId });
      assert.equal(lobby.played, 1);
      if (b) await b("leave", { gameId });
    },
  );
}

test("duel: one reconnect after reveal and a delayed write from the old tab", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 29, 18) });
  const a = await player(),
    b = await player();
  const { code } = await a("play", { mode: "host" });
  const { gameId } = await b("play", { mode: "join", code });
  const previous = { gameId, round: 0 };
  t.mock.timers.tick(3500);
  await a("guess", { ...previous, guess: 1999 });
  const locked = await a();
  assert.equal(locked.locked, 1999);
  assert.equal(locked.history.length, 0);
  t.mock.timers.tick(29500);
  const reveal = await a();
  assert.equal(reveal.history[0].opponent.guess, null);
  t.mock.timers.tick(6100);
  const resumed = await b("guess", { ...previous, guess: 1980 });
  assert.equal(resumed.round, 1);
  assert.equal(resumed.elapsed, 600);
  assert.equal(resumed.locked, undefined);
  assert.equal(resumed.history[0].guess, null);
  assert.equal(resumed.rival, reveal.points);
  await a("leave", { gameId });
  assert.equal((await b()).forfeit, "Opponent left");
  await b("leave", { gameId });
});

test("stale or out-of-context events cannot allocate a new profile", async () => {
  const count = () => db.prepare("SELECT COUNT(*) AS n FROM players").get().n;
  const before = count();
  for (const action of [
    "share",
    "rename",
    "skip",
    "guess",
    "leave",
    "next",
    "logout",
    "deleteProfile",
  ]) {
    const response = await post({ action });
    assert.equal(response.headers.get("set-cookie"), null, action);
    assert.deepEqual(await response.json(), { sessionLost: true });
  }
  assert.equal(count(), before);
});

test("server throttles repeated room requests but leaves a normal status check available", async () => {
  const guest = await post({ action: "status" });
  const cookie = guest.headers.get("set-cookie").split(";")[0];
  await guest.json();
  let limited;
  for (let i = 0; i < 31; i++) {
    const r = await post(
      { action: "play", mode: "join", code: "000000" },
      cookie,
    );
    if (r.status === 429) {
      limited = r;
      break;
    }
    assert.equal(r.status, 200);
    await r.json();
  }
  assert.ok(limited);
  const delay = Number(limited.headers.get("retry-after"));
  assert(delay > 0 && delay <= 60);
  assert.deepEqual(await limited.json(), { retryAfter: delay });
  const normal = await post({ action: "status" }, cookie);
  assert.equal(normal.status, 200);
  assert.equal((await normal.json()).played, 0);
});

test("the network-wide budget is separate from other networks", async () => {
  const { requestDelay } = await import("./traffic.js");
  const request = { socket: { remoteAddress: "192.0.2.44" }, headers: {} };
  for (let i = 0; i < 4800; i++) assert.equal(requestDelay(request), 0);
  assert.ok(requestDelay(request) > 0);
  request.socket.remoteAddress = "192.0.2.45";
  assert.equal(requestDelay(request), 0);
});

test("a malformed room request does not create guest data", async () => {
  const response = await post({ action: "play", mode: "join", code: "" });
  assert.equal(response.status, 400);
  assert.equal(response.headers.get("set-cookie"), null);
});
