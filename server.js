import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { randomInt } from "node:crypto";
import { save, get, identify, clientId, signIn, signOut } from "./profiles.js";
import { bank } from "./trivia.js";
import { score } from "./public/rules.js";

const day = () => new Date().toISOString().slice(0, 10);
const active = new Map(),
  rooms = new Map();
const ROOM_TIMEOUT = 10 * 60 * 1000;
function hostRoom(id) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code;
  do {
    code = Array.from(
      { length: 6 },
      () => alphabet[randomInt(alphabet.length)],
    ).join("");
  } while (rooms.has(code));
  rooms.set(code, { id, expires: Date.now() + ROOM_TIMEOUT });
  return code;
}
function roomFor(id) {
  for (const [code, room] of rooms) if (room.id === id) return code;
}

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
    start: Date.now() + (ids.length === 2 ? 3000 : 0),
    history: [],
    answers: {},
  };
  for (const id of ids) {
    rooms.delete(roomFor(id));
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
  if (forfeit) g.forfeit = forfeit;
  for (const p of g.ids.map(get)) {
    p.exact =
      (p.exact || 0) +
      g.history.filter((r) => r.answers[p.id].guess === r.year).length;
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
function api(p, { action, mode, guess, round, code }) {
  const now = Date.now(),
    id = p.id;
  let g = active.get(id);
  if (g) advance(g, now);
  if (action === "leave") {
    rooms.delete(roomFor(id));
    if (g?.mode === "friend" && !g.done) end(g, id);
    active.delete(id);
    g = null;
  }
  let error;
  if (action === "play" && (!g || g.done)) {
    g = null;
    p = get(id);
    active.delete(id);
    rooms.delete(roomFor(id));
    if (mode === "daily") {
      g = p.daily?.date === day() ? p.daily.game : create(mode, id);
      active.set(id, g);
    } else if (mode === "practice") g = create(mode, id);
    else if (mode === "host") hostRoom(id);
    else if (mode === "join") {
      const room = rooms.get(code);
      if (
        !room ||
        room.expires <= now ||
        room.id === id ||
        active.has(room.id)
      ) {
        error = "Room unavailable. Check the code or ask for a new one.";
      } else g = create("friend", room.id, id);
    }
  }
  const hosted = roomFor(id);
  if (hosted) {
    if (rooms.get(hosted).expires > now) return { waiting: true, code: hosted };
    rooms.delete(hosted);
    error = "Your room expired. Create a new one to play.";
  }
  if (!g) {
    const { played, best, exact, streak, last, daily } = get(id);
    return {
      played,
      best,
      exact: exact || 0,
      error,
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
  const elapsed = Date.now() - g.start;
  return {
    mode: g.mode,
    round: g.round,
    elapsed,
    done: Boolean(g.done),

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
  for (const [code, room] of rooms) if (now >= room.expires) rooms.delete(code);
  for (const [id, g] of active) {
    advance(g, now);
    if (now - g.start > 3600000) active.delete(id);
  }
}, 500).unref();

const assets = new Map();
function asset(url, file, type) {
  assets.set("/" + url, [readFileSync(file), type]);
}
const mime = {
  svg: "image/svg+xml",
  css: "text/css",
  html: "text/html",
  js: "text/javascript",
  woff2: "font/woff2",
  png: "image/png",
  txt: "text/plain",
};
for (const dir of ["", "assets/"]) {
  for (const name of readdirSync("public/" + dir)) {
    const type = mime[name.split(".").at(-1)];
    if (type) asset(dir + name, "public/" + dir + name, type);
  }
}
asset(
  "pixel.woff2",
  "node_modules/@fontsource/jersey-15/files/jersey-15-latin-400-normal.woff2",
  "font/woff2",
);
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
        if (body.length > 8192) throw Error();
      }
      const data = JSON.parse(body);
      const { player, token } = identify(req, res);
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store");
      if (data.action === "login" || data.action === "logout") {
        if (data.action === "logout") signOut(res, token);
        else {
          if (
            token ||
            !req.headers.origin ||
            new URL(req.headers.origin).host !== req.headers.host
          )
            return res.end(
              JSON.stringify({ error: "Sign-in origin mismatch." }),
            );
          try {
            await signIn(res, data.credential, player);
          } catch {
            return res.end(
              JSON.stringify({ error: "Sign-in failed. Please try again." }),
            );
          }
        }
        return res.end(JSON.stringify({ reload: true }));
      }
      const result = api(player, data);
      if (!result.mode && !result.waiting) {
        result.signedIn = !!token;
        if (!token) result.clientId = clientId;
      }
      return res.end(JSON.stringify(result));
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
