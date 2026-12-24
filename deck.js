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

// Build the same calendar on every server, independently of local time and
// game activity. Repeating the calendar preserves every rolling 200-day window.
function dailyCalendar(pool) {
  const days = pool.length / 5;
  if (!Number.isInteger(days) || !days)
    throw new Error("Daily needs a nonempty bank in multiples of five");

  // Fixed seed and Fisher-Yates keep the schedule stable across restarts.
  let seed = 16807;
  function shuffle(items) {
    for (let i = items.length - 1; i > 0; i--) {
      seed = (seed * 16807) % 2147483647;
      const j = Math.floor((seed / 2147483647) * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  const groups = new Map();
  for (const question of shuffle([...pool])) {
    if (!groups.has(question.year)) groups.set(question.year, []);
    groups.get(question.year).push(question);
  }
  // Deal each year as a single block, one question per day, wrapping around.
  // No block can visit the same day twice. Shuffle the days to spread years out.
  const calendar = Array.from({ length: days }, () => []);
  let next = 0;
  for (const group of groups.values()) {
    if (group.length > days) throw new Error("Too many Daily sets for one year");
    for (const question of group) calendar[next++ % days].push(question);
  }
  return shuffle(calendar.map(shuffle));
}

const calendar = dailyCalendar(bank);

export function deck(mode, now = Date.now()) {
  if (mode === "practice") return draw(practiceBank);
  if (mode === "friend") return draw(friendBank);
  if (mode !== "daily") throw new Error("Unknown game mode");
  const day = Math.floor(now / 86400000);
  const index = ((day % calendar.length) + calendar.length) % calendar.length;
  return [...calendar[index]];
}
