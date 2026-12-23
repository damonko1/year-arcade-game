import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { bank } from "./trivia.js";
import { score } from "./public/rules.js";

const db = new DatabaseSync(process.env.DB || "recall.sqlite");
db.exec("CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY, data TEXT)");
const save = (p) =>
  db
    .prepare("INSERT OR REPLACE INTO players VALUES (?,?)")
    .run(p.id, JSON.stringify(p));
const get = (id) =>
  JSON.parse(
    db.prepare("SELECT data FROM players WHERE id=?").get(id)?.data || "null",
  );
const day = () => new Date().toISOString().slice(0, 10);
const active = new Map(),
  queue = new Map();
function deck(daily) {
  let seed = Math.floor(Date.now() / 86400000);
  // Mix adjacent UTC days before drawing the first question.
  for (let i = 0; i < 4; i++) seed = (seed * 16807) % 2147483647;
  const random = () =>
    daily ? (seed = (seed * 16807) % 2147483647) / 2147483647 : Math.random();
  const pool = [...bank];
  return Array.from(
    { length: 5 },
    () => pool.splice(Math.floor(random() * pool.length), 1)[0],
  );
}
function create(mode, ...ids) {
  const game = {
    mode,
    ids,
    questions: deck(mode === "daily"),
    round: 0,
    start: Date.now() + (ids.length === 2 ? 1300 : 0),
    history: [],
    answers: {},
  };
  for (const id of ids) {
    queue.delete(id);
    active.set(id, game);
  }
  if (mode === "daily") {
    const p = get(ids[0]);
    p.daily = { date: day(), game };
    save(p);
  }
  return game;
}
function total(g, id) {
  return g.history.reduce((sum, r) => sum + r.answers[id].points, 0);
}
function end(g, forfeit) {
  g.done = true;
  const [a, b] = g.ids.map(get);
  if (b) {
    const result = forfeit
      ? Number(forfeit === b.id)
      : Math.sign(total(g, a.id) - total(g, b.id)) / 2 + 0.5;
    const delta = Math.round(
      32 * (result - 1 / (1 + 10 ** ((b.rating - a.rating) / 400))),
    );
    a.rating += delta;
    b.rating -= delta;
    g.delta = { [a.id]: delta, [b.id]: -delta };
    g.forfeit = forfeit;
  }
  for (const p of [a, b].filter(Boolean)) {
    p.played++;
    p.best = Math.max(p.best, total(g, p.id));
    if (g.mode === "daily") {
      p.streak =
        p.last ===
        new Date(Date.parse(p.daily.date) - 86400000).toISOString().slice(0, 10)
          ? p.streak + 1
          : 1;
      p.last = p.daily.date;
      p.daily.game = g;
    }
    save(p);
  }
}
function advance(g, now) {
  if (g.done) return;
  if (g.reveal) {
    if (g.ids.length === 2 && now >= g.reveal + 5500) next(g, g.reveal + 5500);
    return;
  }
  const q = g.questions[g.round];
  if (now - g.start >= 30000) {
    for (const id of g.ids)
      g.answers[id] ??= { guess: null, ms: 30000, points: 0 };
  }
  if (g.ids.every((id) => g.answers[id])) {
    g.reveal = now;
    g.history.push({ ...q, answers: g.answers });
    if (g.round === 4) end(g);
    else if (g.mode === "daily") {
      const p = get(g.ids[0]);
      p.daily.game = g;
      save(p);
    }
  }
}
function next(g, now) {
  g.round++;
  g.start = now;
  g.answers = {};
  delete g.reveal;
}
function api(p, { action, mode, guess, round }) {
  const now = Date.now(),
    id = p.id;
  let g = active.get(id);
  if (g) advance(g, now);
  if (action === "leave") {
    queue.delete(id);
    if (g?.mode === "ranked" && !g.done) end(g, id);
    active.delete(id);
    g = null;
  }
  if (action === "play" && (!g || g.done)) {
    p = get(id);
    active.delete(id);
    queue.delete(id);
    if (mode === "daily") {
      g = p.daily?.date === day() ? p.daily.game : create(mode, id);
      active.set(id, g);
    } else if (mode === "practice") g = create(mode, id);
    else if (mode === "ranked") {
      const rival = [...queue]
        .filter(([, v]) => now - v.time < 4000)
        .sort(
          (a, b) =>
            Math.abs(a[1].rating - p.rating) - Math.abs(b[1].rating - p.rating),
        )[0];
      if (rival) g = create(mode, rival[0], id);
      else {
        queue.set(id, { time: now, rating: p.rating });
        g = null;
      }
    }
  }
  if (queue.has(id)) {
    queue.get(id).time = now;
    return { waiting: true, rating: p.rating };
  }
  if (!g) {
    const { played, best, rating, streak, last, daily } = get(id);
    return {
      played,
      best,
      rating,
      streak:
        last >= new Date(now - 86400000).toISOString().slice(0, 10)
          ? streak
          : 0,
      daily:
        daily?.date === day()
          ? daily.game.done
            ? "View results"
            : "Resume daily"
          : null,
    };
  }
  advance(g, now);
  const q = g.questions[g.round],
    other = g.ids.find((x) => x !== id);
  if (!g.done && round === g.round) {
    if (
      action === "guess" &&
      !g.reveal &&
      now >= g.start &&
      Number.isInteger(guess) &&
      guess >= 1800 &&
      guess <= new Date().getUTCFullYear()
    ) {
      g.answers[id] ??= {
        guess,
        ms: now - g.start,
        points: score(q.year, guess, now - g.start),
      };
      advance(g, now);
    }
    if (action === "next" && g.reveal && !other) {
      next(g, now);
      if (g.mode === "daily") {
        const player = get(id);
        player.daily.game = g;
        save(player);
      }
    }
  }
  const elapsed = now - g.start;
  return {
    mode: g.mode,
    round: g.round,
    elapsed,
    done: Boolean(g.done),
    delta: g.delta?.[id],
    rating: get(id).rating,
    forfeit: g.forfeit
      ? g.forfeit === id
        ? "You left"
        : "Opponent left"
      : null,
    locked: g.answers[id]?.guess,
    rivalLocked: !!g.answers[other],
    points: total(g, id),
    rival: other ? total(g, other) : null,
    clues: g.questions[g.round].clues.slice(
      0,
      elapsed < 0 ? 0 : 1 + Math.floor(elapsed / 10000),
    ),
    reveal: g.reveal ? now - g.reveal : null,
    history: g.history.map((r) => ({
      year: r.year,
      clues: r.clues,
      ...r.answers[id],
      opponent: r.answers[other],
    })),
  };
}
setInterval(() => {
  const now = Date.now();
  for (const [id, v] of queue) if (now - v.time > 5000) queue.delete(id);
  for (const [id, g] of active) {
    advance(g, now);
    if (now - g.start > 3600000) active.delete(id);
  }
}, 500).unref();

