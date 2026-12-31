// Grants exist only for this process and never outlive the Google login session.
import { db, playtest } from "./storage.js";

const grants = new Map();
const session =
  db.prepare(`SELECT 1 FROM sessions s JOIN accounts a ON a.player=s.player
  WHERE s.token=? AND s.expires>? AND a.subject=?`);

const configuredOwner = () =>
  process.env.ADMIN_GOOGLE_EMAIL?.trim().toLowerCase();

export function grantOwner(token, { sub, email, email_verified }) {
  const owner = configuredOwner();
  if (
    playtest ||
    !/^[^\s,;@]+@[^\s,;@]+$/.test(owner || "") ||
    email_verified !== true ||
    typeof email !== "string" ||
    email.toLowerCase() !== owner ||
    !sub
  )
    return;
  if (grants.size >= 32) grants.delete(grants.keys().next().value);
  grants.set(token, { owner, sub });
}

export function isOwner(req) {
  const token = req.headers.cookie?.match(
    /(?:^|;\s*)rb_login=([a-f0-9-]+)(?:;|$)/,
  )?.[1];
  const grant = grants.get(token);
  return (
    !!grant &&
    grant.owner === configuredOwner() &&
    !!session.get(token, Date.now(), grant.sub)
  );
}
