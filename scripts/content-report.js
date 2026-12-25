import { readFileSync, readdirSync } from "node:fs";
import { deck } from "../deck.js";

const all = new Map();
for (const folder of ["bank", "bank-practice", "bank-friend"]) {
  const rows = readdirSync(folder).filter(f => f.endsWith(".json")).flatMap(f =>
    JSON.parse(readFileSync(folder + "/" + f)));
  rows.forEach(row => all.set(row.id, row));
  const years = rows.map(r => r.year);
  const topics = {};
  for (const {clues} of rows) for (const c of clues)
    topics[c.topic] = (topics[c.topic] || 0) + 1;
  console.log(folder, {sets: rows.length, years: new Set(years).size,
    range: [Math.min(...years), Math.max(...years)],
    since1980: years.filter(y => y >= 1980).length, topics});
}
console.log("Upcoming Daily review · UTC / set IDs / distinct topics / years before 1980");
for (let i = 0; i < 28; i++) {
  const date = new Date(Date.now() + i * 86400000);
  const rows = deck("daily", date.getTime());
  const topics = new Set(rows.flatMap(q => all.get(q.id).clues.map(c => c.topic)));
  console.log(date.toISOString().slice(0,10), rows.map(q => q.id).join(" "), topics.size,
    rows.filter(q => q.year < 1980).length);
}
