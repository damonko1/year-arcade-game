const $ = (q) => document.querySelector(q);
const ico = (name) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
const button = (id, text, cls = "", label = "") =>
  `<button data-act="${id}" class="${cls}" ${label ? 'aria-label="' + label + '"' : ""}>${text}</button>`;
const choices = [
  ["daily", "calendar-days", "Daily Challenge", "5 rounds · New every day"],
  ["practice", "target", "Practice", "Unlimited games"],
  ["friend", "users-round", "Play a Friend", "Private 1v1 match"],
];
const deck = [
  [
    1912,
    "The Girl Scouts are founded in Savannah, Georgia.",
    "The first Oreo cookies go on sale.",
    "The Titanic sinks on its maiden voyage.",
  ],
  [
    1997,
    "IBM’s Deep Blue defeats chess champion Garry Kasparov.",
    "The first Harry Potter book is published in the UK.",
    "James Cameron’s Titanic opens in US theaters.",
  ],
  [
    1969,
    "The New York Mets win their first World Series.",
    "Woodstock draws a crowd to a farm in New York.",
    "Apollo 11 lands on the Moon.",
  ],
  [
    2007,
    "Netflix introduces streaming in the US.",
    "The final Harry Potter novel goes on sale.",
    "Steve Jobs unveils the first iPhone.",
  ],
  [
    1889,
    "Nintendo starts out making playing cards in Kyoto.",
    "Vincent van Gogh paints The Starry Night.",
    "The Eiffel Tower opens to the public.",
  ],
];
const maxYear = 2026;
function score(year, guess, elapsed) {
  if (guess == null || elapsed >= 30) return 0;
  const cap = 1000 - 5 * elapsed - 100 * Math.floor(elapsed / 10);
  const width = 4 + (maxYear - year) / 12;
  const accuracy =
    year === guess ? 1 : 0.9 * Math.exp(-0.5 * ((year - guess) / width) ** 2);
  return Math.max(10, Math.round(cap * accuracy));
}
const sample = [
  [1900, 3.2],
  [1997, 13.5],
  [1970, 8.2],
  [2007, 4.6],
  [1889, 21.1],
];
const row = (year, guess, seconds) => ({
  year,
  guess,
  seconds,
  pts: score(year, guess, seconds),
});
const historyDemo = deck.map(([y], i) => row(y, ...sample[i]));
const fmt = (n) => n.toLocaleString("en-US");
const sum = (rows) => rows.reduce((n, v) => n + v.pts, 0);
let mode,
  view,
  theme,
  rows,
  question,
  remaining,
  interval,
  started,
  playing = false,
  duel = false,
  muted = false,
  audio;
const brand = '<span class="brand">Recall<span>Buzzer</span></span>';
const star = '<i aria-hidden="true">✦</i>';
const modeButton = ([id, icon, name, caption]) =>
  button(
    id,
    `<span class="symbol">${ico(icon)}</span><span class="copy"><b>${name}</b><small>${caption}</small></span>${ico("chevron-right")}`,
    "mode " + id,
  );
