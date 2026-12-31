import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { runInNewContext } from "node:vm";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { retryAfter, checkTraffic } from "./traffic.js";

test("limits expire and room limits leave ordinary gameplay available", () => {
  assert.equal(retryAfter("user", 1, 0), 0);
  assert.equal(retryAfter("user", 1, 500), 60);
  assert.equal(retryAfter("user", 1, 60000), 0);
  const req = { socket: { remoteAddress: "127.0.0.1" }, headers: {} };
  for (let i = 0; i < 30; i++)
    assert.equal(checkTraffic(req, { action: "play", mode: "join" }), 0);
  assert.ok(checkTraffic(req, { action: "play", mode: "join" }) > 0);
  for (let i = 0; i < 10; i++)
    assert.equal(checkTraffic(req, { action: "login" }), 0);
  assert.ok(checkTraffic(req, { action: "login" }) > 0);
  assert.equal(checkTraffic(req, { action: "status" }), 0);
});

test("guest stats and Daily survive restart and backup restore", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "rb-"));
  const db = join(dir, "original.sqlite");
  const PORT = 43000 + (process.pid % 10000);
  const origin = "http://127.0.0.1:" + PORT;
  let proc,
    cookie = "";
  const stop = async () => {
    if (proc && proc.exitCode === null && proc.signalCode === null) {
      const exited = once(proc, "exit");
      proc.kill();
      await exited;
    }
  };
  t.after(async () => {
    await stop();
    rmSync(dir, { recursive: true, force: true });
  });
  async function start(DB) {
    proc = spawn(process.execPath, ["server.js"], {
      env: {
        ...process.env,
        DB,
        PORT,
        PLAYTEST: "false",
        DAILY_LAUNCH_DATE: new Date().toISOString().slice(0, 10),
        NODE_ENV: "production",
        GOOGLE_CLIENT_ID: "",
      },
      stdio: "inherit",
    });
    for (let i = 0; i < 100; i++) {
      try {
        const health = await fetch(origin + "/healthz");
        if (health.ok) {
          assert.equal(health.headers.get("set-cookie"), null);
          return;
        }
      } catch {}
      await wait(40);
    }
    assert.fail("No healthy game server");
  }
  async function api(action, params = {}) {
    const r = await fetch(origin + "/api", {
      method: "POST",
      headers: { cookie, origin, "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...params }),
    });
    if (!cookie) {
      const header = r.headers.get("set-cookie");
      assert.match(header, /; Secure/);
      cookie = header.split(";")[0];
    }
    assert.ok(r.ok);
    return r.json();
  }
  await start(db);
  const dataPage = await (await fetch(origin + "/data")).text();
  assert.match(dataPage, /survive server restarts/);
  assert.match(dataPage, /When analytics are enabled/);
  assert.match(dataPage, /aggregate gameplay analytics for up to 12 months/);
  assert.match(
    dataPage,
    /last activity date used for analytics for up to 12 months/,
  );
  assert.match(dataPage, /mailto:recallbuzzer-support@googlegroups.com/);
  assert.doesNotMatch(dataPage, /playtest/i);
  assert.doesNotMatch(await (await fetch(origin + "/faq")).text(), /playtest/i);
  await api("play", { mode: "daily" });
  for (let round = 0; round < 5; round++) {
    await api("guess", { round, guess: 1900 });
    if (round < 4) await api("next", { round });
  }
  const before = await api("leave");
  assert.equal(before.streak, 1);
  assert.equal(before.played, 1);
  const copy = execFileSync(process.execPath, ["backup.js"], {
    env: { ...process.env, DB: db, BACKUP_DIR: dir },
    encoding: "utf8",
  }).trim();
  await stop();
  await start(db);
  assert.deepEqual(await api("status"), before);
  await stop();
  await start(copy);
  assert.deepEqual(await api("status"), before);
  const completed = await api("play", { mode: "daily" });
  assert.equal(completed.dailyNumber, 1);
  assert.equal(completed.streak, 1);
  assert.equal(completed.history.length, 5);
  assert.equal(completed.points, before.best);
  await api("leave");
  const stale = await api("deleteProfile", {
    confirm: true,
    profileRef: "previous-tab",
  });
  assert.match(stale.error, /changed profiles/);
  assert.equal((await api("status")).played, 1);
  assert.equal(
    (
      await api("deleteProfile", {
        confirm: true,
        profileRef: before.profileRef,
      })
    ).reload,
    true,
  );
  assert.equal((await api("status")).played, 0);
});

