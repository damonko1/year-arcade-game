import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { OAuth2Client } from "google-auth-library";

const db = new DatabaseSync(process.env.DB || "recall.sqlite");
db.exec(`
  CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY, data TEXT);
  CREATE TABLE IF NOT EXISTS accounts(subject TEXT PRIMARY KEY, player TEXT UNIQUE);
  CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, player TEXT, expires INTEGER);
`);
export const save = (p) =>
  db
    .prepare("INSERT OR REPLACE INTO players VALUES (?,?)")
    .run(p.id, JSON.stringify(p));
export const get = (id) =>
  JSON.parse(
    db.prepare("SELECT data FROM players WHERE id=?").get(id)?.data || "null",
  );
export const playtest = process.env.PLAYTEST === "true";
export const clientId = playtest ? undefined : process.env.GOOGLE_CLIENT_ID;
const google = new OAuth2Client(clientId);
const makeGuest = () => ({
  id: randomUUID(),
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
export function identify(req, res) {
  const cookie = req.headers.cookie || "";
  const guestId = cookie.match(/(?:^|; )rb=([a-f0-9-]+)/)?.[1];
  const token = cookie.match(/(?:^|; )rb_login=([a-f0-9-]+)/)?.[1];
  const session =
    token &&
    db
      .prepare("SELECT player FROM sessions WHERE token=? AND expires>?")
      .get(token, Date.now());
  if (session) return { player: get(session.player), token };
  let player = guestId && get(guestId);
  const newGuest = !player;
  if (!player) {
    player = makeGuest();
    save(player);
    setCookie(res, "rb", player.id, 31536000);
  }
  return { player, newGuest };
}
export function signOut(res, token) {
  if (token) db.prepare("DELETE FROM sessions WHERE token=?").run(token);
  setCookie(res, "rb_login", "", 0);
}
export async function signIn(res, credential, guest) {
  if (!clientId || !credential) throw Error("Sign-in unavailable");
  const ticket = await google.verifyIdToken({
    idToken: credential,
    audience: clientId,
  });
  const { sub } = ticket.getPayload();
  if (!sub) throw Error("Missing account");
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
    db.prepare("INSERT INTO accounts VALUES (?,?)").run(sub, player);
    save(profile);
  }
  const token = randomUUID();
  db.prepare("DELETE FROM sessions WHERE expires<=?").run(Date.now());
  db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(
    token,
    player,
    Date.now() + 1000 * lifetime,
  );
  setCookie(res, "rb_login", token, lifetime);
}

export function ready() {
  db.prepare("SELECT 1 FROM players LIMIT 1").get();
}

export function deleteProfile(res, player, token) {
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("DELETE FROM sessions WHERE player=?").run(player.id);
    db.prepare("DELETE FROM accounts WHERE player=?").run(player.id);
    db.prepare("DELETE FROM players WHERE id=?").run(player.id);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  setCookie(res, token ? "rb_login" : "rb", "", 0);
}
