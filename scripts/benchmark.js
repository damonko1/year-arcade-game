// A private throwaway database and loopback clients. Never accept a remote URL.
import { once } from "node:events";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const folder = mkdtempSync(join(tmpdir(), "recall-load-"));
Object.assign(process.env, {
  PORT: "0",
  DB: join(folder, "load.sqlite"),
  NODE_ENV: "test",
  PLAYTEST: "true",
  ANALYTICS: "false",
  BACKUP_INTERVAL_HOURS: "0",
  GUEST_RETENTION_DAYS: "0",
});
const { server } = await import("../server.js");
const { db } = await import("../storage.js");
if (!server.listening) await once(server, "listening");
const target = "http://127.0.0.1:" + server.address().port + "/api";
const times = [];
let compactBytes = 0,
  fullBytes = 0;
function client() {
  let cookie = "",
    state = {};
  return async (action = "status", args = {}) => {
    const start = performance.now();
    const response = await fetch(target, {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        action,
        expectedProfile: state.profileRef,
        gameId: state.gameId ?? null,
        roomCode: state.code ?? null,
        round: state.round,
        requireSession: !!cookie,
        historyCount: action === "status" ? state.history?.length : undefined,
        ...args,
      }),
    });
    assert.equal(response.status, 200);
    cookie ||= response.headers.get("set-cookie").split(";")[0];
    const data = await response.json();
    assert(!data.error && !data.sessionLost);
    if (data.mode && !data.history) {
      assert.equal(data.gameId, state.gameId);
      compactBytes += Buffer.byteLength(JSON.stringify(data));
      data.history = state.history;
      fullBytes += Buffer.byteLength(JSON.stringify(data));
    }
    state = data;
    times.push(performance.now() - start);
    return state;
  };
}
function storage(label) {
  const { players, bytes } = db
    .prepare(
      "SELECT COUNT(*) players, SUM(length(CAST(data AS BLOB))) bytes FROM players",
    )
    .get();
  console.log(label, {
    players,
    payloadBytesPerPlayer: Math.ceil(bytes / players),
    sqliteBytes: statSync(process.env.DB).size,
  });
}
async function play(player, mode) {
  await player("play", { mode });
  for (let round = 0; round < 5; round++) {
    const r = await player("guess", { guess: 1980 });
    assert.equal(r.history.length, round + 1);
    if (round < 4) await player("next");
  }
  await player("leave");
}
// Reuse the same profiles so post-GC growth is distinguishable from new
// player data. Keep the real one-minute request budgets enabled throughout.
async function soak(players) {
  assert(global.gc, "Run via npm run soak to measure retained heap");
  const baseline = players.map(() => 3);
  const samples = [];
  for (let batch = 1; batch <= 5; batch++) {
    await wait(62000);
    await Promise.all(
      players.map(async (p, i) => {
        for (let n = 0; n < 18; n++) {
          await play(p, "practice");
          baseline[i]++;
        }
        assert.equal((await p()).played, baseline[i]);
      }),
    );
    // Avoid measuring an ever-growing list of latency samples.
    times.length = 0;
    await wait(1000);
    global.gc();
    const { heapUsed, rss } = process.memoryUsage();
    const mib = (bytes) => +(bytes / 1048576).toFixed(2);
    samples.push(mib(heapUsed));
    console.log("Completed extra games", batch * 18 * players.length, {
      heapMiB: mib(heapUsed),
      rssMiB: mib(rss),
    });
  }
  console.log(
    "Post-GC heap change since first batch (MiB)",
    (samples.at(-1) - samples[0]).toFixed(2),
  );
  storage("After soak");
}

try {
  const players = Array.from({ length: 72 }, client);
  await Promise.all(players.map((p) => p()));
  storage("New guests");
  await Promise.all(players.map((p) => play(p, "practice")));
  await Promise.all(players.map((p) => play(p, "daily")));
  storage("After one Practice and Daily");
  // 15 hosts + 15 joins exercise the entire per-minute room allowance on one IP.
  // Other guests play while the duels poll.
  await Promise.all([
    ...players.slice(30).map((p) => play(p, "practice")),
    ...players.slice(0, 15).map(async (host, i) => {
      const friend = players[i + 15];
      const { code } = await host("play", { mode: "host" });
      await friend("play", { mode: "join", code });
      await host();
      await wait(3100);
      for (let round = 0; round < 5; round++) {
        const current = await Promise.all([host(), friend()]);
        assert(current.every((v) => v.round === round && v.elapsed >= 0));
        await Promise.all([
          host("guess", { guess: 1900 }),
          friend("guess", { guess: 1910 }),
        ]);
        const [a, b] = await Promise.all([host(), friend()]);
        assert.equal(a.history.length, round + 1);
        assert.equal(a.points, b.rival);
        assert.equal(a.rival, b.points);
        if (round < 4) {
          for (let n = 0; n < 5; n++) {
            await wait(1120);
            await Promise.all([host(), friend()]);
          }
        }
      }
      for (const p of [host, friend]) {
        const lobby = await p("leave");
        assert.equal(lobby.stats.friend.played, 1);
        assert.equal(lobby.played, 3);
      }
    }),
  ]);
  storage("After three games");
  times.sort((a, b) => a - b);
  const quantile = (q) => +times[Math.floor(times.length * q)].toFixed(2);
  console.log(
    "72 local players, 72 Dailies, 114 Practice games and 15 complete duels",
    {
      requests: times.length,
      p50ms: quantile(0.5),
      p95ms: quantile(0.95),
      p99ms: quantile(0.99),
      rssMiB: Math.round(process.memoryUsage().rss / 1048576),
      unchangedPollBytesSaved: fullBytes - compactBytes,
      unchangedPollPercentSaved: Math.round(
        100 * (1 - compactBytes / fullBytes),
      ),
    },
  );
  assert(fullBytes > compactBytes);
  if (process.argv.includes("--soak")) await soak(players.slice(0, 12));
  for (const asset of ["stage", "portrait"])
    assert(statSync("public/assets/" + asset + ".webp").size < 250000);
} finally {
  server.close();
  await once(server, "close");
  db.close();
  rmSync(folder, { recursive: true, force: true });
}
