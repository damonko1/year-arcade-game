// Scoring uses the effective clock. Display the time the player spent answering.
function answerTime(row) {
  return (row.ms - (row.skippedMs ?? 0)) / 1000;
}
// The active clue follows the scoring clock, even when the player advances early.
function answerClue(row) {
  return row.guess == null ? null : Math.floor(row.ms / 10000) + 1;
}
function stats(rows) {
  const attempts = rows.filter((r) => r.guess != null);
  return {
    exact: rows.filter((r) => r.year === r.guess).length,
    close: rows.filter(
      (r) => r.guess != null && Math.abs(r.year - r.guess) <= 3,
    ).length,
    average: attempts.length
      ? (
          attempts.reduce((sum, r) => sum + answerTime(r), 0) / attempts.length
        ).toFixed(1) + "s"
      : "—",
  };
}
function dailyLabel(s) {
  return s.dailyNumber ? "#" + String(s.dailyNumber).padStart(3, "0") : "Daily";
}
function resultTile({ guess, year }) {
  if (guess == null) return { emoji: "⬜", color: "#fff9ec" };
  if (guess === year) return { emoji: "🟩", color: "#59df88" };
  if (Math.abs(year - guess) <= 3) return { emoji: "🟨", color: "#ffce67" };
  return { emoji: "🟦", color: "#539aff" };
}
// Guests can still play on the original Render host. Keep test rooms local.
function shareOrigin() {
  return location.hostname === "recallbuzzer.onrender.com"
    ? new URL(document.querySelector('link[rel="canonical"]').href).origin
    : location.origin;
}
function shareScore(s) {
  const daily = s.mode === "daily";
  const { exact } = stats(s.history);
  const tiles = s.history.map((r) => resultTile(r).emoji);
  return [
    "RecallBuzzer " + (daily ? dailyLabel(s) : "• " + names[s.mode]),
    tiles.join(" "),
    s.mode === "friend"
      ? resultTitle(s) + " · " + fmt(s.points) + " vs " + fmt(s.rival)
      : fmt(s.points) + " / 5,000",
    "🎯 " + exact + (exact === 1 ? " exact guess" : " exact guesses"),
    ...(daily ? ["🔥 " + s.streak + "-day streak"] : []),
    "",
    "Can you beat me?",
    shareOrigin(),
  ].join("\n");
}
function review(row, highlight = null) {
  return `<div class="review">${row.clues
    .map(
      (c, i) =>
        `<div class="${i + 1 === highlight ? "answered" : i * 10000 > row.ms ? "unseen" : ""}"><span>0${i + 1}</span>${escapeText(c)}</div>`,
    )
    .join("")}</div>`;
}
function resultTitle(s) {
  if (s.forfeit)
    return s.forfeit === "You left" ? "You left" : "Friend left · You win";
  if (s.mode === "daily" && s.dailyNumber)
    return "Daily " + dailyLabel(s) + " complete";
  if (s.mode !== "friend") return names[s.mode] + " complete";
  if (s.points === s.rival) return "Draw";
  return s.points > s.rival ? "You win!" : "Friend wins";
}
function resultRow(r, i, range) {
  const delta = r.guess == null ? null : r.guess - r.year;
  const diff =
    delta == null
      ? "—"
      : delta === 0
        ? "Exact"
        : (delta > 0 ? "+" : "−") + Math.abs(delta) + "y";
  const time = answerTime(r).toFixed(1) + "s";
  const clue = answerClue(r);
  const offset =
    delta == null ? "" : `<i style="left:${50 + (delta * 45) / range}%"></i>`;
  return `<details name="rounds" class="${delta === 0 ? "hit" : ""}">
    <summary class="result-row" style="--index:${i}">
      <span><span class="sr-only">Round ${i + 1}, year </span>${r.year}</span>
      <span class="points-only"><span class="sr-only">Guess </span>${r.guess ?? "—"}</span>
      <span class="points-only timing"><span>${time}</span>${clue ? `<b>Clue ${clue}</b>` : ""}</span>
      <span class="points-only meter"><i style="width:${r.points / 10}%"></i></span>
      <span class="accuracy-only offset">${offset}</span>
      <span class="accuracy-only diff">${diff}</span>
      <strong>+${fmt(r.points)}<span class="sr-only"> points</span></strong>
      ${ico("chevron-right")}
    </summary>
    <div class="round-info">${r.guess == null ? "No guess" : "Your guess " + r.guess} · ${time} total${clue ? ` · <b>Clue ${clue}</b>` : ""}
    ${r.opponent ? `<br>Friend · ${r.opponent.guess ?? "No guess"} · +${r.opponent.points} pts` : ""}</div>
    ${review(r, clue)}
    ${r.id ? `<a class="report-link" href="/feedback#${state.mode}/${r.id}/${i + 1}" target="_blank" rel="noopener">Report a clue</a>` : ""}
  </details>`;
}
function breakdown(rows) {
  const { exact, close, average } = stats(rows);
  const range = Math.max(
    5,
    ...rows.map((r) => (r.guess == null ? 0 : Math.abs(r.guess - r.year))),
  );
  return `<div class="summary"><span><b>${exact}</b> exact</span><span><b>${close}/${rows.length}</b> within 3 yrs</span><span><b>${average}</b> avg</span></div>
    <div class="switch" role="group" aria-label="Results view">
      <button aria-pressed="true" data-view="points">Points</button>
      <button aria-pressed="false" data-view="accuracy">Accuracy</button>
    </div>
    <div class="breakdown" data-view="points">
      <div class="result-row labels"><span>Year</span>
      <span class="points-only">Guess</span><span class="points-only timing">Total time</span><span class="points-only"></span>
      <span class="accuracy-only axis">Early <span>Exact</span> Late</span><span class="accuracy-only">Diff</span>
      <span>Pts</span></div>
      ${rows.map((r, i) => resultRow(r, i, range)).join("")}
    </div>`;
}
function results(s) {
  screen = "results";
  const duel = s.mode === "friend",
    rows = s.history;
  const primary = duel
    ? "New duel"
    : s.mode === "daily"
      ? "Practice"
      : "Play again";
  show(
    "results",
    `<section class="final">
    <span class="kicker">${resultTitle(s)}</span>
    <div class="big">${fmt(s.points)}<small>${duel ? " vs " + fmt(s.rival) : " / 5,000"}</small></div>
    ${duel && s.pair ? `<small class="pair-id">Pair ${escapeText(s.pair)}</small>` : ""}
    ${rows.length ? breakdown(rows) : ""}
    ${button(duel ? "friend" : "practice", ico("rotate-ccw") + primary, "gold")}
    <div class="actions">
      ${button("leave", ico("house") + "Home", "purple")}
      ${rows.length ? button("copy", ico("copy") + "Copy score", "blue") + button("scorecard", ico("share") + "Share card", "blue") : ""}
    </div>
  </section>`,
  );
  if (s.mode === "daily") offerProgress(s);
  for (const tab of main.querySelectorAll(".switch button")) {
    tab.onclick = () => {
      for (const b of tab.parentNode.children)
        b.setAttribute("aria-pressed", b === tab);
      $(".breakdown").dataset.view = tab.dataset.view;
    };
  }
}
