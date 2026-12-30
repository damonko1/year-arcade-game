import { isIP } from "node:net";

// One instance serves the entire game. Keep these short-lived counters out of SQLite.
const buckets = new Map();
const windowMs = 60000;
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets)
    if (bucket.end <= now) buckets.delete(key);
}, windowMs).unref();

export function retryAfter(key, limit, now = Date.now()) {
  let bucket = buckets.get(key);
  if (!bucket || bucket.end <= now) {
    bucket = { count: 0, end: now + windowMs };
    buckets.set(key, bucket);
  }
  return ++bucket.count > limit ? Math.ceil((bucket.end - now) / 1000) : 0;
}

function addressOf(req) {
  let address = req.socket.remoteAddress;
  if (process.env.RENDER === "true") {
    const forwarded = req.headers["x-forwarded-for"]?.split(",").at(-1)?.trim();
    if (isIP(forwarded)) address = forwarded;
  }
  return address;
}
// Count actual allocations including expired browser cookies.
export const newPlayerDelay = (req) => retryAfter("new:" + addressOf(req), 90);
export function checkTraffic(req, data) {
  const address = addressOf(req);
  // Leave room for classroom Wi-Fi. One session still has a smaller budget.
  const general = retryAfter("api:" + address, 4800);
  if (general) return general;
  if (data.action === "clientError" || data.action === "share")
    return retryAfter("events:" + address, 60);
  const guest = req.headers.cookie?.match(
    /(?:^|; )rb=([a-f0-9-]{36})(?:;|$)/,
  )?.[1];
  if (guest) {
    const personal = retryAfter("guest:" + guest, 360);
    if (personal) return personal;
  }
  if (data.action === "login") return retryAfter("login:" + address, 10);
  if (data.action === "play" && ["host", "join"].includes(data.mode))
    return retryAfter("rooms:" + address, 30);
  return 0;
}
