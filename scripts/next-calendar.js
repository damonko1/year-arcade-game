// Print a candidate only. Never overwrite a published calendar automatically.
import { bank } from "../trivia.js";

function dailyCalendar(pool) {
  const days = pool.length / 5;
  if (!Number.isInteger(days) || !days)
    throw new Error("Daily needs a nonempty bank in multiples of five");

  // Fixed seed and Fisher-Yates keep the schedule stable across restarts.
  let seed = 48271;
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

const rows = dailyCalendar(bank).map(day => JSON.stringify(day.map(q => q.id)));
console.log("[\n  " + rows.join(",\n  ") + "\n]");
