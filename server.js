import * as metrics from "./metrics.js";
import { monitor } from "./monitor.js";
import { transaction } from "./storage.js";
import { createServer } from "node:http";
import { protect, serve, release } from "./http.js";
import { randomInt, randomUUID } from "node:crypto";
import { checkTraffic, requestDelay } from "./traffic.js";
import {
  save,
  get,
  identify,
  clientId,
  testingLogin,
  signIn,
  signOut,
  ready,
  deleteProfile,
  playtest,
} from "./profiles.js";
import { deck } from "./deck.js";
import { recordGame, pairCode } from "./player-stats.js";
import { score } from "./public/rules.js";

const day = () => new Date().toISOString().slice(0, 10);
const launchDate = process.env.DAILY_LAUNCH_DATE;
if (
  launchDate &&
  (!/^\d{4}-\d{2}-\d{2}$/.test(launchDate) ||
    !Number.isFinite(Date.parse(launchDate)) ||
    new Date(launchDate).toISOString().slice(0, 10) !== launchDate)
) {
  throw new Error("DAILY_LAUNCH_DATE must be a valid UTC date (YYYY-MM-DD)");
}
function dailyResult(id) {
  const { daily, streak } = get(id);
  const dailyNumber =
    launchDate && daily.date >= launchDate
      ? 1 + (Date.parse(daily.date) - Date.parse(launchDate)) / 86400000
      : null;
  return { dailyNumber, streak };
}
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
  metrics.roomCreated();
  rooms.set(code, { id, expires: Date.now() + ROOM_TIMEOUT });
  return code;
}
function roomFor(id) {
  for (const [code, room] of rooms) if (room.id === id) return code;
}

