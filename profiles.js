import { grantOwner } from "./owner.js";
import { db, transaction, playtest } from "./storage.js";
export { playtest, ready } from "./storage.js";
import { randomUUID } from "node:crypto";
import { newPlayerDelay } from "./traffic.js";
import { withStats } from "./player-stats.js";
import { OAuth2Client } from "google-auth-library";

const upsert = db.prepare(
  "INSERT INTO players(id,data,seen) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,seen=excluded.seen",
);
const lookup = db.prepare("SELECT data FROM players WHERE id=?");
const findSession = db.prepare(
  "SELECT player FROM sessions WHERE token=? AND expires>?",
);
export const save = (p) => upsert.run(p.id, JSON.stringify(p), Date.now());
export const get = (id) =>
  withStats(JSON.parse(lookup.get(id)?.data || "null"));

// Basic Google sign-in is exempt from the OAuth console's tester list.
// Use a separate ID setting so older releases also keep private tests hidden.
export const testingLogin =
  !process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_TEST_CLIENT_ID;
const testers = new Set(
  (process.env.GOOGLE_TEST_EMAILS || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean),
);
export const clientId = playtest
  ? undefined
  : process.env.GOOGLE_CLIENT_ID ||
    (testers.size ? process.env.GOOGLE_TEST_CLIENT_ID : undefined);
const google = new OAuth2Client(clientId);
const makeGuest = () => ({
  id: randomUUID(),
  // Separate from the login/guest cookie. Bind destructive UI to the profile shown.
  profileRef: randomUUID(),
  played: 0,
  best: 0,
  streak: 0,
  exact: 0,
});
const lifetime = 30 * 86400;
function setCookie(res, name, value, seconds) {
  res.appendHeader(
    "Set-Cookie",
    name +
      "=" +
      value +
      "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
      seconds +
      (process.env.NODE_ENV === "production" ? "; Secure" : ""),
  );
}
export function identify(req, res, create = true) {
  const cookie = req.headers.cookie || "";
  const guestId = cookie.match(/(?:^|; )rb=([a-f0-9-]+)/)?.[1];
  const token = cookie.match(/(?:^|; )rb_login=([a-f0-9-]+)/)?.[1];
  const session = token && findSession.get(token, Date.now());
  if (session) return { player: get(session.player), token };
  if (token) setCookie(res, "rb_login", "", 0);
  let player = guestId && get(guestId);
  const newGuest = !player;
  if (!player) {
    if (!create) return { newGuest: true };
    if (req.socket) {
      const delay = newPlayerDelay(req);
      if (delay) return { delay };
    }
    player = makeGuest();
    save(player);
    setCookie(res, "rb", player.id, 31536000);
  }
  if (!newGuest && Number(process.env.GUEST_RETENTION_DAYS) > 0) {
    const now = Date.now();
    db.prepare("UPDATE players SET seen=? WHERE id=? AND seen<?").run(
      now,
      player.id,
      now - 3600000,
    );
  }
  return { player, newGuest };
}
export function signOut(res, token) {
  if (token) db.prepare("DELETE FROM sessions WHERE token=?").run(token);
  setCookie(res, "rb_login", "", 0);
}
export async function signIn(res, credential, guest) {
  if (!clientId || typeof credential !== "string" || !credential)
    throw Error("Sign-in unavailable");
  const ticket = await google.verifyIdToken({
    idToken: credential,
    audience: clientId,
  });
  const { sub, email, email_verified } = ticket.getPayload();
  if (
    testingLogin &&
    (email_verified !== true || !testers.has(email?.toLowerCase()))
  )
    throw Error("Private test");
  if (!sub) throw Error("Missing account");
  const token = randomUUID();
  transaction(() => {
    let player = db
      .prepare("SELECT player FROM accounts WHERE subject=?")
      .get(sub)?.player;
    if (!player) {
      // Separate account IDs cannot be used as guest cookies. Preserve the
      // guest's own data and copy their record on the first sign-in only.
      player = "account:" + randomUUID();
      const profile = JSON.parse(
        JSON.stringify(get(guest.id)).replaceAll(guest.id, player),
      );
      profile.profileRef = randomUUID();
      db.prepare("INSERT INTO accounts VALUES (?,?)").run(sub, player);
      save(profile);
    }
    db.prepare("DELETE FROM sessions WHERE expires<=?").run(Date.now());
    db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(
      token,
      player,
      Date.now() + 1000 * lifetime,
    );
  });
  grantOwner(token, { sub, email, email_verified });
  setCookie(res, "rb_login", token, lifetime);
}

export function deleteProfile(res, player, token) {
  transaction(() => {
    db.prepare("DELETE FROM sessions WHERE player=?").run(player.id);
    db.prepare("DELETE FROM accounts WHERE player=?").run(player.id);
    db.prepare("DELETE FROM players WHERE id=?").run(player.id);
  });
  setCookie(res, token ? "rb_login" : "rb", "", 0);
}
