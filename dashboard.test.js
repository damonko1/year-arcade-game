import test, { after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { OAuth2Client } from "google-auth-library";

const email = "owner@example.invalid";
Object.assign(process.env, {
  DB: ":memory:",
  PORT: "0",
  NODE_ENV: "test",
  PLAYTEST: "false",
  GOOGLE_CLIENT_ID: "fixture.apps.googleusercontent.com",
  ADMIN_GOOGLE_EMAIL: email,
  ANALYTICS: "true",
  BACKUP_INTERVAL_HOURS: "0",
});
const { server } = await import("./server.js");
const { db } = await import("./storage.js");
const { report } = await import("./dashboard.js");
if (!server.listening) await once(server, "listening");
after(() => server.close());
const origin = "http://127.0.0.1:" + server.address().port;
const admin = (cookie = "", query = "") =>
  fetch(origin + "/admin" + query, { headers: { cookie } });
async function api(cookie, action, details = {}) {
  const res = await fetch(origin + "/api", {
    method: "POST",
    headers: { origin, cookie, "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...details }),
  });
  assert.equal(res.status, 200);
  return {
    data: await res.json(),
    cookie: res.headers.getSetCookie()[0]?.split(";")[0],
  };
}

test("private route requires an owner grant from verified Google login and a current session", async (t) => {
  const claims = {
    sub: "private-subject",
    email: email.toUpperCase(),
    email_verified: true,
  };
  t.mock.method(
    OAuth2Client.prototype,
    "verifyIdToken",
    async ({ idToken, audience }) => {
      assert.equal(audience, process.env.GOOGLE_CLIENT_ID);
      if (idToken === "bad") throw Error("Invalid token");
      return {
        getPayload: () => ({
          ...claims,
          ...{
            other: { sub: "second", email: "other@example.invalid" },
            unverified: { email_verified: false },
          }[idToken],
        }),
      };
    },
  );
  async function login(credential) {
    const guest = await api("", "status");
    assert.equal((await admin(guest.cookie)).status, 403);
    return api(guest.cookie, "login", {
      profileRef: guest.data.profileRef,
      credential,
    });
  }
  for (const cookie of ["", "rb_login=deadbeef", "rb=abcdef; admin=true"]) {
    const res = await admin(cookie, "/?view=monthly");
    assert.equal(res.status, 403);
    assert.equal(await res.text(), "Access denied");
  }
  assert.ok((await login("bad")).data.error);
  for (const credential of ["other", "unverified"]) {
    const { cookie } = await login(credential);
    assert.ok(cookie.startsWith("rb_login="));
    assert.equal((await admin(cookie)).status, 403);
  }
  delete process.env.ADMIN_GOOGLE_EMAIL;
  const old = await login("owner");
  process.env.ADMIN_GOOGLE_EMAIL = email;
  assert.equal((await admin(old.cookie)).status, 403);
  const { cookie } = await login("owner");
  for (const view of ["daily", "weekly", "monthly"]) {
    const res = await admin(cookie, "?view=" + view);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("cache-control"), /private, no-store/);
    assert.match(res.headers.get("x-robots-tag"), /noindex/);
    const html = await res.text();
    assert.match(html, /No player counts/);
    assert.match(html, /—/);
    assert.doesNotMatch(
      html,
      /private-subject|example.invalid|rb_login|<script/,
    );
  }
  for (const query of ["?view=constructor", "?end=2025-02-30", "?end=hello"]) {
    assert.equal((await admin(cookie, query)).status, 400);
  }
  process.env.ADMIN_GOOGLE_EMAIL = "changed@example.invalid";
  assert.equal((await admin(cookie)).status, 403);
  process.env.ADMIN_GOOGLE_EMAIL = email;
  await api(cookie, "logout");
  assert.equal((await admin(cookie)).status, 403);
  const expired = await login("owner");
  db.exec("UPDATE sessions SET expires=0");
  assert.equal((await admin(expired.cookie)).status, 403);
});
test("weighted retention, gaps, sparse zero counts, date boundaries and question allowlist", () => {
  const insert = db.prepare("INSERT INTO counters VALUES(?,?,?,?)");
  for (const [day, players, returning, consecutive] of [
    [1, 40, 0, 0],
    [2, 20, 10, 8],
    [3, 10, 4, 1],
    [8, 10, 2, 1],
  ]) {
    for (const [name, value] of Object.entries({
      players,
      returning,
      consecutive,
    }))
      if (value) insert.run("2026-01-0" + day, "all", name, value);
  }
  for (const [key, n] of Object.entries({
    starts: 3,
    finishes: 2,
    "seen/rb-001-01": 1,
    "points/rb-001-01": 0,
    "seen/secret": 4,
    "seen/<script>": 5,
  }))
    insert.run("2026-01-08", "friend", key, n);
  const r = report("2026-01-08", "weekly");
  assert.equal(r.start, "2026-01-02");
  assert.equal(r.active, 40 / 3);
  assert.equal(r.returning, 16 / 3);
  assert.equal(r.retention, 9 / 60);
  assert.equal(r.pairs, 2);
  assert.equal(r.games.starts - r.games.finishes, 1);
  assert.equal(r.modes.friend.starts, 3);
  assert.deepEqual(r.questions, [{ id: "rb-001-01", seen: 1, points: 0 }]);
  assert.equal(report("2026-01-01", "daily").returning, 0);
  assert.ok(Number.isNaN(report("2026-01-04", "daily").active));
  assert.equal(report("2026-01-08", "monthly").trend.length, 30);
});
