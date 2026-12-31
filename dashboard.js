import { db } from "./storage.js";
import { enabled } from "./metrics.js";
import { monitor } from "./monitor.js";
import { isOwner } from "./owner.js";
import { render } from "./dashboard-view.js";

const windows = { daily: 1, weekly: 7, monthly: 30 };
export const shift = (day, n) =>
  new Date(Date.parse(day) + 86400000 * n).toISOString().slice(0, 10);

export function report(end, view) {
  const length = windows[view],
    start = shift(end, 1 - length);
  const span = length === 1 ? 14 : length;
  const days = Array.from({ length: span }, (_, i) => shift(end, i + 1 - span));
  const daily = new Map();
  const modes = { daily: {}, practice: {}, friend: {} };
  const games = {},
    questions = new Map();
  const add = (obj, key, n) => (obj[key] = (obj[key] ?? 0) + n);
  for (const { day, mode, name, amount } of db
    .prepare(
      "SELECT day,mode,name,amount FROM counters WHERE day BETWEEN ? AND ?",
    )
    .iterate(shift(days[0], -1), end)) {
    if (!Number.isSafeInteger(amount) || amount < 0) continue;
    if (mode === "all") {
      if (!["players", "returning", "consecutive"].includes(name)) continue;
      if (!daily.has(day)) daily.set(day, {});
      daily.get(day)[name] = amount;
    } else if (day >= start && Object.hasOwn(modes, mode)) {
      const match =
        /^(seen|points|exact)\/((?:rb|friend|practice)-[0-9]+-[0-9]+)$/.exec(
          name,
        );
      if (match) {
        const [, key, id] = match;
        if (!questions.has(id)) questions.set(id, { id });
        add(questions.get(id), key, amount);
      } else if (
        /^(starts|finishes|points|scores|round[1-5]|attempts|clue[1-3]|timeouts|copy|scorecard|rooms|forfeits|hintSamples|hintUsed)$/.test(
          name,
        )
      ) {
        add(games, name, amount);
        add(modes[mode], name, amount);
      }
    }
  }
  const trend = days.map((day) => {
    const row = daily.get(day);
    return {
      day,
      active: row?.players,
      returning: row?.players != null ? (row.returning ?? 0) : null,
    };
  });
  let samples = 0,
    active = 0,
    returning = 0,
    retained = 0,
    eligible = 0,
    pairs = 0;
  for (const row of trend.slice(-length)) {
    if (row.active == null) continue;
    samples++;
    active += row.active;
    returning += row.returning;
    const yesterday = daily.get(shift(row.day, -1))?.players;
    if (yesterday) {
      pairs++;
      eligible += yesterday;
      retained += daily.get(row.day).consecutive ?? 0;
    }
  }
  return {
    view,
    start,
    end,
    length,
    trend,
    samples,
    pairs,
    active: active / samples,
    returning: returning / samples,
    retention: retained / eligible,
    games,
    modes,
    questions: [...questions.values()]
      .filter((q) => q.seen)
      .sort((a, b) => a.points / a.seen - b.points / b.seen),
  };
}

export function dashboard(req, res) {
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  );
  if (req.method !== "GET" || !isOwner(req)) {
    res.writeHead(403);
    return res.end("Access denied");
  }
  const query = new URLSearchParams(req.url.split("?")[1]);
  const today = new Date().toISOString().slice(0, 10);
  const end = query.get("end") ?? today,
    view = query.get("view") ?? "weekly";
  if (
    !Object.hasOwn(windows, view) ||
    !/^20\d\d-\d\d-\d\d$/.test(end) ||
    !Number.isFinite(Date.parse(end)) ||
    end > today ||
    shift(end, 0) !== end
  ) {
    res.writeHead(400);
    return res.end("Invalid period");
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(render(report(end, view), monitor.status(), today, enabled, shift));
}
