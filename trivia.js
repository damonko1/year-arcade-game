import { readdirSync, readFileSync } from "node:fs";

// File name and array order determine the Daily seed's mapping to questions.
// Project before any game is created or saved. Sources stay in the bank.
const directory = new URL("./bank/", import.meta.url);
export const bank = readdirSync(directory)
  .filter((name) => /^\d{3}\.json$/.test(name))
  .sort()
  .flatMap((name) => JSON.parse(readFileSync(new URL(name, directory))))
  .map(({ year, clues }) => ({ year, clues: clues.map(({ text }) => text) }));
