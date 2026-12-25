// Fixed-size benchmark, bound to the local test process only.
import { once } from "node:events";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { statSync } from "node:fs";
Object.assign(process.env, {
  PORT: "0",
  DB: ":memory:",
  PLAYTEST: "true",
  ANALYTICS: "false",
});
const { server } = await import("../server.js");
if (!server.listening) await once(server, "listening");
const target = "http://127.0.0.1:" + server.address().port + "/api";
const times = [];
function client() {
  let cookie = "";
  return async (action = "status", args = {}) => {
    const start = performance.now();
    const r = await fetch(target, {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({ action, ...args }),
    });
    assert.equal(r.status, 200);
    cookie ||= r.headers.get("set-cookie").split(";")[0];
    const data = await r.json();
    assert(!data.error);
    times.push(performance.now() - start);
    return data;
  };
}
try {
  const players = Array.from({ length: 24 }, client);
  await Promise.all(
    players.map(async (p) => {
      await p("play", { mode: "practice" });
      for (let round = 0; round < 5; round++) {
        const r = await p("guess", { round, guess: 1980 });
        assert.equal(r.history.length, round + 1);
        if (round < 4) await p("next", { round });
      }
      await p("leave");
    }),
  );
  await Promise.all(
    players.slice(0, 12).map(async (host, i) => {
      const { code } = await host("play", { mode: "host" });
      const friend = players[i + 12];
      await friend("play", { mode: "join", code });
      for (let j = 0; j < 12; j++) {
        await Promise.all([host(), friend()]);
        await wait(300);
      }
      await host("guess", { round: 0, guess: 1900 });
      const result = await friend("guess", { round: 0, guess: 1910 });
      assert.equal(result.history.length, 1);
      await host("leave");
      await friend("leave");
    }),
  );
  times.sort((a, b) => a - b);
  console.log(
    "24 local players, 24 complete Practice games, 12 concurrent duels through first reveal",
  );
  console.log({
    requests: times.length,
    p50ms: times[Math.floor(times.length * 0.5)].toFixed(2),
    p95ms: times[Math.floor(times.length * 0.95)].toFixed(2),
    rssMiB: Math.round(process.memoryUsage().rss / 1048576),
  });
  for (const file of ["stage", "portrait"]) {
    const size = statSync("public/assets/" + file + ".webp").size;
    assert(size < 250000);
    console.log(file, size, "bytes");
  }
} finally {
  server.close();
}
