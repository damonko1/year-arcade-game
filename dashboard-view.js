import { readFileSync } from "node:fs";
const css = readFileSync(new URL("./dashboard.css", import.meta.url), "utf8");
const num = (n) =>
  Number.isFinite(n)
    ? n.toLocaleString("en-US", { maximumFractionDigits: 1 })
    : "—";
const pct = (n) => (Number.isFinite(n) ? num(n * 100) + "%" : "—");
const date = (day, year = false) =>
  new Date(day).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: year ? "numeric" : undefined,
  });
const paths = {
  users:
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 4q6 3 0 7 M18 15q4 1 4 6",
  back: "M9 4 3 10l6 6 M3 10h11a6 6 0 0 1 6 6v4",
  check: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M8 12l3 3 5-6",
  star: "M12 2l3 6.5 7 1-5 5 1 7-6-3.5-6 3.5 1-7-5-5 7-1Z",
  lock: "M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3",
  calendar: "M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  buzzer:
    "M2 20h20v-3H2z M4 17a8 8 0 0 1 16 0 M12 9V6 M10 6h4 M4 8 2 6 M20 8l2-2",
};
const icon = (k) =>
  `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
const card = (key, label, value, sub) =>
  `<section class="${key}"><div class="label"><i>${icon(key)}</i>${label}</div><strong>${value}</strong><small>${sub}</small></section>`;
const row = (label, value) =>
  `<div class="row"><span>${label}</span><b>${value}</b></div>`;
function bar(label, n, total) {
  return `<div class="bar">${row(label, num(n) + " <em>" + pct(n / total) + "</em>")}<div><div style="width:${total ? Math.min(100, (n / total) * 100) : 0}%"></div></div></div>`;
}
function chart(data) {
  const max = Math.max(...data.map((r) => r.active || 0));
  if (!max)
    return '<p class="empty">No player counts recorded for these dates.</p>';
  const step = Math.ceil(max / 4),
    x = (i) => (100 * i) / (data.length - 1),
    y = (n) => 100 - (25 * n) / step;
  const lines = ["active", "returning"]
    .map((key) => {
      let prev;
      return data
        .map((r, i) => {
          const n = r[key],
            prior = prev;
          prev = n;
          if (n == null) return "";
          const a = x(i - 1),
            b = x(i);
          return `${prior == null ? "" : `<svg class="segment" style="left:${a}%;width:${b - a}%" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="0,${y(prior)} 100,${y(n)} 100,100 0,100" fill="currentColor" opacity=".06"/><line x1="0" x2="100" y1="${y(prior)}" y2="${y(n)}" stroke="currentColor" stroke-width="2.6" vector-effect="non-scaling-stroke"/></svg>`}<span style="left:${b}%;top:${y(n)}%" title="${date(r.day)} · ${key} · ${num(n)}"></span>`;
        })
        .join("");
    })
    .map((s, i) => `<div class="series s${i}">${s}</div>`)
    .join("");
  const ticks = Array.from(
    { length: 5 },
    (_, i) =>
      `<div class="tick" style="bottom:${25 * i}%"><small>${num(step * i)}</small></div>`,
  ).join("");
  const labels = Array.from({ length: Math.min(5, data.length) }, (_, i) =>
    Math.round((i * (data.length - 1)) / 4),
  )
    .map(
      (i) =>
        `<small class="axis" style="left:${x(i)}%">${date(data[i].day)}</small>`,
    )
    .join("");
  return `<div class="plot">${ticks + lines + labels}</div>`;
}
export function render(r, health, today, enabled, shift) {
  const { view, start, end, length, trend, games: g, modes, questions } = r;
  const url = (v, d) => `?view=${v}&amp;end=${d}`;
  const count = (n, base = g.starts) => (base ? (n ?? 0) : null);
  const finished = count(g.finishes);
  const avg = length > 1 ? "Daily average" : "Started a game";
  const healthText = (value) =>
    value == null ? "Unavailable" : value ? "Healthy" : "Check required";
  const status = (title, value, detail) =>
    `<div>${row(title, `<span class="state ${value}">${healthText(value)}</span>`)}<small>${detail}</small></div>`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>RecallBuzzer · Owner dashboard</title><style>${css}</style>
  <header><div><b><i>${icon("buzzer")}</i>RecallBuzzer</b><span>${icon("lock")} Owner access</span></div></header>
  <main><div class="top"><h1>Overview</h1><nav>${["daily", "weekly", "monthly"].map((v) => `<a href="${url(v, end)}" ${v === view ? 'aria-current="page"' : ""}>${v}</a>`).join("")}</nav>
  <div class="dates"><a aria-label="Previous period" href="${url(view, shift(end, -length))}">${icon("left")}</a>${icon("calendar")} ${length > 1 ? date(start) + " – " : ""}${date(end, true)}<a aria-label="Next period" ${end < today ? `href="${url(view, shift(end, length) > today ? today : shift(end, length))}"` : "aria-disabled=true"}>${icon("right")}</a></div></div>
  <p class="note">UTC · Player data on ${r.samples} of ${length} day${length === 1 ? "" : "s"}${end === today ? " · Today is in progress" : ""} · — means unavailable${enabled ? "" : " · Analytics disabled"}</p>
  <div class="cards">
  ${card("users", "Active players", num(r.active), avg)}
  ${card("back", "Returning players", num(r.returning), length > 1 ? "Daily average" : "Played on a prior day")}
  ${card("check", "Games completed", num(finished), pct(finished / g.starts) + " completion rate")}
  ${card("star", "Average score", num(g.points / g.scores), "Per player in completed games")}
  </div>
  <div class="grid"><section><h2>Player activity</h2><div class="legend"><span>Active</span><span>Returning</span><small>${trend.length}-day trend</small></div>${chart(trend)}
  <details><summary>Daily counts</summary><table><tr><th>Day</th><th>Active</th><th>Returning</th></tr>${trend.map((d) => `<tr><td>${date(d.day)}</td><td>${num(d.active)}</td><td>${num(d.returning)}</td></tr>`).join("")}</table></details></section>
  <section><h2>Game progress</h2><small>Games reaching each round reveal</small>
  ${[1, 2, 3, 4, 5].map((i) => bar("Round " + i, count(g["round" + i]), g.starts)).join("")}
  ${row("Games started", num(g.starts))}${row("Drop-offs", num(g.starts - finished))}
  <small>Includes open games and forfeits.</small></section></div>
  <div class="three"><section><h2>Next-day retention</h2><strong>${pct(r.retention)}</strong><small>Share of the previous day’s active players who played again. Based on ${r.pairs} consecutive day ${r.pairs === 1 ? "pair" : "pairs"}.</small></section>
  <section><h2>Friend matches</h2>${row("Rooms created", num(count(modes.friend.rooms, g.starts || modes.friend.rooms)))}${row("Matches started", num(count(modes.friend.starts)))}${row("Completed", num(count(modes.friend.finishes)))}${row("Forfeits", num(count(modes.friend.forfeits)))}</section>
  <section><h2>Shares</h2>${row("Copy clicks", num(count(g.copy)))}${row("Scorecard opens", num(count(g.scorecard)))}<small>Button activity only. Delivery and recipient views are unknown.</small></section></div>
  <div class="grid"><section><h2>Question difficulty</h2><small>Lowest average points first · All modes</small><div class="scroll" tabindex="0"><table><thead><tr><th>Question</th><th>Seen</th><th>Avg pts</th><th>Exact</th></tr></thead><tbody>
  ${questions.map((q) => `<tr><td>${q.id}</td><td>${num(q.seen)}</td><td>${num(q.points / q.seen)}</td><td>${pct((q.exact ?? 0) / q.seen)}</td></tr>`).join("") || '<tr><td colspan="4">No recorded questions</td></tr>'}</tbody></table></div></section>
  <section><h2>Hint usage</h2>${row("Used Next clue", pct(count(g.hintUsed, g.hintSamples) / g.hintSamples))}<small>${g.hintSamples ? num(g.hintSamples) + " player rounds measured, including timeouts." : "Manual hint use was not recorded."}</small>
  ${[1, 2, 3].map((i) => bar("Answered on clue " + i, count(g["clue" + i], g.attempts), g.attempts)).join("")}${row("Timed out", num(count(g.timeouts, g.attempts)))}</section></div>
  <section><h2>System health</h2><div class="health">${status("SQLite", health.database, "Latest integrity and disk space check")}${status("R2 backup", health.backup, health.verifiedDay ? "Last verified restore · " + health.verifiedDay : "No verified restore reported")}</div></section>
  <footer>Games are grouped by start date. Guest profiles can count separately across devices. Averages use recorded days only. Weekly and monthly views cover the last 7 and 30 days through the selected date.</footer></main></html>`;
}
