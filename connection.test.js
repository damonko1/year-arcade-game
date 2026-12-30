import { test, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";

delete process.env.PUBLIC_ORIGIN;
process.env.PORT = "0";
process.env.ANALYTICS = "false";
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
    cookie ||= r.headers.get("set-cookie")?.split(";")[0] || "";
    return r.json();
  };
}

test("missing cookie cannot turn a reconnect into a new game", async () => {
  const player = guest();
  const { db } = await import("./storage.js");
  const count = () => db.prepare("SELECT count(*) AS n FROM players").get().n;
  const before = count();
  const lost = await player("play", { mode: "daily", requireSession: true });
  assert.deepEqual(lost, { sessionLost: true });
  assert.equal(count(), before);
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

test("static metadata, links, revalidation, fallback pages and request validation", async (t) => {
  const base = "http://127.0.0.1:" + server.address().port;
  const home = await fetch(base);
  assert.match(
    home.headers.get("content-security-policy"),
    /frame-ancestors 'none'/,
  );
  const origin = "https://playrecallbuzzer.com";
  const html = await home.text();
  assert.ok(html.includes(`rel="canonical" href="${origin}/"`));
  assert.ok(html.includes(`property="og:url" content="${origin}/"`));
  assert.ok(
    html.includes(`property="og:image" content="${origin}/assets/preview.jpg"`),
  );
  const cached = await fetch(base, {
    headers: { "If-None-Match": home.headers.get("etag") },
  });
  assert.equal(cached.status, 304);
  for (const path of [
    "/",
    "/faq",
    "/scoring",
    "/about",
    "/data",
    "/feedback",
    "/credits",
    "/robots.txt",
    "/sitemap.xml",
    "/game.webmanifest",
  ]) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200, path);
    const body = await response.text();
    if (path === "/robots.txt")
      assert.ok(body.includes(`Sitemap: ${origin}/sitemap.xml`));
    if (path === "/sitemap.xml") {
      const entries = [...body.matchAll(/<loc>(.*?)<\/loc>/g)];
      assert.ok(entries.length > 1);
      for (const [, url] of entries) assert.equal(new URL(url).origin, origin);
    }
    for (const [, href] of body.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
      const resource = await fetch(base + href, { method: "HEAD" });
      assert.equal(resource.status, 200, href);
    }
  }
  assert.equal((await fetch(base + "/missing")).status, 404);
  const call = (data, origin = base) =>
    fetch(base + "/api", {
      method: "POST",
      headers: { "Content-Type": "application/json", origin },
      body: JSON.stringify(data),
    });
  assert.equal((await call({ action: "play", mode: "other" })).status, 400);
  assert.equal(
    (await call({ action: "status" }, "https://other.example")).status,
    403,
  );
  assert.equal(
    (await call({ action: "status", unused: "a".repeat(8300) })).status,
    413,
  );
  process.env.MAINTENANCE = "true";
  t.after(() => delete process.env.MAINTENANCE);
  assert.equal((await fetch(base)).status, 503);
  assert.equal((await call({ action: "status" })).status, 503);
  assert.equal((await fetch(base + "/healthz")).status, 200);
});

test("default playtest records no analytics and has no public dashboard", async () => {
  const player = guest();
  const game = await player("play", { mode: "practice" });
  assert.equal(game.analytics, undefined);
  assert.equal(game.clientErrors, undefined);
  const { db } = await import("./storage.js");
  assert.equal(db.prepare("SELECT count(*) n FROM counters").get().n, 0);
  assert.equal(
    (await fetch("http://127.0.0.1:" + server.address().port + "/dashboard"))
      .status,
    404,
  );
});

test("recent sets stay out of the next three games for a returning player", async () => {
  const player = guest();
  const ids = new Set();
  for (let game = 0; game < 4; game++) {
    const { gameId } = await player("play", { mode: "practice" });
    for (let round = 0; round < 5; round++) {
      const response = await player("guess", { round, gameId, guess: 1900 });
      const { id } = response.history[round];
      assert.ok(id && !ids.has(id));
      ids.add(id);
      if (round < 4) await player("next", { round, gameId });
    }
    await player("leave", { gameId });
  }
  assert.equal(ids.size, 20);
});

test("an expired room cannot start a match and can be replaced", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const a = guest(),
    b = guest();
  const { code } = await a("play", { mode: "host" });
  t.mock.timers.tick(600001);
  const result = await b("play", { mode: "join", code });
  assert.match(result.error, /unavailable/);
  const fresh = await a("play", { mode: "host" });
  assert.equal(
    (await b("play", { mode: "join", code: fresh.code })).mode,
    "friend",
  );
});

test("a failed Daily next or clue write leaves the last saved clock intact", async () => {
  const { db } = await import("./storage.js");
  const a = guest();
  const { gameId } = await a("play", { mode: "daily" });
  async function writeFails(action, extra = {}) {
    db.exec("PRAGMA query_only=ON");
    try {
      await assert.rejects(a(action, { gameId, round: 0, ...extra }), /500/);
    } finally {
      db.exec("PRAGMA query_only=OFF");
    }
  }
  await writeFails("skip", { clue: 1 });
  assert.equal((await a()).clues.length, 1);
  await a("guess", { gameId, round: 0, guess: 1920 });
  await writeFails("next");
  const reveal = await a();
  assert.equal(reveal.round, 0);
  assert.notEqual(reveal.reveal, null);
  const next = await a("next", { gameId, round: 0 });
  assert.equal(next.round, 1);
  assert.equal(next.reveal, null);
  assert.equal((await a("next", { gameId, round: 0 })).round, 1);
});

