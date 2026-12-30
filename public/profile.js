// Daily IDs are UTC dates. Only the reset clock uses the player's time zone.
function localReset(next = state.nextDaily) {
  const when =
    next > Date.now()
      ? next
      : (Math.floor(Date.now() / 86400000) + 1) * 86400000;
  return new Date(when).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
}
const playerModes = { daily: "Daily", practice: "Practice", friend: "Friends" };
const percent = (n, denominator) =>
  denominator ? Math.round((n * 100) / denominator) + "%" : "—";
function dailyStats(mode) {
  const history = mode.history || [];
  const completed = new Map(history.map(([date, score]) => [date, score]));
  const end =
    state.nextDaily || (Math.floor(Date.now() / 86400000) + 1) * 86400000;
  const cells = Array.from({ length: 28 }, (_, i) => {
    const d = new Date(end - (28 - i) * 86400000).toISOString().slice(0, 10);
    const title =
      d +
      (completed.has(d)
        ? " · " + fmt(completed.get(d)) + " points"
        : " · No result");
    return `<span class="${completed.has(d) ? "played" : ""}" title="${title}" aria-label="${title}" role="img">${Number(d.slice(-2))}</span>`;
  });
  const bands = [0, 0, 0, 0, 0];
  for (const [, score] of history)
    bands[Math.min(4, Math.floor(score / 1000))]++;
  return `<div class="record-line"><span>Current streak <b>${state.streak}</b></span><span>Longest <b>${state.stats.longest}</b></span></div>
  <small>Next Daily at ${escapeText(localReset())} · Your time</small>
  <details><summary>Last 28 days &amp; scores</summary>
    <div class="days" role="group" aria-label="Daily calendar in UTC">${cells.join("")}</div>
    <small>Daily dates follow UTC. Mint marks a completed game.</small>
    ${
      history.length
        ? `<div class="bands">${bands.map((n, i) => `<div><span>${fmt(i * 1000)}–${fmt(i === 4 ? 5000 : (i + 1) * 1000 - 1)}</span><progress max="${history.length}" value="${n}" aria-label="Games in score band ${i + 1}"></progress><b>${n}</b></div>`).join("")}</div>
    <div class="past-games" tabindex="0" role="region" aria-label="Past Daily scores"><table><thead><tr><th>Day (UTC)</th><th>Exact</th><th>Score</th></tr></thead><tbody>${[
      ...history,
    ]
      .reverse()
      .map(
        ([date, score, exact]) =>
          `<tr><td>${date}</td><td>${exact}/5</td><td>${fmt(score)}</td></tr>`,
      )
      .join("")}</tbody></table></div>`
        : "<p>Finish a Daily to start your history.</p>"
    }
  </details>`;
}
function friendStats(mode) {
  const { wins = 0, losses = 0, ties = 0, opponents = {} } = mode;
  const matches = Object.entries(opponents).sort(([, a], [, b]) =>
    b.last.localeCompare(a.last),
  );
  return `<div class="record-line"><span><b>${wins}</b> W · <b>${losses}</b> L · <b>${ties}</b> T</span><span>Win rate <b>${percent(wins, mode.played)}</b></span></div>
    <details><summary>Head-to-head records</summary>
    <p>Each pairing has a code shown after your duel. Forfeits count toward the record.</p>
    ${matches.length ? `<div class="past-games" tabindex="0" role="region" aria-label="Records by pairing"><table><thead><tr><th>Pair</th><th>W</th><th>L</th><th>T</th></tr></thead><tbody>${matches.map(([pair, m]) => `<tr><td>${escapeText(pair)}</td><td>${m.wins}</td><td>${m.losses}</td><td>${m.ties}</td></tr>`).join("")}</tbody></table></div>` : "<p>Play a friend to start a record.</p>"}</details>`;
}
function showMode(key) {
  const m = state.stats?.[key] || {};
  const fields = [
    ["Games played", fmt(m.played || 0)],
    ["Best score", m.played ? fmt(m.best) : "—"],
    ["Average score", m.played ? fmt(Math.round(m.points / m.played)) : "—"],
    ["Exact years", fmt(m.exact || 0)],
    ["Avg. years off", m.attempts ? (m.distance / m.attempts).toFixed(1) : "—"],
    [
      "Avg. answer time",
      m.attempts ? (m.answerMs / m.attempts / 1000).toFixed(1) + "s" : "—",
    ],
  ];
  for (const tab of main.querySelectorAll("[data-mode]"))
    tab.setAttribute("aria-pressed", String(tab.dataset.mode === key));
  $("#modeStats").innerHTML = `
    <div class="metrics">${fields.map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join("")}</div>
    <div class="record-line"><span>Clue 1 accuracy</span><span>${m.first ? m.firstExact + " / " + m.first + " · " : ""}<b>${percent(m.firstExact, m.first)}</b></span></div>
    ${key === "daily" ? dailyStats(m) : key === "friend" ? friendStats(m) : ""}
  `;
}
function profile() {
  screen = "profile";
  const { signedIn, clientId, displayName, stats = {} } = state;
  const older =
    state.played -
    Object.keys(playerModes).reduce(
      (n, key) => n + (stats[key]?.played || 0),
      0,
    );
  show(
    "profile",
    `<section class="panel player">
    <span class="kicker">${signedIn ? "Synced" : "Guest"} profile</span>
    <h2>${displayName ? escapeText(displayName) : "Your stats"}</h2>
    ${
      signedIn
        ? `<details class="rename" ${displayName ? "" : "open"}><summary>${displayName ? "Edit" : "Choose"} private username</summary>
    <form id="nameForm"><label class="sr-only" for="nickname">Private username</label><input id="nickname" type="text" required minlength="2" maxlength="20" autocomplete="nickname" placeholder="Username" value="${escapeText(displayName || "")}"><button class="blue">Save</button></form><small>Only you see this name.</small></details>`
        : ""
    }
    <div class="switch modeswitch" role="group" aria-label="Stats by mode">${Object.entries(
      playerModes,
    )
      .map(([key, label]) => `<button data-mode="${key}">${label}</button>`)
      .join("")}</div>
    <div id="modeStats" aria-live="polite"></div>
    <details><summary>All-time totals</summary>
      <p>${fmt(state.played)} games · ${fmt(state.best)} best · ${fmt(state.exact)} exact</p>
      ${older > 0 ? `<p>${fmt(older)} older ${older === 1 ? "game is" : "games are"} included only here because the mode wasn’t saved.</p>` : ""}
      <p>Average distance and time count submitted guesses. Answer time excludes time advanced with Next clue. Clue 1 accuracy counts exact years among guesses on that clue.</p>
    </details>
    <p class="account-note">${signedIn ? "Progress synced to your account." : state.playtest ? "Temporary playtest profile." : "Your guest progress stays with this browser."}</p>
    ${signedIn ? button("logout", "Sign out", "blue") : clientId ? button("connect", "Sign in with Google", "blue") : ""}
    ${button("home", "Back to lobby", "purple")}
    ${button("privacy", "Privacy & saved data", "help")}
    </section>`,
  );
  for (const tab of main.querySelectorAll("[data-mode]"))
    tab.onclick = () => showMode(tab.dataset.mode);
  showMode("daily");
  if ($("#nameForm"))
    $("#nameForm").onsubmit = (event) => {
      event.preventDefault();
      request("rename", {
        name: $("#nickname").value,
        profileRef: state.profileRef,
      });
    };
}

