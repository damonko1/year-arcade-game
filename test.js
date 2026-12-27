import { test } from "node:test";
import assert from "node:assert/strict";
import { score, available } from "./public/rules.js";
import { bank, practiceBank, friendBank } from "./trivia.js";
import { deck, draw } from "./deck.js";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { setTimeout as wait } from "node:timers/promises";
test("results keep real time separate from the clue used to answer", () => {
  const { answerClue, resultRow } = runInNewContext(
    readFileSync("public/results.js", "utf8") + "\n({ answerClue, resultRow })",
    { fmt: String, ico: () => "", escapeText: String },
  );
  const row = {
    year: 1984,
    guess: 2007,
    points: 10,
    ms: 23300,
    skippedMs: 16500,
    clues: ["First", "Second", "Third"],
  };
  for (const [ms, clue] of [
    [9999, 1],
    [10000, 2],
    [19999, 2],
    [20000, 3],
    [29999, 3],
  ]) {
    assert.equal(answerClue({ ...row, ms, skippedMs: 0 }), clue);
  }
  const html = resultRow(row, 0, 23);
  assert.match(html, /6\.8s total · <b>Clue 3<\/b>/);
  assert.match(html, /class="answered"><span>03<\/span>Third/);
  const timeout = resultRow(
    { ...row, guess: null, ms: 30000, points: 0 },
    0,
    23,
  );
  assert.doesNotMatch(timeout, /Clue \d|class="answered"/);
});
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
test("editorial checks pass across all three banks", async () => {
  await import("./check-bank.js");
});

test("distinct sets with three different clues", () => {
  assert.ok(bank.length >= 1000);
  assert.equal(new Set(bank.flatMap(q => q.clues)).size, bank.length * 3);
  assert.equal(
    new Set(bank.map((q) => JSON.stringify([...q.clues].sort()))).size,
    bank.length,
  );
  for (const q of bank) {
    assert.ok(q.year >= 1800 && q.year <= new Date().getUTCFullYear());
    assert.equal(q.clues.length, 3);
    assert.equal(new Set(q.clues).size, 3);
  }
});
test("Repeated years are allowed in the bank but never in a game", () => {
  const repeated = Array.from({ length: 1000 }, (_, i) => ({
    year: 1800 + Math.floor(i / 5),
  }));
  const years = draw(repeated, () => 0).map((q) => q.year);
  assert.deepEqual(years, [1800, 1801, 1802, 1803, 1804]);
});

test("every rolling Daily cycle covers the bank exactly once across UTC boundaries", () => {
  const days = bank.length / 5;
  assert.equal(days, 200);
  const start = Date.UTC(2026, 11, 23);
  const seen = new Set();
  for (let i = 0; i < days; i++) {
    const now = start + i * 86400000;
    const daily = deck("daily", now);
    assert.deepEqual(deck("daily", now + 86399999), daily);
    assert.deepEqual(deck("daily", now + days * 86400000), daily);
    assert.equal(daily.length, 5);
    assert.equal(new Set(daily.map(q => q.year)).size, 5);
    for (const q of daily) {
      assert(!seen.has(q));
      seen.add(q);
    }
  }
  assert.deepEqual(seen, new Set(bank));
});

