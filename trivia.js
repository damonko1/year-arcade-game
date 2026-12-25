import { readdirSync, readFileSync } from "node:fs";

// Load only server-side, with a stable order for each separate game mode.
// Strip editorial fields before the first game is created or saved.
function load(directory) {
  const path = new URL(directory, import.meta.url);
  return readdirSync(path)
    .filter(name => /^\d{3}\.json$/.test(name))
    .sort()
    .flatMap(name => JSON.parse(readFileSync(new URL(name, path))))
    .map(({ id, year, clues }) => ({ id, year, clues: clues.map(({ text }) => text) }));
}

export const bank = load("./bank/");
export const practiceBank = load("./bank-practice/");
export const friendBank = load("./bank-friend/");
