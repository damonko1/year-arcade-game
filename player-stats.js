import { createHash } from "node:crypto";

// Per-profile totals. Keep only a compact date/score/exact count for older Dailies.
// Guesses and the question set stay in the existing current Daily record.
export function recordGame(player, game, date) {
  const stats = player.stats;
  const mode = (stats[game.mode] ??= {
    played: 0,
    points: 0,
    best: 0,
    exact: 0,
    attempts: 0,
    distance: 0,
    answerMs: 0,
    first: 0,
    firstExact: 0,
  });
  const id = player.id;
  const rows = game.history.map((r) => ({ ...r.answers[id], year: r.year }));
  const points = rows.reduce((sum, r) => sum + r.points, 0);
  const exact = rows.filter((r) => r.guess === r.year).length;
  mode.played++;
  mode.points += points;
  mode.best = Math.max(mode.best, points);
  mode.exact += exact;
  for (const row of rows) {
    if (row.guess == null) continue;
    mode.attempts++;
    mode.distance += Math.abs(row.guess - row.year);
    mode.answerMs += row.ms - (row.skippedMs ?? 0);
    if (row.ms < 10000) {
      mode.first++;
      if (row.guess === row.year) mode.firstExact++;
    }
  }
  if (game.mode === "daily") {
    stats.longest = Math.max(stats.longest, player.streak);
    (mode.history ??= []).push([date, points, exact]);
  }
  if (game.mode === "friend") {
    const other = game.ids.find((x) => x !== id);
    const rival = game.history.reduce(
      (sum, r) => sum + r.answers[other].points,
      0,
    );
    const outcome = game.forfeit
      ? game.forfeit === id
        ? "losses"
        : "wins"
      : points === rival
        ? "ties"
        : points > rival
          ? "wins"
          : "losses";
    mode[outcome] = (mode[outcome] ?? 0) + 1;
    // Pair-specific pseudonym. Never expose the other player's identifier or name.
    const pair = game.pair;
    if (pair) {
      const opponents = (mode.opponents ??= {});
      const record = (opponents[pair] ??= { wins: 0, losses: 0, ties: 0 });
      record[outcome]++;
      record.last = date;
    }
  }
}

export function pairCode(players) {
  return createHash("sha256")
    .update(
      players
        .map((p) => p.duelRef)
        .sort()
        .join(":"),
    )
    .digest("hex")
    .slice(0, 10)
    .toUpperCase();
}

export function withStats(player) {
  if (!player || player.stats) return player;
  player.stats = { longest: player.streak || 0 };
  // Only a completed Daily is recoverable from a legacy profile. Leave its
  // all-time fields alone. Old Practice/Friend scores cannot be separated.
  const daily = player.daily;
  if (
    daily?.game?.done &&
    daily.game.history?.length === 5 &&
    daily.game.history.every((r) => r.answers?.[player.id])
  ) {
    recordGame(player, daily.game, daily.date);
  }
  return player;
}
