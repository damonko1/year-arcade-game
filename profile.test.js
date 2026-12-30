import { test, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { OAuth2Client } from "google-auth-library";
import { recordGame, withStats, pairCode } from "./player-stats.js";
import { deck } from "./deck.js";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

process.env.DB = ":memory:";
process.env.PORT = "0";
process.env.NODE_ENV = "test";
process.env.PLAYTEST = "false";
process.env.GOOGLE_CLIENT_ID = "";
process.env.GOOGLE_TEST_CLIENT_ID = "test.apps.googleusercontent.com";
process.env.GOOGLE_TEST_EMAILS = "Unused@example.org";
const { server } = await import("./server.js");
if (!server.listening) await once(server, "listening");
after(() => server.close());
const origin = "http://127.0.0.1:" + server.address().port;
function client() {
  const cookies = new Map();
  return async (action = "status", data = {}) => {
    const headers = {
      origin,
      "Content-Type": "application/json",
      cookie: Array.from(cookies, ([k, v]) => k + "=" + v).join("; "),
    };
    const res = await fetch(origin + "/api", {
      method: "POST",
      headers,
      body: JSON.stringify({
        action,
        ...data,
        requireSession: cookies.size > 0,
      }),
    });
    assert.equal(res.status, 200);
    for (const set of res.headers.getSetCookie()) {
      const [k, v] = set.split(";")[0].split("=");
      cookies.set(k, v);
    }
    return res.json();
  };
}
test("legacy Daily backfill, actual time, first clue denominator, timeouts and a separate Practice record", () => {
  const id = "fixture";
  const game = {
    mode: "daily",
    done: true,
    history: [1990, 1993, 1990, 1980, null].map((guess, i) => ({
      year: 1990,
      answers: {
        fixture: {
          guess,
          ms: [2000, 3000, 21000, 13000, 30000][i],
          skippedMs: [0, 0, 19000, 10000, 0][i],
          points: 100,
        },
      },
    })),
  };
  const player = withStats({
    id,
    played: 15,
    exact: 32,
    best: 4500,
    streak: 8,
    daily: { date: "2026-10-10", game },
  });
  withStats(player);
  assert.equal(player.played, 15);
  assert.equal(player.stats.longest, 8);
  assert.deepEqual(player.stats.daily, {
    played: 1,
    best: 500,
    points: 500,
    attempts: 4,
    exact: 2,
    distance: 13,
    answerMs: 10000,
    first: 2,
    firstExact: 1,
    history: [["2026-10-10", 500, 2]],
  });
  recordGame(player, { ...game, mode: "practice" }, "2026-10-11");
  assert.equal(player.stats.practice.played, 1);
  assert.equal(player.stats.daily.played, 1);
  assert.equal(player.stats.practice.history, undefined);
});
test("private pairs are stable for rematches, and wins, ties and forfeits are counted correctly", () => {
  const a = withStats({ id: "a", duelRef: "private-a" }),
    b = withStats({ id: "b", duelRef: "private-b" });
  const pair = pairCode([a, b]);
  assert.equal(pair, pairCode([b, a]));
  assert.notEqual(pair, pairCode([a, { duelRef: "private-c" }]));
  for (const [mine, theirs, forfeit] of [
    [100, 90],
    [90, 100],
    [120, 120],
    [50, 90, "b"],
  ]) {
    const game = {
      mode: "friend",
      ids: ["a", "b"],
      pair,
      forfeit,
      history: [
        {
          year: 1990,
          answers: {
            a: { points: mine, guess: 1990, ms: 900 },
            b: { points: theirs, guess: 1989, ms: 800 },
          },
        },
      ],
    };
    recordGame(a, game, "2026-11-11");
    recordGame(b, game, "2026-11-11");
  }
  assert.deepEqual(a.stats.friend.opponents[pair], {
    wins: 2,
    losses: 1,
    ties: 1,
    last: "2026-11-11",
  });
  assert.equal(b.stats.friend.wins, 1);
  assert.equal(a.stats.friend.played, 4);
  assert.ok(!JSON.stringify(a.stats).includes("private-"));
});
test("guest Daily, login, private name, returning login on another browser, deletion and sign-out", async (t) => {
  t.mock.method(
    OAuth2Client.prototype,
    "verifyIdToken",
    async ({ idToken, audience }) => {
      assert.equal(audience, process.env.GOOGLE_TEST_CLIENT_ID);
      if (!["valid", "unverified", "outsider"].includes(idToken))
        throw Error("rejected");
      return {
        getPayload: () => ({
          sub: "private-identity",
          email:
            idToken === "outsider" ? "other@example.org" : "unused@example.org",
          email_verified: idToken !== "unverified",
          name: "Private Name",
        }),
      };
    },
  );
  const first = client(),
    second = client();
  const guest = await first();
  assert.equal(guest.clientId, undefined);
  assert.equal(
    (await first("status", { testLogin: true })).clientId,
    process.env.GOOGLE_TEST_CLIENT_ID,
  );
  for (const credential of ["unverified", "outsider"]) {
    assert.ok(
      (
        await first("login", {
          credential,
          profileRef: guest.profileRef,
          testLogin: true,
        })
      ).error,
    );
    assert.equal((await first()).signedIn, false);
  }
  const stale = await first("login", {
    credential: "valid",
    profileRef: "wrong",
  });
  assert.ok(stale.error);
  assert.ok(
    (await first("rename", { name: "Someone", profileRef: guest.profileRef }))
      .error,
  );
  const daily = deck("daily");
  let s = await first("play", { mode: "daily" });
  for (let round = 0; round < 5; round++) {
    if (round === 0) await first("skip", { round, clue: 1 });
    s = await first("guess", { guess: daily[round].year, round });
    if (round !== 4) await first("next", { round });
  }
  assert.equal(s.offerSave, undefined);
  s = await first("status", { testLogin: true });
  assert.equal(s.offerSave, true);
  assert.equal(s.profileRef, guest.profileRef);
  const sign = async (api, profileRef, credential = "valid") =>
    api("login", { profileRef, credential });
  assert.ok((await sign(first, s.profileRef, "invalid")).error);
  assert.ok((await sign(first, s.profileRef)).reload);
  const user = await first();
  assert.equal(user.signedIn, true);
  assert.equal(user.stats.daily.firstExact, 4);
  assert.equal(user.stats.daily.exact, 5);
  assert.equal(user.stats.daily.history[0][1], s.points);
  assert.doesNotMatch(
    JSON.stringify(user),
    /private-identity|unused@example.org|Private Name/,
  );
  for (const name of ["<script>", "", "a".repeat(21), "hello@gmail.com"])
    assert.ok(
      (await first("rename", { profileRef: user.profileRef, name })).error,
    );
  assert.equal(
    (await first("rename", { profileRef: user.profileRef, name: "Player 01" }))
      .displayName,
    "Player 01",
  );
  const other = await second();
  assert.equal(other.signedIn, false);
  assert.equal(other.played, 0);
  assert.ok((await sign(second, other.profileRef)).reload);
  const recovered = await second();
  assert.equal(recovered.displayName, "Player 01");
  assert.deepEqual(recovered.stats, user.stats);
  assert.equal((await second("play", { mode: "daily" })).done, true);
  assert.equal((await second("leave")).stats.daily.played, 1);
  await second("logout");
  assert.deepEqual(
    await second("play", {
      mode: "practice",
      expectedProfile: recovered.profileRef,
    }),
    { sessionLost: true },
  );
  assert.equal((await second()).played, 0);
  assert.ok(
    (
      await first("deleteProfile", {
        profileRef: user.profileRef,
        confirm: true,
      })
    ).reload,
  );
  const original = await first("leave");
  assert.equal(original.signedIn, false);
  assert.equal(original.displayName, undefined);
  assert.equal(original.played, 1);
});
test("local reset time follows DST for the next UTC boundary", () => {
  const source = readFileSync("public/profile.js", "utf8");
  const reset = runInNewContext(source + "\nlocalReset", {
    Date: class extends Date {
      static now() {
        return 0;
      }
      toLocaleTimeString(_, settings) {
        return super.toLocaleTimeString("en-US", {
          ...settings,
          timeZone: "America/New_York",
        });
      }
    },
  });
  assert.match(reset(Date.parse("2026-12-31T00:00Z")), /7:00 PM EST/);
  assert.match(reset(Date.parse("2026-07-01T00:00Z")), /8:00 PM EDT/);
});