function lobby() {
  return `<section class="lobby"><div class="stars">${star + star + star}</div>
 <h1>${brand}</h1>
 <p class="tag">Three clues. One year. How close can you get?</p>
 <div class="modes">${choices.map(modeButton).join("")}</div>
 ${button("help", ico("circle-question-mark") + "How to play", "help")}</section>`;
}
function topLine() {
  return `<div class="meta"><span>${mode}</span><span>Round ${rows.length + 1} / 5</span></div>
 <div class="scoreboard">${duel ? "<b>You</b>" : ""}<strong>${fmt(sum(rows))} <small>PTS</small></strong>${duel ? '<span class="versus">VS</span><strong>825 <small>PTS</small></strong><b>Alex</b>' : ""}</div>`;
}
function round() {
  return `<section class="game">${topLine()}
 <div class="clock"><div><i></i></div><span id="seconds"></span></div>
 <div id="clues" aria-live="polite"></div>
 <form><label for="year">Your guess</label>
 <div class="inputRow"><input id="year" autocomplete="off" inputmode="numeric" placeholder="YYYY" maxlength="4" required><button class="gold">Lock in ${ico("zap")}</button></div>
 <small id="hint">1800 – ${maxYear}</small></form>
 ${duel ? '<div class="status">' + ico("check") + " Alex locked in</div>" : ""}
 </section>`;
}
function update() {
  const num = remaining > 20 ? 1 : remaining > 10 ? 2 : 3;
  const clues = $("#clues");
  if (clues.dataset.num != num) {
    clues.innerHTML = question
      .slice(1, num + 1)
      .map(
        (c, i) =>
          `<div class="${i === num - 1 ? "current" : "past"}"><span>Clue 0${i + 1}</span><p>${c}</p></div>`,
      )
      .join("");
    clues.dataset.num = num;
  }
  $("#seconds").textContent = Math.ceil(remaining) + "s";
  $(".clock i").style.width = (remaining / 30) * 100 + "%";
}
function answer() {
  const { year, guess, pts, seconds } = rows.at(-1);
  const off = Math.abs(year - guess);
  return `<section class="reveal panel"><span class="kicker">Round ${rows.length} of 5</span>
 <h2>${guess == null ? "Time’s up" : !off ? "Spot on!" : off + " year" + (off === 1 ? "" : "s") + " off"}</h2>
 <div class="big">${year}</div>
 <p>${guess == null ? "No guess" : `You guessed <b>${guess}</b> in ${seconds.toFixed(1)}s`}</p>
 <h3>+${pts} points</h3>
 ${duel ? "<p>Alex guessed 1999 · +739 points</p>" : ""}
 <div class="review">${question
   .slice(1)
   .map((c, i) => `<div><span>0${i + 1}</span>${c}</div>`)
   .join("")}</div>
 ${button(playing && rows.length < 5 ? "next" : "results", playing && rows.length < 5 ? "Next round" : "See results", "gold")}</section>`;
}
function results() {
  return `<section class="results panel"><span class="kicker">${mode} complete</span>
 <div class="big">${fmt(sum(rows))}<small> / 5,000</small></div>
 ${duel ? "<p>Alex · 3,817 points</p>" : ""}<div class="summary">${rows.filter((r) => r.year === r.guess).length} exact · ${(rows.reduce((t, r) => t + r.seconds, 0) / rows.length).toFixed(1)}s average</div>
 <table><thead><tr><th>Year</th><th>Guess</th><th>Time</th><th colspan="2">Points</th></tr></thead><tbody>
 ${rows.map((r) => `<tr><td>${r.year}</td><td>${r.guess ?? "—"}</td><td>${r.seconds.toFixed(1)}s</td><td><div class="meter"><i style="width:${r.pts / 10}%;background:${r.guess === r.year ? "var(--gold)" : "var(--aqua)"}"></i></div></td><td>+${r.pts}</td></tr>`).join("")}
 </tbody></table>
 ${button("practice", ico("rotate-ccw") + "Play again", "gold")}
 ${button("copy", ico("copy") + "Copy score", "blue")}
 ${button("home", ico("house") + "Home", "purple")}</section>`;
}
function friend() {
  return `<section class="panel room"><span class="kicker">Play a friend</span><h2>Private studio</h2>
 <p>Same five rounds. Highest score wins.</p>
 <div class="ticket"><label>Room code</label><h2>RB 4826</h2>${button("invite", ico("copy") + "Copy code", "help")}</div>
 <div class="status"><i></i> Waiting for your friend</div>
 ${button("duel", "Preview duel " + ico("arrow-right"), "gold")}
 ${button("join", "Join with a code", "purple")}</section>`;
}
function profile() {
  return `<section class="panel"><span class="kicker">Guest profile</span><h2>Your stats</h2>
 <div class="metrics">${[
   ["Daily streak", "7 days"],
   ["Games played", 32],
   ["Best score", "4,512"],
   ["Exact years", 48],
 ]
   .map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`)
   .join("")}</div>
 <p>Play as a guest or sync your stats and streak across devices.</p>
 ${button("google", "Continue with Google", "blue")}${button("home", "Back to lobby", "purple")}</section>`;
}
function render() {
  document.body.className = theme + " " + view;
  $("select").value = view;
  for (const b of document.querySelectorAll(".variants button"))
    b.setAttribute("aria-pressed", b.dataset.act === theme);
  $("header").innerHTML =
    `<div>${view === "home" ? '<span class="onair"><i></i>On air</span>' : button("home", ico("chevron-left") + brand, "back")}</div>
 <nav>${button("profile", ico("flame") + "7", "streak", "7 day streak")}${button("mute", ico(muted ? "volume-x" : "volume-2"), "square", "Toggle sound")}${button("profile", ico("user-round") + "<span>Guest</span>", "guest", "Guest stats")}</nav>`;
  $("main").innerHTML = {
    home: lobby,
    round,
    duel: round,
    results,
    reveal: answer,
    friend,
    profile,
  }[view]();
  if ($("#clues")) update();
}
function preview() {
  clearInterval(interval);
  const [t, v] = location.hash.slice(1).split("/");
  theme = t === "b" ? "b" : "a";
  view = [
    "home",
    "round",
    "duel",
    "results",
    "reveal",
    "friend",
    "profile",
  ].includes(v)
    ? v
    : "home";
  playing = false;
  duel = view === "duel";
  mode = duel ? "Friend duel" : "Practice";
  rows = historyDemo.slice(
    0,
    view === "results" ? 5 : view === "reveal" ? 2 : 1,
  );
  question = deck[1];
  remaining = 16.5;
  render();
}

function next() {
  clearInterval(interval);
  view = "round";
  remaining = 30;
  question = deck[rows.length];
  render();
  $("#year").focus({ preventScroll: true });
  started = performance.now();
  interval = setInterval(() => {
    remaining = Math.max(0, 30 - (performance.now() - started) / 1000);
    update();
    if (remaining <= 0) submit(null);
  }, 80);
}
function submit(guess) {
  clearInterval(interval);
  const seconds = playing
    ? Math.min(30, (performance.now() - started) / 1000)
    : 30 - remaining;
  rows.push(row(question[0], seconds === 30 ? null : guess, seconds));
  view = "reveal";
  render();
}
function message(title, body) {
  $("dialog").innerHTML =
    `<h2>${title}</h2><p>${body}</p>${button("close", "Got it", "gold")}`;
  $("dialog").showModal();
}
$("select").onchange = (e) => previewIfSame(e.target.value);
document.addEventListener("input", (e) => {
  if (e.target.id === "year")
    e.target.value = e.target.value.replace(/\D/g, "");
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  const guess = Number($("#year").value);
  if (guess < 1800 || guess > maxYear) {
    $("#hint").textContent = "Enter a year from 1800 to " + maxYear;
    return;
  }
  submit(guess);
});
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const id = b.dataset.act;
  if (id === "mute") {
    muted = !muted;
    b.innerHTML = ico(muted ? "volume-x" : "volume-2");
  }
  if (!muted && window.AudioContext) {
    audio ??= new AudioContext();
    const o = audio.createOscillator(),
      g = audio.createGain();
    g.gain.value = 0.035;
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.12);
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + 0.13);
  }
  if (id === "a" || id === "b") {
    theme = id;
    history.replaceState(null, "", "#" + theme + "/" + view);
    document.body.className = theme + " " + view;
    document
      .querySelectorAll(".variants button")
      .forEach((el) => el.setAttribute("aria-pressed", el === b));
  }
  if (["home", "profile", "friend", "duel"].includes(id)) {
    previewIfSame(id);
    return;
  }
  if (id === "daily" || id === "practice") {
    mode = id === "daily" ? "Daily Challenge" : "Practice";
    playing = true;
    duel = false;
    rows = [];
    next();
  }
  if (id === "next") next();
  if (id === "results") {
    if (!playing) {
      if (rows.length === 2) rows.push(...historyDemo.slice(2));
      else rows = historyDemo;
    }
    if (duel) mode = "Friend duel";
    view = "results";
    render();
  }
  if (id === "copy" || id === "invite") {
    const text =
      id === "copy"
        ? "RecallBuzzer • " + mode + " • " + fmt(sum(rows)) + " / 5,000"
        : "RB 4826";
    try {
      await navigator.clipboard.writeText(text);
      b.innerHTML = ico("check") + "Copied";
    } catch {
      message("Copy", text);
    }
  }
  if (id === "help")
    message(
      "How to play",
      "Find the year shared by three events. You have 30 seconds and one guess. A new clue takes the spotlight every 10 seconds. Guess closer and earlier to earn more points.",
    );
  if (id === "join" || id === "google")
    message(
      "Design preview",
      id === "join"
        ? "The room code is a sample. Choose Preview duel to try the two-player layout."
        : "Google sign-in is a placeholder. This preview uses sample stats.",
    );
  if (id === "close") $("dialog").close();
});
function previewIfSame(id) {
  if (location.hash === "#" + theme + "/" + id) preview();
  else location.hash = theme + "/" + id;
}
window.onhashchange = preview;
preview();