test("Practice and friend games use separate banks with no shared clues", () => {
  const all = [...bank, ...practiceBank, ...friendBank];
  assert.equal(new Set(all.flatMap(q => q.clues)).size, all.length * 3);
  for (const [mode, pool] of [["practice", practiceBank], ["friend", friendBank]]) {
    assert.ok(pool.length >= 50);
    for (let i = 0; i < 100; i++) {
      const game = deck(mode);
      assert.equal(game.length, 5);
      assert.equal(new Set(game.map(q => q.year)).size, 5);
      assert.ok(game.every(q => pool.includes(q)));
    }
  }
  assert.throws(() => deck("unknown"), /Unknown game mode/);
});
test("daily persistence and private duels", async (t) => {
  const PORT = 32000 + (process.pid % 10000);
  const proc = spawn(process.execPath, ["server.js"], {
    // This server is a disposable guest playtest even during a production build.
    env: { ...process.env, PLAYTEST: "true", DB: ":memory:", PORT },
    stdio: "inherit",
  });
  t.after(() => proc.kill());
  function client() {
    let cookie = "";
    return async (action, mode, round, guess, code, clue) => {
      const r = await fetch("http://localhost:" + PORT + "/api", {
        method: "POST",
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify({ action, mode, round, guess, code, clue }),
      });
      if (r.status === 400 && mode === "ranked") return { rejected: true };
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
  assert.deepEqual(daily.history, []);
  assert.equal(daily.year, undefined);
  assert.equal(daily.questions, undefined);
  assert.ok(bank.some(q => q.clues[0] === daily.clues[0]));
  for (const directory of ["bank", "bank-practice", "bank-friend"]) {
    const response = await fetch(`http://localhost:${PORT}/${directory}/001.json`);
    assert.equal(response.status, 404);
  }
  for (const question of [...bank, ...practiceBank, ...friendBank])
    assert.deepEqual(Object.keys(question).sort(), ["clues", "id", "year"]);
  assert.equal((await a("guess", null, 0, 1700)).history.length, 0);
  const skip = (player, clue, round = 0) =>
    player("skip", null, round, null, null, clue);
  assert.equal((await skip(a, 2)).clues.length, 1);
  assert.equal((await skip(a, 1, 1)).clues.length, 1);
  const second = await skip(a, 1);
  assert.equal(second.clues.length, 2);
  assert.ok(second.elapsed >= 10000 && second.elapsed < 11000);
  assert.equal((await skip(a, 1)).clues.length, 2);
  await a("leave");
  assert.equal((await a("play", "daily")).clues.length, 2);
  const third = await skip(a, 2);
  assert.equal(third.clues.length, 3);
  assert.ok(third.elapsed >= 20000 && third.elapsed < 21000);
  assert.equal((await skip(a, 3)).history.length, 0);
  for (let i = 0; i < 5; i++) {
    const r = await a("guess", null, i, 1900);
    const result = r.history.at(-1);
    if (i === 0) {
      assert.ok(result.ms >= 20000);
      assert.ok(result.skippedMs > 0);
      assert.ok(result.ms - result.skippedMs < 10000);
    } else {
      assert.ok(result.ms < 10000);
      assert.equal(result.skippedMs, 0);
    }
    assert.equal(result.points, score(result.year, result.guess, result.ms));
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
  assert.equal((await a("play", "ranked")).rejected, true);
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
  const duel = await a("status");
  assert.deepEqual(duel.clues, (await b("status")).clues);
  assert.ok(friendBank.some(q => q.clues[0] === duel.clues[0]));
  const practice = await c("play", "practice");
  assert.ok(practiceBank.some(q => q.clues[0] === practice.clues[0]));
  await c("leave");
  assert.equal((await skip(a, 1)).clues.length, 2);
  assert.equal((await b("status")).clues.length, 1);
  const first = await a("guess", null, 0, 1995);
  assert.equal(first.history.length, 0);
  assert.equal((await skip(a, 2)).clues.length, 2);
  assert.equal((await b("status")).rivalLocked, true);
  await a("guess", null, 0, 1800);
  const result = await b("guess", null, 0, 1990);
  assert.equal(result.history[0].opponent.guess, 1995);
  assert.ok(result.history[0].opponent.ms >= 10000);
  assert.ok(result.history[0].ms < 10000);
  assert.equal(result.rival, (await a("status")).points);
  await a("leave");
  const won = await b("status");
  assert.equal(won.forfeit, "Opponent left");
  assert.equal(won.done, true);
  assert.equal((await b("leave")).played, 1);
  assert.equal((await c("status")).played, 0);
});

test("optional Google profile imports guest stats once and signs out", async (t) => {
  process.env.NODE_ENV = "test";
  process.env.DB = ":memory:";
  process.env.GOOGLE_CLIENT_ID = "test-client";
  process.env.PLAYTEST = "false";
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

test("rotation excludes the last three games for both duel players", () => {
  for (const [mode, pool] of [["friend", friendBank], ["practice", practiceBank]]) {
    const history = pool.slice(0, mode === "friend" ? 30 : 15).map(q => q.id);
    for (let i = 0; i < 25; i++) {
      const next = deck(mode, Date.now(), history);
      assert.ok(next.every(q => !history.includes(q.id)));
      assert.equal(new Set(next.map(q => q.year)).size, 5);
    }
  }
});