test("sharing from the original host uses the public domain and local games stay local", () => {
  const location = new URL("https://recallbuzzer.onrender.com/");
  const origin = runInNewContext(
    readFileSync("public/results.js", "utf8") + "\nshareOrigin",
    {
      URL,
      location,
      document: {
        querySelector(selector) {
          assert.equal(selector, 'link[rel="canonical"]');
          return { href: "https://playrecallbuzzer.com/" };
        },
      },
    },
  );
  assert.equal(origin(), "https://playrecallbuzzer.com");
  location.href = "http://localhost:3000/";
  assert.equal(origin(), "http://localhost:3000");
});

test("Daily shares show the launch number, accuracy, exact count and streak without spoilers", () => {
  const share = runInNewContext(
    readFileSync("public/results.js", "utf8") + "\nshareScore",
    {
      fmt: (n) => n.toLocaleString("en-US"),
      location: { origin: "https://game.example" },
    },
  );
  const game = {
    mode: "daily",
    dailyNumber: 1,
    points: 4327,
    streak: 1,
    history: [0, 0, -3, 4, 1].map((delta, i) => ({
      year: 1900 + i,
      guess: 1900 + i + delta,
      ms: 6400,
    })),
  };
  assert.equal(
    share(game),
    `RecallBuzzer #001
🟩 🟩 🟨 🟦 🟨
4,327 / 5,000
🎯 2 exact guesses
🔥 1-day streak

Can you beat me?
https://game.example`,
  );
  game.dailyNumber = 42;
  assert.match(share(game), /^RecallBuzzer #042\n/);
  game.dailyNumber = null;
  game.history[0].guess = null;
  assert.match(share(game), /^RecallBuzzer Daily\n⬜/);
  assert.match(share(game), /🎯 1 exact guess\n/);
});

test("migration preserves old profiles, rejects newer schemas, rolls back and prunes only inactive guests", async (t) => {
  const { DatabaseSync } = await import("node:sqlite");
  const dir = mkdtempSync(join(tmpdir(), "rb-schema-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const DB = join(dir, "legacy.sqlite");
  const db = new DatabaseSync(DB);
  db.exec(`CREATE TABLE players(id TEXT PRIMARY KEY, data TEXT);
    INSERT INTO players VALUES ('guest','{"played":7}'),('linked','{}');`);
  db.close();
  function run(code, path = DB) {
    return execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        'import {db, transaction, cleanup, ready} from "./storage.js";' + code,
      ],
      {
        env: {
          ...process.env,
          DB: path,
          NODE_ENV: "production",
          PLAYTEST: "false",
          GUEST_RETENTION_DAYS: "30",
          BACKUP_INTERVAL_HOURS: "0",
        },
        stdio: "pipe",
        encoding: "utf8",
      },
    );
  }
  const result = run(`
    ready();
    try { transaction(() => { db.exec("DELETE FROM players"); throw Error("stop"); }); } catch {}
    console.log(db.prepare("SELECT data FROM players WHERE id='guest'").get().data);
    db.exec("INSERT INTO accounts VALUES('abc','linked'); INSERT INTO sessions VALUES('token','linked',0)");
    cleanup(Date.now() + 31*86400000);
    console.log(db.prepare("SELECT id FROM players").all().map(r=>r.id).join(), db.prepare("SELECT count(*) n FROM sessions").get().n);
    db.exec("PRAGMA user_version=999");
  `);
  assert.equal(result.trim(), '{"played":7}\nlinked 0');
  assert.throws(() => run(""), /newer game release/);
  assert.throws(() => run("", ":memory:"), /absolute DB/);
});

test("shared Wi-Fi allows simultaneous duels and limits a noisy guest separately", () => {
  const req = { socket: { remoteAddress: "192.0.2.25" }, headers: {} };
  for (let i = 0; i < 20; i++) {
    req.headers.cookie = "rb=" + String(i).padStart(36, "0");
    for (let poll = 0; poll < 120; poll++)
      assert.equal(checkTraffic(req, { action: "status" }), 0);
  }
  for (let i = 0; i < 240; i++)
    assert.equal(checkTraffic(req, { action: "status" }), 0);
  assert.ok(checkTraffic(req, { action: "status" }) > 0);
  req.headers.cookie = "rb=" + "f".repeat(36);
  assert.equal(checkTraffic(req, { action: "status" }), 0);
});
