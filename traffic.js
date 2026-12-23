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

export function checkTraffic(req, data) {
  let address = req.socket.remoteAddress;
  if (process.env.RENDER === "true") {
    const forwarded = req.headers["x-forwarded-for"]?.split(",")[0].trim();
    if (isIP(forwarded)) address = forwarded;
  }
  // Allow several simultaneous friend duels on the same Wi-Fi.
  const general = retryAfter("api:" + address, 2400);
  if (general) return general;
  if (data.action === "login") return retryAfter("login:" + address, 10);
  if (data.action === "play" && ["host", "join"].includes(data.mode))
    return retryAfter("rooms:" + address, 30);
  if (!req.headers.cookie?.includes("rb="))
    return retryAfter("new:" + address, 90);
  return 0;
}