function create(mode, ...ids) {
  const players = ids.map(get);
  const questions = deck(
    mode,
    Date.now(),
    players.flatMap((p) => p.recent?.[mode] || []),
  );
  const game = {
    gameId: randomUUID(),
    mode,
    ids,
    questions,
    round: 0,
    start: Date.now() + (ids.length === 2 ? 3000 : 0),
    history: [],
    answers: {},
    ...(mode === "friend" ? { lastSeen: {} } : {}),
  };
  transaction(() => {
    metrics.started(game, players);
    if (mode === "friend") {
      for (const p of players) p.duelRef ??= randomUUID();
      game.pair = pairCode(players);
    }
    if (mode !== "daily") {
      for (const p of players) {
        p.recent ??= {};
        p.recent[mode] = [
          ...(p.recent[mode] || []),
          ...questions.map((q) => q.id),
        ].slice(-15);
        save(p);
      }
    }
    if (mode === "daily") {
      const p = players[0];
      p.daily = { date: day(), game };
      save(p);
    }
  });
  for (const id of ids) {
    rooms.delete(roomFor(id));
    active.set(id, game);
  }
  return game;
}
function total(g, id) {
  return g.history.reduce((sum, r) => sum + r.answers[id].points, 0);
}
function end(g, forfeit) {
  if (g.done) return;
  try {
    transaction(() => {
      g.done = true;
      if (forfeit) g.forfeit = forfeit;
      metrics.finished(
        g,
        g.ids.map((id) => total(g, id)),
      );
      for (const p of g.ids.map(get)) {
        p.exact =
          (p.exact || 0) +
          g.history.filter((r) => r.answers[p.id].guess === r.year).length;
        p.played++;
        p.best = Math.max(p.best, total(g, p.id));
        if (g.mode === "daily") {
          p.streak =
            p.last ===
            new Date(Date.parse(p.daily.date) - 86400000)
              .toISOString()
              .slice(0, 10)
              ? p.streak + 1
              : 1;
          p.last = p.daily.date;
          p.daily.game = g;
        }
        recordGame(p, g, g.mode === "daily" ? p.daily.date : day());
        save(p);
      }
    });
  } catch (error) {
    delete g.done;
    delete g.forfeit;
    throw error;
  }
}
// Only the player who skips gives up time. Both players still start together.
function elapsedFor(g, id, now) {
  return now - g.start + (g.skipped?.[id] ?? 0);
}
function saveDaily(g) {
  if (g.mode !== "daily") return;
  const player = get(g.ids[0]);
  player.daily.game = g;
  save(player);
}
function advance(g, now) {
  if (g.done) return;
  if (g.reveal) {
    if (g.ids.length === 2 && now >= g.reveal + 5500) next(g, g.reveal + 5500);
    return;
  }
  const q = g.questions[g.round];
  for (const id of g.ids) {
    if (elapsedFor(g, id, now) >= 30000)
      g.answers[id] ??= {
        guess: null,
        ms: 30000,
        skippedMs: g.skipped?.[id] ?? 0,
        points: 0,
      };
  }
  if (g.ids.every((id) => g.answers[id])) {
    g.reveal = now;
    g.history.push({ ...q, answers: g.answers });
    try {
      if (g.round === 4) end(g);
      else saveDaily(g);
      metrics.revealed(g);
    } catch (error) {
      // Keep the locked answers. A later status check can finish the write once.
      g.history.pop();
      delete g.reveal;
      throw error;
    }
  }
}
function next(g, now) {
  g.round++;
  g.start = now;
  g.answers = {};
  g.skipped = {};
  delete g.reveal;
}
function api(
  p,
  { action, mode, guess, round, code, clue, gameId, roomCode, historyCount },
) {
  const now = Date.now(),
    id = p.id;
  let g = active.get(id);
  let dailyExpired = false;
  // Yesterday's active Daily must never replace today's progress.
  if (g?.mode === "daily" && p.daily?.date !== day()) {
    dailyExpired = true;
    active.delete(id);
    g = null;
  }
  if (g) advance(g, now);
  // A different tab may have started a new game, or a guest may have
  // joined while the host was cancelling. Return the current state only.
  if (
    (gameId !== undefined && gameId !== (g?.gameId ?? null)) ||
    (roomCode !== undefined && !g && roomCode !== (roomFor(id) ?? null))
  )
    action = "status";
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
      // Daily records saved before game IDs were introduced.
      if (!g.gameId) {
        g.gameId = randomUUID();
        saveDaily(g);
      }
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
      ...(dailyExpired ||
      (daily && daily.date !== day() && daily.game.gameId === gameId)
        ? { dailyExpired: true }
        : {}),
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
  if (other) g.lastSeen[id] = now;
  if (!g.done && round === g.round) {
    const ms = elapsedFor(g, id, now);
    // Bind the request to the visible clue so retries and late clicks are harmless.
    if (
      action === "skip" &&
      !g.reveal &&
      !g.answers[id] &&
      ms >= 0 &&
      (clue === 1 || clue === 2) &&
      Math.floor(ms / 10000) + 1 === clue
    ) {
      const before = g.skipped;
      g.skipped = { ...before, [id]: clue * 10000 - (now - g.start) };
      try {
        saveDaily(g);
      } catch (err) {
        g.skipped = before;
        throw err;
      }
    }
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
        ms,
        skippedMs: g.skipped?.[id] ?? 0,
        points: score(q.year, guess, ms),
      };
      advance(g, now);
    }
    if (action === "next" && g.reveal && !other) {
      // Publish the new timer only after the Daily write succeeds.
      const updated = { ...g };
      next(updated, now);
      saveDaily(updated);
      Object.assign(g, updated);
      delete g.reveal;
    }
  }
  const elapsed = elapsedFor(g, id, Date.now());
  return {
    gameId: g.gameId,
    mode: g.mode,
    round: g.round,
    elapsed,
    done: Boolean(g.done),
    ...(g.done && g.pair ? { pair: g.pair } : {}),
    ...(g.done && g.mode === "daily" ? dailyResult(id) : {}),

    forfeit: g.forfeit
      ? g.forfeit === id
        ? "You left"
        : "Opponent left"
      : null,
    locked: g.answers[id]?.guess,
    timedOut: g.answers[id]?.guess === null,
    rivalLocked: !!g.answers[other]?.guess,
    rivalTimedOut: g.answers[other]?.guess === null,
    rivalAway: !!other && now - (g.lastSeen[other] ?? g.start) > 5000,
    points: total(g, id),
    rival: other ? total(g, other) : null,
    clues: g.questions[g.round].clues.slice(
      0,
      elapsed < 0 ? 0 : 1 + Math.floor(elapsed / 10000),
    ),
    reveal: g.reveal ? now - g.reveal : null,
    // An unchanged prefix is immutable within one match. Fresh tabs, reveals
    // and reconnects without the matching revision always get full history.
    history:
      action === "status" &&
      gameId === g.gameId &&
      historyCount === g.history.length &&
      !g.done
        ? undefined
        : g.history.map((r) => ({
            id: r.id,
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
    if (
      g.mode === "daily" &&
      new Date(g.start).toISOString().slice(0, 10) !== day()
    ) {
      active.delete(id);
      continue;
    }
    try {
      advance(g, now);
    } catch {
      console.error(JSON.stringify({ event: "round_save_failed" }));
    }
    if (now - g.start > 3600000) active.delete(id);
  }
}, 500).unref();

function limited(res, delay) {
  res.writeHead(429, {
    "Retry-After": delay,
    "Content-Type": "application/json",
  });
  return res.end(JSON.stringify({ retryAfter: delay }));
}

export const server = createServer(async (req, res) => {
  try {
    const path = req.url.split("?")[0];
    protect(res);
    const started = performance.now();
    res.on("finish", () => {
      const ms = Math.round(performance.now() - started);
      if (ms >= 2000 || res.statusCode === 429)
        console.warn(
          JSON.stringify({
            event: "slow_or_limited",
            release,
            status: res.statusCode,
            ms,
          }),
        );
    });
    if (path === "/monitorz") {
      res.setHeader("X-Robots-Tag", "noindex");
      if (!monitor.healthy()) {
        res.writeHead(503);
        return res.end("unavailable");
      }
      return res.end("ok");
    }
    if (path === "/healthz") {
      try {
        ready();
        res.end("ok");
      } catch {
        res.writeHead(503);
        res.end("unavailable");
      }
      return;
    }
    if (
      path === "/api" &&
      req.method === "POST" &&
      process.env.MAINTENANCE !== "true"
    ) {
      if (
        req.headers["content-type"]?.split(";")[0].trim() !== "application/json"
      ) {
        res.writeHead(415);
        return res.end();
      }
      if (
        req.headers.origin &&
        !["https://" + req.headers.host, "http://" + req.headers.host].includes(
          req.headers.origin,
        )
      ) {
        res.writeHead(403);
        return res.end();
      }
      if (req.headers["sec-fetch-site"] === "cross-site") {
        res.writeHead(403);
        return res.end();
      }
      // Count requests before buffering or parsing, including malformed bodies.
      const networkDelay = requestDelay(req);
      if (networkDelay) return limited(res, networkDelay);
      req.setEncoding("utf8");
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (Buffer.byteLength(body) > 8192) {
          res.writeHead(413);
          return res.end();
        }
      }
      let data;
      try {
        data = JSON.parse(body);
      } catch {
        res.writeHead(400);
        return res.end();
      }
      if (
        !data ||
        ![
          "status",
          "share",
          "clientError",
          "play",
          "guess",
          "skip",
          "next",
          "leave",
          "rename",
          "login",
          "logout",
          "deleteProfile",
        ].includes(data.action) ||
        (data.action === "play" &&
          !["daily", "practice", "host", "join"].includes(data.mode)) ||
        (data.action === "play" &&
          data.mode === "join" &&
          (typeof data.code !== "string" || data.code.length !== 6)) ||
        (data.round != null &&
          (!Number.isInteger(data.round) || data.round < 0 || data.round > 4))
      ) {
        res.writeHead(400);
        return res.end();
      }
      if (data.action === "login" && typeof data.credential !== "string") {
        res.writeHead(400);
        return res.end();
      }
      const delay = checkTraffic(req, data);
      if (delay) return limited(res, delay);
      if (data.action === "clientError") {
        if (
          process.env.CLIENT_ERRORS === "true" &&
          ["error", "unhandledrejection"].includes(data.kind)
        )
          console.error(
            JSON.stringify({
              event: "browser_error",
              kind: data.kind,
              release,
            }),
          );
        res.writeHead(204);
        return res.end();
      }
      const {
        player,
        token,
        delay: allocationDelay,
      } = identify(
        req,
        res,
        // Only opening the lobby or starting a game may create a profile.
        // A late event after cookie expiry must not replace the old profile.
        (data.action === "status" || data.action === "play") &&
          !data.requireSession && data.expectedProfile === undefined,
      );
      if (allocationDelay) return limited(res, allocationDelay);
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store");
      if (
        !player ||
        (data.expectedProfile !== undefined &&
          data.expectedProfile !== player.profileRef)
      ) {
        // Do not start a game or apply a stale action to a new profile.
        return res.end(JSON.stringify({ sessionLost: true }));
      }
      if (data.action === "share") {
        const game = active.get(player.id);
        if (game?.done && game.gameId === data.gameId)
          metrics.shareClick(game, data.kind);
        res.writeHead(204);
        return res.end();
      }
      if (data.action === "deleteProfile") {
        if (
          !req.headers.origin ||
          new URL(req.headers.origin).host !== req.headers.host ||
          data.confirm !== true
        ) {
          res.writeHead(403);
          return res.end("{}");
        }
        if (!player.profileRef || data.profileRef !== player.profileRef) {
          return res.end(
            JSON.stringify({
              error:
                "This browser changed profiles. Reload and check your profile before deleting.",
            }),
          );
        }
        const game = active.get(player.id);
        if (game && !game.done)
          return res.end(
            JSON.stringify({ error: "Finish or leave your game first." }),
          );
        rooms.delete(roomFor(player.id));
        active.delete(player.id);
        deleteProfile(res, player, token);
        return res.end(JSON.stringify({ reload: true }));
      }
      if (data.action === "rename") {
        const name =
          typeof data.name === "string"
            ? data.name.trim().normalize("NFC")
            : "";
        if (
          !token ||
          !req.headers.origin ||
          !player.profileRef ||
          data.profileRef !== player.profileRef
        )
          return res.end(
            JSON.stringify({ error: "Sign in again to edit this name." }),
          );
        if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N}_ .-]{1,19}$/u.test(name))
          return res.end(
            JSON.stringify({
              error:
                "Use 2–20 letters, numbers, spaces, dots, dashes or underscores. Start with a letter or number.",
            }),
          );
        player.displayName = name;
        save(player);
      }
      if (data.action === "login" || data.action === "logout") {
        if (data.action === "logout") signOut(res, token);
        else {
          if (
            token ||
            !player.profileRef ||
            data.profileRef !== player.profileRef ||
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
              JSON.stringify({
                error: testingLogin
                  ? "Sign-in failed. Use an invited Google account for this private test."
                  : "Sign-in failed. Please try again.",
              }),
            );
          }
        }
        return res.end(JSON.stringify({ reload: true }));
      }
      const result = api(player, data);
      result.profileRef = player.profileRef;
      const offerLogin =
        !token && clientId && (!testingLogin || data.testLogin === true);
      if (result.mode === "daily" && result.done && offerLogin) {
        const guest = get(player.id);
        result.clientId = clientId;
        result.offerSave = guest.stats.daily?.played === 1;
      }
      if (metrics.enabled) result.analytics = true;
      if (process.env.CLIENT_ERRORS === "true") result.clientErrors = true;
      if (!result.mode && !result.waiting) {
        if (!player.profileRef) {
          // Re-read after the action so older accounts keep any newly saved stats.
          const current = get(player.id);
          current.profileRef = randomUUID();
          save(current);
          player.profileRef = current.profileRef;
        }
        const current = get(player.id);
        result.profileRef = current.profileRef;
        result.stats = current.stats;
        if (token) result.displayName = current.displayName || "";
        const now = Date.now();
        result.nextDaily = (Math.floor(now / 86400000) + 1) * 86400000;
        // Keep the absolute UTC date for the calendar. A duration prevents
        // a fast device clock repeatedly polling yesterday's lobby.
        result.nextDailyIn = result.nextDaily - now;
        result.playtest = playtest;
        result.signedIn = !!token;
        if (offerLogin) result.clientId = clientId;
      }
      return res.end(JSON.stringify(result));
    }
    return serve(req, res, path);
  } catch (err) {
    console.error(
      JSON.stringify({
        event: "request_failed",
        release,
        kind: err.code === "ERR_SQLITE_ERROR" ? "storage" : "server",
      }),
    );
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
}).listen(process.env.PORT || 3000);