let googleReady = false,
  offeredGame,
  afterLogin = false;
function connectGoogle() {
  const clientId = state.clientId;
  if (!clientId) return;
  message(
    "Save your progress",
    'Your first sign-in copies this guest profile. If you’ve signed in before, your existing account loads instead. Your guest stats stay separate.<br><a href="/data" target="_blank" rel="noopener">Privacy &amp; saved data</a>',
    '<div id="google" role="status">Loading Google…</div>' +
      button("close", "Continue as guest", "purple"),
  );
  const target = $("#google");
  const failed = () => {
    target.textContent =
      "Google sign-in unavailable. Try again from Your stats.";
  };
  function init() {
    if (!modal.open || !target.isConnected) return;
    if (!window.google?.accounts?.id) return failed();
    if (!googleReady) {
      window.google.accounts.id.initialize({
        client_id: clientId,
        auto_select: false,
        callback: ({ credential }) => {
          if (!modal.open || !$("#google") || state.signedIn) return;
          request("login", { credential, profileRef: state.profileRef });
        },
      });
      googleReady = true;
    }
    target.replaceChildren();
    window.google.accounts.id.renderButton(target, {
      theme: "outline",
      size: "large",
      width: Math.min(260, target.clientWidth),
    });
  }
  if (window.google?.accounts?.id) return init();
  const script = document.createElement("script");
  script.src = "https://accounts.google.com/gsi/client";
  script.onload = init;
  script.onerror = failed;
  document.head.append(script);
}
function offerProgress(s) {
  if (!s.offerSave || !s.clientId || offeredGame === s.gameId) return;
  offeredGame = s.gameId;
  try {
    if (localStorage.rbOffered === s.gameId) return;
    localStorage.rbOffered = s.gameId;
  } catch {}
  message(
    "Save your streak?",
    "Keep your results across devices with a free Google sign-in. You can also sign in later from Your stats.",
    button("connect", "Save my progress", "gold") +
      button("close", "Continue as guest", "purple"),
  );
}
