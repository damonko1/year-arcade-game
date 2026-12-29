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
  assert.ok(html.includes(`property="og:image" content="${origin}/assets/preview.jpg"`));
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
    if (path === "/robots.txt") assert.ok(body.includes(`Sitemap: ${origin}/sitemap.xml`));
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
