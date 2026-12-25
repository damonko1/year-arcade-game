import published from "./daily-calendar.json" with { type: "json" };
import { bank, practiceBank, friendBank } from "./trivia.js";

// Years can have several independent sets, but never repeat a year in a game.
export function draw(pool, random = Math.random) {
  const chosen = [];
  for (let i = 0; i < 5; i++) {
    if (!pool.length) throw new Error("A game needs five distinct years");
    const question = pool[Math.floor(random() * pool.length)];
    chosen.push(question);
    pool = pool.filter((entry) => entry.year !== question.year);
  }
  return chosen;
}

// The published sequence is independent of file order and additions to the bank.
const byId = new Map(bank.map(q => [q.id, q]));
const calendar = published.map(ids => {
  const sets = ids.map(id => byId.get(id));
  if (sets.length !== 5 || sets.includes(undefined) ||
      new Set(sets.map(q => q.year)).size !== 5)
    throw new Error("Invalid published Daily. Check IDs and years.");
  return sets;
});

export function deck(mode, now = Date.now(), recent = []) {
  if (mode === "practice" || mode === "friend") {
    const pool = mode === "practice" ? practiceBank : friendBank;
    const excluded = new Set(recent);
    const fresh = pool.filter(q => !excluded.has(q.id));
    return draw(new Set(fresh.map(q => q.year)).size >= 5 ? fresh : pool);
  }
  if (mode !== "daily") throw new Error("Unknown game mode");
  const day = Math.floor(now / 86400000);
  const index = ((day % calendar.length) + calendar.length) % calendar.length;
  return [...calendar[index]];
}
