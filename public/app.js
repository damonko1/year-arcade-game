import { available } from "./rules.js";
const $ = (s) => document.querySelector(s);
const main = $("main"),
  modal = $("dialog");
const names = {
  daily: "Daily Challenge",
  practice: "Practice",
  ranked: "Ranked Duel",
};
const btn = (act, label, cls = "primary") =>
  `<button class="${cls}" data-act="${act}">${label}</button>`;
let state = {},
  screen = "",
  timer,
  stamp,
  muted = localStorage.muted === "1",
  audio,
  pending = Promise.resolve();
const year = new Date().getUTCFullYear();
function soundIcon() {
  $("#sound").src = muted ? "volume-x.svg" : "volume-2.svg";
  $("#sound").parentNode.setAttribute("aria-pressed", String(!muted));
}
soundIcon();
function beep(freq) {
  if (muted || !audio) return;
  const osc = audio.createOscillator(),
    gain = audio.createGain();
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.08, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.2);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + 0.21);
}
function request(action = "status", mode, guess) {
  clearTimeout(timer);
  const round = state.round;
  pending = pending
    .then(async () => {
      clearTimeout(timer);
      const res = await fetch("/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, mode, guess, round }),
      });
      const s = await res.json();
      $("#error").textContent = "";
      state = s;
      stamp = performance.now();
      render(s);
      if (
        s.waiting ||
        (s.mode && !s.done && (s.mode === "ranked" || s.reveal == null))
      ) {
        const delay = s.waiting
          ? 700
          : s.mode === "ranked"
            ? 350
            : Math.max(60, 10010 - (s.elapsed % 10000));
        timer = setTimeout(() => request(), delay);
      }
    })
    .catch((e) => {
      console.error(e);
      $("#error").textContent = "Connection interrupted. Reconnecting…";
      timer = setTimeout(() => request(), 1500);
    });
}
function dialog(content) {
  modal.innerHTML =
    btn("close", '<img src="x.svg" alt="Close">', "close") + content;
  modal.showModal();
}
function home() {
  if (state.mode && !state.done) {
    dialog(
      `<h2>Leave this game?</h2><p>${state.mode === "ranked" ? "Leaving counts as a loss." : state.mode === "daily" ? "The current clock keeps running. You can resume today’s game." : "Your practice run will end."}</p><div class="row">${btn("close", "Keep playing")}${btn("leave", "Leave", "")}</div>`,
    );
  } else request("leave");
}
document.addEventListener("click", async (e) => {
  const a = e.target.closest("button")?.dataset.act;
  if (!a) return;
  if (window.AudioContext) audio ??= new AudioContext();
  if (a === "sound") {
    muted = !muted;
    localStorage.muted = +muted;
    soundIcon();
  }
  beep(520);
  modal.close();
  if (a in names) request("play", a);
  if (a === "home") home();
  if (["leave", "next"].includes(a)) request(a);
  if (a === "stats") {
    if (state.mode || state.waiting) return;
    dialog(
      `<h2>Your stats</h2>${[
        ["Games played", state.played],
        ["Best score", state.best],
        ["Daily streak", state.streak],
        ["Duel rating", state.rating],
      ]
        .map(
          ([label, v]) =>
            `<div class="between history">${label}<strong>${v}</strong></div>`,
        )
        .join("")}<p><small>Saved for this browser</small></p>`,
    );
  }
  if (a === "help")
    dialog(
      `<h2>How to play</h2><p>Guess the year shared by three different events, from 1800 to ${year}.</p><p>Each round lasts 30 seconds. An easier clue appears every 10 seconds.</p><p>Start with 1,000 points. Lose 10 per second and 150 for each new clue. Closer guesses earn more, with extra room for older dates.</p><p>One guess per round. Every valid guess earns at least 5 points. No guess earns 0.</p><small>Daily resets at midnight UTC. Ranked duels run on a shared clock.</small><div class="row">${btn("close", "Got it")}</div>`,
    );
  if (a === "results") results(state);
  if (a === "share") {
    const msg =
      `RecallBuzzer • ${names[state.mode]}\n${state.points} / 5000\n` +
      state.history
        .map((r) =>
          r.guess === r.year
            ? "🎯"
            : r.points >= 700
              ? "🟩"
              : r.points >= 350
                ? "🟨"
                : "🟧",
        )
        .join("");
    try {
      await navigator.clipboard.writeText(msg);
      e.target.textContent = "Copied!";
    } catch {
      dialog(`<p>${msg.replaceAll("\n", "<br>")}</p>`);
    }
  }
});
function clues(list) {
  return ["yellow", "mint", "purple"]
    .map((c, i) =>
      list[i]
        ? `<div class="clue ${c}"><b>${i + 1}</b>${list[i]}</div>`
        : `<div class="clue locked"><img src="lock.svg" alt="">Clue ${i + 1} unlocks in <span data-time="${i * 10}"></span></div>`,
    )
    .join("");
}
function tick() {
  if (!$("#bar")) return;
  const ms = Math.max(0, state.elapsed + performance.now() - stamp);
  $("#bar").style.width = Math.max(0, 100 - ms / 300) + "%";
  $("#seconds").textContent = Math.max(0, Math.ceil(30 - ms / 1000)) + "s";
  $("#value").textContent = available(ms) + " pts";
  document
    .querySelectorAll("[data-time]")
    .forEach(
      (el) =>
        (el.textContent =
          Math.max(0, Math.ceil(el.dataset.time - ms / 1000)) + "s"),
    );
}
setInterval(tick, 75);
function render(s) {
  $("[data-act=stats]").hidden = !!(s.mode || s.waiting);
  $("[data-act=stats]").style.display = s.mode || s.waiting ? "none" : "";
  if (!s.mode && !s.waiting) {
    screen = "home";
    main.innerHTML = $("#lobby").innerHTML;
    if (s.daily) $("#daily").textContent = s.daily;
    return;
  }
  if (s.waiting) {
    screen = "waiting";
    main.innerHTML = `<section class="panel"><img class="mascot" src="buzzer.svg" alt=""><h2>Finding a rival…</h2><p>Rating ${s.rating} • Live 1v1</p><p>Waiting for another player to join.</p>${btn("leave", "Cancel")}</section>`;
    return;
  }
  if (s.forfeit || (s.done && screen === "home" && s.mode === "daily"))
    return results(s);
  const key = [s.mode, s.round, s.reveal != null, s.locked, s.elapsed < 0].join(
    "-",
  );
  const ranked = s.mode === "ranked";
  if (screen !== key) {
    screen = key;
    const top = `<div class="between"><span>${names[s.mode]}</span><span>Round ${s.round + 1}/5</span><span>${s.points} pts${ranked ? " vs " + s.rival : ""}</span></div>`;
    let body;
    if (s.reveal != null) {
      const r = s.history.at(-1),
        off = Math.abs(r.year - r.guess);
      beep(off ? 590 : 920);
      body = `<h2>${r.guess == null ? "Time’s up" : off ? r.year : "Spot on! " + r.year}</h2>
      <h3>${r.guess == null ? "It was " + r.year : off ? "You guessed " + r.guess + " • " + off + " year" + (off === 1 ? "" : "s") + " off" : "Exact year"} · +${r.points} pts</h3>
      ${ranked ? `<p>Rival · ${r.opponent.guess ?? "No guess"} · +${r.opponent.points} pts</p>` : ""}
      ${clues(r.clues)}<div class="row">${s.done ? btn("results", "See results") : ranked ? '<strong id="next"></strong>' : btn("next", "Next round →")}</div>`;
    } else if (s.elapsed < 0) body = "<h2>Opponent found!</h2>Get ready…";
    else {
      body = `<div class="between"><h3 id="seconds"></h3><h3>Guess the year</h3><h3 id="value"></h3></div><div class="track"><div id="bar"></div></div><div id="events" aria-live="polite"></div>
      ${s.locked ? `<h3>${s.locked} locked in</h3>` : `<form class="row"><input aria-label="Year" placeholder="YYYY" inputmode="numeric" maxlength="4" required autocomplete="off"><button class="primary">Lock in</button></form><small id="hint">1800 – ${year}</small>`}
      ${ranked ? '<p id="rival"></p>' : ""}`;
    }
    main.innerHTML = `<section class="round">${top}<div class="panel">${body}</div><div class="row">${btn("home", "Leave game", "")}</div></section>`;
    if ($("form")) {
      const input = $("input");
      input.oninput = () => (input.value = input.value.replace(/\D/g, ""));
      $("form").onsubmit = (e) => {
        e.preventDefault();
        const n = Number(input.value);
        if (n < 1800 || n > year) {
          $("#hint").textContent = "Enter a year from 1800 to " + year;
          return;
        }
        request("guess", null, n);
      };
      if (matchMedia("(pointer:fine)").matches) input.focus();
    }
  }
  if ($("#events") && $("#events").dataset.count != s.clues.length) {
    $("#events").innerHTML = clues(s.clues);
    $("#events").dataset.count = s.clues.length;
    beep(670);
  }
  if ($("#rival"))
    $("#rival").textContent = s.rivalLocked
      ? "⚡ Rival locked in!"
      : "Rival is thinking…";
  if ($("#next"))
    $("#next").textContent =
      "Next round in " + Math.ceil((5500 - s.reveal) / 1000) + "s";
  tick();
}
function results(s) {
  screen = "results";
  const ranked = s.mode === "ranked";
  main.innerHTML = `<section class="panel"><h2>${s.forfeit || (ranked ? (s.points === s.rival ? "Draw" : s.points > s.rival ? "You win!" : "Rival wins") : names[s.mode] + " complete!")}</h2>
  <strong>${s.points} ${ranked ? "vs " + s.rival : "/ 5,000"}</strong>
  ${ranked ? `<p>Rating ${s.rating} (${s.delta >= 0 ? "+" : ""}${s.delta})</p>` : ""}
  <div class="between history"><span>Year</span><span>Your guess</span><span>Time</span><span>Points</span></div>
  ${s.history.map((r) => `<div class="between history"><strong>${r.year}</strong><span>${r.guess ?? "—"}</span><span>${(r.ms / 1000).toFixed(1)}s</span><strong>+${r.points}</strong></div>`).join("")}
  <div class="row">${btn("leave", "Home", "")}${btn("share", "Copy score", "")}${btn(s.mode === "daily" ? "practice" : s.mode, s.mode === "daily" ? "Practice" : "Play again")}</div></section>`;
}
request();
