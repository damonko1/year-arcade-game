import { deck } from "../deck.js";
import { practiceBank, friendBank } from "../trivia.js";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
const origin = new URL(process.argv[2]).origin;
const health = await fetch(origin + "/healthz", {
  signal: AbortSignal.timeout(90000),
});
assert.equal(await health.text(), "ok");
const commit = health.headers.get("x-recall-release");
console.log("Release", commit);
if (process.argv[3]) assert.equal(commit, process.argv[3].slice(0, 12));
for (const path of [
  "/",
  "/game.webmanifest",
  "/assets/preview.jpg",
  "/faq",
  "/feedback",
  "/style.css",
  "/app.js",
]) {
  const res = await fetch(origin + path);
  assert.equal(res.status, 200, path);
  assert((await res.arrayBuffer()).byteLength > 0);
}

function client() {
  let cookie = "",
    state = {};
  return async (action = "status", params = {}) => {
    const res = await fetch(origin + "/api", {
      method: "POST",
      headers: { origin, cookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        requireSession: !!cookie,
        gameId: state.gameId ?? null,
        roomCode: state.code ?? null,
        round: state.round,
        ...params,
      }),
      signal: AbortSignal.timeout(15000),
    });
    assert.equal(res.status, 200);
    if (!cookie) cookie = res.headers.get("set-cookie").split(";")[0];
    state = await res.json();
    assert(!state.error && !state.sessionLost);
    if (state.mode) assert(state.gameId);
    return state;
  };
}
const a = client(),
  b = client();
const lobby = await a();
assert(
  lobby.playtest && !lobby.analytics && !lobby.clientErrors,
  "Only run game checks on a guest playtest with tracking off",
);
await b();
async function play(player, mode) {
  let s = await player("play", { mode });
  const expected = deck("daily");
  for (let i = 0; i < 5; i++) {
    assert(
      s.clues[0] &&
        (mode === "daily"
          ? s.clues[0] === expected[i].clues[0]
          : practiceBank.some((q) => q.clues[0] === s.clues[0])),
      mode + " pool mismatch",
    );
    s = await player("guess", { guess: 1900 });
    const r = s.history[i];
    assert(
      (mode === "daily" ? [expected[i]] : practiceBank).some(
        (q) => q.year === r.year && q.clues.every((c, j) => c === r.clues[j]),
      ),
    );
    if (i < 4) s = await player("next");
  }
  assert(s.done);
  assert.equal((await player()).points, s.points);
  await player("leave");
  console.log(mode, "all five rounds confirmed");
}
await play(a, "daily");
await play(b, "daily");
await play(a, "practice");
const { code } = await a("play", { mode: "host" });
assert(code);
await b("play", { mode: "join", code });
await wait(3100);
for (let i = 0; i < 5; i++) {
  const [x, y] = await Promise.all([a(), b()]);
  assert.equal(x.round, i);
  assert.equal(y.round, i);
  assert(
    x.clues[0] === y.clues[0] &&
      friendBank.some((q) => q.clues[0] === x.clues[0]),
  );
  await a("guess", { guess: 1900 });
  let s = await b("guess", { guess: 1950 });
  let t = await a();
  assert(
    s.history.length === i + 1 && s.points === t.rival && s.rival === t.points,
  );
  const r = s.history[i];
  assert(
    friendBank.some(
      (q) => q.year === r.year && q.clues.every((c, j) => c === r.clues[j]),
    ),
  );
  if (i < 4) await wait(5700);
  else assert(s.done && t.done);
}
console.log("duel all five rounds confirmed");
for (let player of [a, b]) await player("leave");
