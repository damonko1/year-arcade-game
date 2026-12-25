// Owner-only static snapshot. Nothing here is served by the web process.
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, writeFileSync } from "node:fs";
if (!process.env.DB || process.env.DB === ":memory:")
  throw Error("Set DB to a local database or restored copy");
const db = new DatabaseSync(process.env.DB, { readOnly: true });
const rows = db.prepare("SELECT * FROM counters ORDER BY day DESC, mode").all();
db.close();
const days = new Map(),
  sets = new Map();
for (const { day, mode, name, amount } of rows) {
  if (
    !/^\d{4}-\d\d-\d\d$/.test(day) ||
    !["all", "daily", "practice", "friend"].includes(mode) ||
    !Number.isSafeInteger(amount)
  )
    continue;
  const [key, id] = name.split("/");
  if (id && !/^[a-z0-9-]+$/.test(id)) continue;
  const map = id ? sets : days,
    group = id || day + " " + mode;
  const values = map.get(group) ?? Object.create(null);
  values[key] = (values[key] || 0) + amount;
  map.set(group, values);
}
const ratio = (a, b, scale = 1) =>
  b ? (((a || 0) * scale) / b).toFixed(1) : "—";
const pct = (a, b) => (b ? ratio(a, b, 100) + "%" : "—");
const table = (title, head, body) =>
  `<h2>${title}</h2><section><table><thead><tr>${head.map((h) => "<th>" + h + "</th>").join("")}</tr></thead><tbody>${body.map((row) => "<tr>" + row.map((x) => "<td>" + (x ?? 0) + "</td>").join("") + "</tr>").join("")}</tbody></table></section>`;
const players = [],
  games = [],
  rounds = [],
  questions = [];
for (const [group, v] of days) {
  const [day, mode] = group.split(" ");
  if (mode === "all") {
    const yesterday = new Date(Date.parse(day) - 86400000)
      .toISOString()
      .slice(0, 10);
    players.push([
      day,
      v.players,
      v.returning,
      v.consecutive,
      pct(v.consecutive, days.get(yesterday + " all")?.players),
    ]);
    continue;
  }
  games.push([
    group,
    v.rooms,
    v.starts,
    v.finishes,
    pct(v.finishes, v.starts),
    v.forfeits,
    ratio(v.points, v.scores),
    v.copy,
    v.scorecard,
  ]);
  const counts = [v.starts, v.round1, v.round2, v.round3, v.round4, v.round5];
  rounds.push([
    group,
    ratio(v.answerMs, v.attempts - (v.timeouts || 0), 0.001),
    v.clue1,
    v.clue2,
    v.clue3,
    pct(v.timeouts, v.attempts),
    ...counts.slice(1).map((c, i) => (counts[i] || 0) - (c || 0)),
  ]);
}
for (const [id, v] of sets)
  questions.push([id, v.seen, ratio(v.points, v.seen), pct(v.exact, v.seen)]);
questions.sort((a, b) => Number(a[2]) - Number(b[2]));
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>RecallBuzzer · Owner report</title><style>
body{margin:4vw;background:#100d2a;color:#eeeaff;font:16px/1.55 system-ui}h1{color:#ffd270}h2{color:#75efde;margin-top:2em}
section{border:1px solid #554479;border-radius:12px;overflow:auto;max-height:60vh}
table{border-collapse:collapse;white-space:nowrap;width:100%;font-variant-numeric:tabular-nums}
th,td{padding:12px;text-align:right;border-bottom:1px solid #433865}
th{position:sticky;top:0;background:#29204a}tr:nth-child(even){background:#1e1938}th:first-child,td:first-child{text-align:left}
</style><h1>RecallBuzzer · Owner report</h1>
<p>Private snapshot · UTC · ${new Date().toISOString().slice(0, 10)}</p>
${!rows.length ? "<p>No counters recorded. Collection is disabled by default.</p>" : ""}
${table("Players", ["Day", "Active", "Returning", "Back from yesterday", "Previous day retention"], players)}
<p>Active means starting a game that day. Retention compares returning profiles with all profiles active the day before. A new device can look like another guest.</p>
${table("Games", ["Date and mode", "Rooms", "Starts", "Finishes", "Completion", "Forfeits", "Avg score", "Copies", "Card opens"], games)}
<p>Grouped by start date. Each duel counts once. Scores are per player in finished games. Share counts measure button use only.</p>
${table("Round drop-off", ["Date and mode", "Avg seconds", "Clue 1", "Clue 2", "Clue 3", "Timeouts", "R1", "R2", "R3", "R4", "R5"], rounds)}
<p>Each round column counts games that reached the previous reveal but did not complete this round, including games still open. Time excludes timeouts and time advanced by Next clue.</p>
${table("Question difficulty", ["Set", "Players shown", "Avg points", "Exact"], questions)}</html>`;
mkdirSync("output/private", { recursive: true, mode: 0o700 });
writeFileSync("output/private/dashboard.html", html, { mode: 0o600 });
console.log("output/private/dashboard.html");