test("a changed profile cannot inherit a stale play, guess or leave action", async () => {
  const a = guest();
  const { profileRef } = await a();
  assert.deepEqual(
    await a("play", { mode: "practice", expectedProfile: "stale" }),
    { sessionLost: true },
  );
  const game = await a("play", {
    mode: "practice",
    expectedProfile: profileRef,
  });
  assert.equal(game.profileRef, profileRef);
  for (const action of ["guess", "leave", "logout"]) {
    assert.deepEqual(
      await a(action, {
        expectedProfile: "stale",
        round: 0,
        gameId: game.gameId,
        guess: 1930,
      }),
      { sessionLost: true },
    );
  }
  assert.equal((await a()).history.length, 0);
});

test("simultaneous guesses, retries, compressed polls, rematch and forfeit keep both records consistent", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 25, 12) });
  const a = guest(),
    b = guest();
  const join = async () => {
    const { code } = await a("play", { mode: "host" });
    return b("play", { mode: "join", code });
  };
  const { gameId } = await join();
  t.mock.timers.tick(3100);
  let pair;
  for (let round = 0; round < 5; round++) {
    const params = { gameId, round, guess: 1945 };
    await Promise.all([a("guess", params), b("guess", params)]);
    const both = await Promise.all([
      a("guess", { ...params, guess: 1900 }),
      b(),
    ]);
    for (const state of both) {
      assert.equal(state.history.length, round + 1);
      assert.equal(state.history.at(-1).guess, 1945);
      assert.equal(state.history.at(-1).opponent.guess, 1945);
      assert.equal(state.points, state.rival);
    }
    const poll = await a("status", { gameId, historyCount: round + 1 });
    if (round < 4) {
      assert.equal(poll.history, undefined);
      assert.equal(
        (await a("status", { gameId, historyCount: round })).history.length,
        round + 1,
      );
      assert.equal(
        (await a("status", { gameId: "other", historyCount: round + 1 }))
          .history.length,
        round + 1,
      );
      t.mock.timers.tick(5550);
    } else {
      pair = both[0].pair;
      assert.ok(pair);
      assert.equal(poll.history.length, 5);
      assert.equal(pair, both[1].pair);
    }
  }
  for (const player of [a, b])
    assert.equal((await player("leave")).stats.friend.ties, 1);
  const rematch = await join();
  assert.notEqual(rematch.gameId, gameId);
  await a("leave", { gameId: rematch.gameId });
  assert.equal((await b()).pair, pair);
  const won = (await b("leave")).stats.friend;
  const lost = (await a()).stats.friend;
  assert.equal(won.played, 2);
  assert.equal(won.opponents[pair].wins, 1);
  assert.equal(lost.opponents[pair].losses, 1);
  assert.equal(lost.ties, 1);
});

test("Daily streak crosses year end and a missed day preserves the longest streak", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 31, 12) });
  const a = guest();
  async function finish() {
    const { gameId } = await a("play", { mode: "daily" });
    for (let round = 0; round < 5; round++) {
      await a("guess", { gameId, round, guess: 1991 });
      if (round < 4) await a("next", { round, gameId });
    }
    return a("leave");
  }
  assert.equal((await finish()).streak, 1);
  t.mock.timers.tick(86400000);
  assert.equal((await finish()).streak, 2);
  t.mock.timers.tick(2 * 86400000);
  assert.equal((await a()).streak, 0);
  const lobby = await finish();
  assert.equal(lobby.streak, 1);
  assert.equal(lobby.stats.longest, 2);
  assert.equal(lobby.stats.daily.history.length, 3);
});

test("new profile budget is separate from valid sessions and cross-site requests do not start profiles", async () => {
  const { newPlayerDelay } = await import("./traffic.js");
  const client = { socket: { remoteAddress: "192.0.2.54" }, headers: {} };
  for (let i = 0; i < 90; i++) assert.equal(newPlayerDelay(client), 0);
  assert.ok(newPlayerDelay(client) > 0);
  const base = "http://127.0.0.1:" + server.address().port;
  const r = await fetch(base + "/api", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Sec-Fetch-Site": "cross-site",
    },
    body: JSON.stringify({ action: "status" }),
  });
  assert.equal(r.status, 403);
  assert.equal(r.headers.get("set-cookie"), null);
});

test("summary excludes timeouts from response averages and private details from sharing", async () => {
  const { runInNewContext } = await import("node:vm");
  const { readFileSync } = await import("node:fs");
  const { stats, shareScore } = runInNewContext(
    readFileSync("public/results.js", "utf8") + "\n({stats,shareScore})",
    {
      fmt: String,
      location: new URL(
        "https://playrecallbuzzer.com/?signin=test#room=ABC234",
      ),
      names: { friend: "Friend duel" },
    },
  );
  const history = [
    { guess: null, year: 1922, ms: 30000 },
    {
      guess: 1930,
      year: 1931,
      ms: 21100,
      skippedMs: 19000,
      clues: ["secret clue"],
    },
  ];
  assert.equal(stats(history).average, "2.1s");
  assert.equal(stats(history.slice(0, 1)).average, "—");
  for (const mode of ["daily", "friend"]) {
    const text = shareScore({
      mode,
      streak: 7,
      history,
      points: 1234,
      rival: 1500,
      pair: "TESTPAIR",
      displayName: "Private",
    });
    assert.doesNotMatch(
      text,
      /1922|1930|1931|secret|TESTPAIR|Private|signin|ABC234/,
    );
    if (mode === "friend") assert.match(text, /1234 vs 1500/);
  }
});
