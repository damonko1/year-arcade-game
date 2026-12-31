// Only aggregated counters are stored here. No free-form payloads, guesses or credentials.
import { db, firstAnalyticsDay, transaction } from "./storage.js";

export const enabled = process.env.ANALYTICS === "true";
const date = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
const increment =
  db.prepare(`INSERT INTO counters(day,mode,name,amount) VALUES(?,?,?,?)
  ON CONFLICT(day,mode,name) DO UPDATE SET amount=amount+excluded.amount`);

function record(day, mode, measure) {
  // A delayed share or reveal must not recreate expired counters.
  if (!enabled || !day || day < firstAnalyticsDay()) return;
  const write = () =>
    measure((key, value = 1) => increment.run(day, mode, key, value));
  try {
    if (db.isTransaction) write();
    else transaction(write);
  } catch {
    console.error(JSON.stringify({ event: "metrics_write_failed" }));
  }
}
export function roomCreated() {
  record(date(), "friend", (add) => add("rooms"));
}
export function started(game, players) {
  if (!enabled) return;
  const today = date(),
    yesterday = date(Date.now() - 86400000);
  game.metricDay = today;
  record(today, game.mode, (add) => add("starts"));
  record(today, "all", (add) => {
    for (const p of players) {
      if (p.lastActivity === today) continue;
      add("players");
      if (p.lastActivity >= firstAnalyticsDay()) add("returning");
      if (p.lastActivity === yesterday) add("consecutive");
      p.lastActivity = today;
    }
  });
}
export function revealed(game) {
  record(game.metricDay, game.mode, (add) => {
    const row = game.history.at(-1);
    add("round" + (game.round + 1));
    for (const answer of Object.values(row.answers)) {
      add("attempts");
      add("hintSamples");
      if (answer.skippedMs > 0) add("hintUsed");
      if (answer.guess === null) add("timeouts");
      else {
        add("clue" + (Math.floor(answer.ms / 10000) + 1));
        add("answerMs", answer.ms - answer.skippedMs);
      }
      add("seen/" + row.id);
      add("points/" + row.id, answer.points);
      if (answer.guess === row.year) add("exact/" + row.id);
    }
  });
}
export function finished(game, scores) {
  record(game.metricDay, game.mode, (add) => {
    if (game.forfeit) return add("forfeits");
    add("finishes");
    add("scores", scores.length);
    add(
      "points",
      scores.reduce((a, b) => a + b, 0),
    );
  });
}
export function shareClick(game, kind) {
  if (kind === "copy" || kind === "scorecard")
    record(game.metricDay, game.mode, (add) => add(kind));
}