const assets = new Map();
function asset(url, file, type) {
  assets.set("/" + url, [readFileSync(file), type]);
}
for (const file of [
  "index.html",
  "app.js",
  "rules.js",
  "style.css",
  "buzzer.svg",
]) {
  asset(
    file,
    "public/" + file,
    file.endsWith("svg")
      ? "image/svg+xml"
      : file.endsWith("css")
        ? "text/css"
        : file.endsWith("html")
          ? "text/html"
          : "text/javascript",
  );
}
asset(
  "title.woff2",
  "node_modules/@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff2",
  "font/woff2",
);
asset(
  "body.woff2",
  "node_modules/@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2",
  "font/woff2",
);
for (const icon of [
  "volume-2",
  "volume-x",
  "chart-no-axes-column",
  "circle-question-mark",
  "arrow-right",
  "x",
  "lock",
]) {
  asset(
    icon + ".svg",
    "node_modules/lucide-static/icons/" + icon + ".svg",
    "image/svg+xml",
  );
}
createServer(async (req, res) => {
  try {
    const path = req.url.split("?")[0];
    if (
      path === "/api" &&
      req.method === "POST" &&
      req.headers["content-type"] === "application/json"
    ) {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 1024) throw Error();
      }
      const id = req.headers.cookie?.match(/(?:^|; )rb=([a-f0-9-]+)/)?.[1];
      let p = id && get(id);
      if (!p) {
        p = { id: randomUUID(), played: 0, best: 0, streak: 0, rating: 1000 };
        save(p);
        res.setHeader(
          "Set-Cookie",
          "rb=" +
            p.id +
            "; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000",
        );
      }
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify(api(p, JSON.parse(body))));
    }
    const file = assets.get(path === "/" ? "/index.html" : path);
    if (!file) {
      res.writeHead(404);
      return res.end();
    }
    res.setHeader("Content-Type", file[1]);
    res.end(file[0]);
  } catch (err) {
    console.error(err);
    res.writeHead(400);
    res.end();
  }
}).listen(process.env.PORT || 3000);
