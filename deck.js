import { bank } from "./trivia.js";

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

export function deck(daily, now = Date.now()) {
  let seed = Math.floor(now / 86400000);
  // Mix adjacent UTC days before drawing the first question.
  for (let i = 0; i < 4; i++) seed = (seed * 16807) % 2147483647;
  const today = draw(
    bank,
    () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  );
  if (daily) return today;
  return draw(bank.filter((entry) => !today.includes(entry)));
}
