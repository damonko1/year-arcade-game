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
const modeButton = ([id, icon, name, caption]) =>
  button(
    id,
    `<span class="symbol">${ico(icon)}</span><span class="copy"><b>${name}</b><small>${caption}</small></span>${ico("chevron-right")}`,
    "mode " + id,
  );
const main = $("main"),
  modal = $("dialog"),
  year = new Date().getUTCFullYear();
const invitation = location.hash
  .match(/^#room=([A-HJ-NP-Z2-9]{6})$/i)?.[1]
  .toUpperCase();
function roomUrl(code) {
  return location.origin + "/#room=" + code;
}
const fmt = (n) => n.toLocaleString("en-US");
const names = {
  daily: "Daily Challenge",
  practice: "Practice",
  friend: "Friend duel",
};
const logo = '<img class="wordmark" src="/logo.svg" alt="RecallBuzzer">';
let state = {},
  screen = "",
  stamp,
  timer,
  audio,
  muted = localStorage.muted === "1",
  pending = Promise.resolve();
function beep(freq) {
  if (muted || !audio) return;
  const o = audio.createOscillator(),
    gain = audio.createGain();
  o.frequency.value = freq;
  gain.gain.value = 0.045;
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.16);
  o.connect(gain).connect(audio.destination);
  o.start();
  o.stop(audio.currentTime + 0.16);
}
function request(action = "status", data = {}) {
  clearTimeout(timer);
  const round = state.round;
  pending = pending
    .then(async () => {
      clearTimeout(timer);
      const start = performance.now();
      const res = await fetch("/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, round, ...data }),
      });
      if (res.status === 429) {
        const seconds = Number(res.headers.get("Retry-After")) || 60;
        $("#error").textContent =
          "Too many requests. Try again in " + seconds + "s.";
        timer = setTimeout(() => request(), seconds * 1000);
        return;
      }
      if (!res.ok) throw Error("Could not load game");
      const s = await res.json();
      if (s.reload) {
        location.reload();
        return;
      }
      if (s.error && action === "deleteProfile") {
        message("Profile unchanged", s.error);
        return;
      }
      if (s.error && action === "login") {
        message("Google sign-in", s.error);
        return;
      }
      stamp = (performance.now() + start) / 2;
      $("#error").textContent = "";
      const lostGame =
        state.mode && !state.done && !s.mode && action !== "leave";
      state = s;
      render(s, action);
      if (lostGame)
        message(
          "Game ended",
          "That game is no longer active. Start another game from the lobby.",
        );
      if (s.waiting) timer = setTimeout(() => request(), 700);
      else if (s.mode && !s.done && (s.mode === "friend" || s.reveal == null)) {
        const delay =
          s.mode === "friend" ? 350 : Math.max(70, 10010 - (s.elapsed % 10000));
        timer = setTimeout(() => request(), delay);
      }
    })
    .catch((err) => {
      console.error(err);
      $("#error").textContent = "Connection interrupted. Reconnecting…";
      timer = setTimeout(() => request(), 1500);
    });
}
function header(home = false) {
  $("header").innerHTML =
    `<div>${home ? '<span class="onair"><i></i>On air</span>' : button("home", ico("chevron-left") + logo, "back", "Back to lobby")}</div>
 <nav>${home ? button("profile", ico("flame") + state.streak, "streak", state.streak + " day streak") : ""}
 ${button("sound", ico(muted ? "volume-x" : "volume-2"), "square", "Toggle sound")}
 ${home ? button("profile", ico("user-round") + "<span>" + (state.signedIn ? "Profile" : "Guest") + "</span>", "guest", "Your stats") : ""}</nav>`;
}
function show(view, content) {
  document.body.className = view;
  header(view === "home");
  main.innerHTML = content;
}
function lobby() {
  if (!screen && invitation) {
    history.replaceState(null, "", location.pathname);
    friend();
    $("#code").value = invitation;
    return;
  }
  screen = "home";
  const list = choices.map(([id, icon, label, hint]) =>
    modeButton([id, icon, label, (id === "daily" && state.daily) || hint]),
  );
  show(
    "home",
    `<section class="lobby">
 <div aria-hidden="true" class="stars"><i>✦</i><i>✦</i><i>✦</i></div>
 <h1>${logo}</h1>
 <p class="tag">Three clues. One year. How close can you get?</p>
 <div class="modes">${list.join("")}</div>
 ${button("help", ico("circle-question-mark") + "How to play", "help")}</section>`,
  );
}
function profile() {
  const { played, best, streak, exact, clientId, signedIn } = state;
  const fields = [
    ["Daily streak", streak + (streak === 1 ? " day" : " days")],
    ["Games played", played],
    ["Best score", fmt(best)],
    ["Exact years", exact],
  ];
  screen = "profile";
  show(
    "profile",
    `<section class="panel"><span class="kicker">${signedIn ? "Synced" : "Guest"} profile</span><h2>Your stats</h2>
 <div class="metrics">${fields.map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join("")}</div>
 <p>${signedIn ? "Your progress is synced to your account." : state.playtest ? "Playtest stats are temporary. They reset when the server sleeps or restarts." : "This browser remembers your guest profile."}</p>
 ${signedIn ? button("logout", "Sign out", "blue") : clientId ? '<p>First sign-in copies your stats. Returning players load their existing profile.</p><div id="google"></div>' : ""}
 ${button("home", "Back to lobby", "purple")}
 ${button("privacy", "Privacy & saved data", "help")}</section>`,
  );
  if (!clientId || signedIn) return;
  function init() {
    if (!$("#google")) return;
    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: ({ credential }) => request("login", { credential }),
    });
    window.google.accounts.id.renderButton($("#google"), {
      theme: "outline",
      size: "large",
    });
  }
  if (window.google?.accounts) return init();
  const script = document.createElement("script");
  script.src = "https://accounts.google.com/gsi/client";
  script.onload = init;
  script.onerror = () => {
    if ($("#google")) $("#google").textContent = "Google sign-in unavailable.";
  };
  document.head.append(script);
}
function friend(error = "") {
  screen = "friend";
  show(
    "room",
    `<section class="panel"><span class="kicker">Play a friend</span><h2>Private studio</h2>
 <p>Same five rounds. Highest score wins.</p>
 ${button("host", ico("users-round") + "Create room", "gold")}
 <form id="join"><label for="code">Already have a code?</label>
 <input id="code" placeholder="ABC123" minlength="6" maxlength="6" required autocomplete="off" autocapitalize="characters">
 <small role="alert">${error}</small>
 <button class="blue">Join room</button></form></section>`,
  );
  $("#join").onsubmit = (e) => {
    e.preventDefault();
    request("play", {
      mode: "join",
      code: $("#code").value.trim().toUpperCase(),
    });
  };
}
function waiting(s) {
  if (screen === "waiting-" + s.code) return;
  screen = "waiting-" + s.code;
  show(
    "room",
    `<section class="panel"><span class="kicker">Private studio</span><h2>Invite a friend</h2>
 <p>Send the link or code. The duel starts when your friend joins.</p>
 <div class="ticket"><label>Room code</label><h2>${s.code}</h2>${button("invite", ico("copy") + "Copy code", "help")}</div>
 ${button("inviteLink", ico("copy") + "Copy invite link", "gold")}
 <div class="status"><i></i>Waiting for your friend</div>
 ${button("leave", "Cancel", "purple")}</section>`,
  );
}
function message(title, body, buttons = button("close", "Got it", "gold")) {
  modal.innerHTML = `<h2>${title}</h2><p>${body}</p>${buttons}`;
  modal.showModal();
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button"),
    a = b?.dataset.act;
  if (!a) return;
  if (window.AudioContext) audio ??= new AudioContext();
  modal.close();
  if (a === "sound") {
    muted = !muted;
    localStorage.muted = +muted;
    b.innerHTML = ico(muted ? "volume-x" : "volume-2");
  }
  beep(520);
  if (["daily", "practice", "host"].includes(a)) request("play", { mode: a });
  if (["leave", "next", "logout"].includes(a)) request(a);
  if (a === "skip") {
    if (b.disabled || state.locked || state.timedOut) return;
    b.disabled = true;
    request("skip", { clue: state.clues.length });
  }
  if (a === "friend") friend();
  if (a === "profile") profile();
  if (a === "privacy") {
    const account = state.playtest
      ? "This browser uses a guest cookie. All playtest profiles reset when the server sleeps or restarts."
      : state.signedIn
        ? "A sign-in cookie connects this browser to your Google-linked profile. We store a Google account identifier. Your guest profile stays separate."
        : "A guest cookie connects this browser to your profile. Clearing cookies removes your access to it.";
    message(
      "Your saved data",
      account +
        "<br><br>We save stats, streaks and Daily progress on the server. Private games are temporary. Your sound preference stays on this device.<br><br>Deleting this profile removes it from the game." +
        (state.playtest ? "" : " Older backups may retain a copy."),
      button("close", "Done", "gold") +
        button("confirmDelete", "Delete profile", "purple"),
    );
  }
  if (a === "confirmDelete")
    message(
      "Delete this profile?",
      (state.signedIn
        ? "Your Google-linked profile will be deleted across devices. Your guest stats will remain."
        : "Your guest profile will be deleted.") +
        " This permanently removes its scores, streak and Daily progress.",
      button("close", "Keep my profile", "gold") +
        button("deleteProfile", "Delete permanently", "purple"),
    );
  if (a === "deleteProfile") request("deleteProfile", { confirm: true });
  if (a === "results") results(state);
  if (a === "home") {
    if (state.mode && !state.done)
      message(
        "Leave this game?",
        state.mode === "friend"
          ? "Your friend will win by forfeit."
          : state.mode === "daily"
            ? "The clock keeps running. You can resume today’s game."
            : "This practice run will end.",
        button("close", "Keep playing", "gold") +
          button("leave", "Leave", "purple"),
      );
    else request("leave");
  }
  if (a === "help")
    message(
      "How to play",
      `Guess the year shared by three events, from 1800 to ${year}. You have one guess and 30 seconds per round.<br><br>Each round starts at 1,000 points. Time costs 5 points per second. Clues two and three each cost 100 more points.<br><br>Next clue advances your timer to 20 or 10 seconds left. The cost is the same as waiting. Your friend’s clock stays unchanged.<br><br>Only an exact guess earns all remaining points. Older dates allow more room for error. Every valid guess earns at least 10 points. A timeout earns zero.<br><br>Daily resets at midnight UTC.`,
    );
  if (a === "inviteLink" || a === "invite" || a === "copy") {
    const text =
      a === "inviteLink"
        ? roomUrl(state.code)
        : a === "invite"
          ? state.code
          : "RecallBuzzer • " +
            names[state.mode] +
            "\n" +
            fmt(state.points) +
            " / 5,000\n" +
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
      await navigator.clipboard.writeText(text);
      b.innerHTML = ico("check") + "Copied";
    } catch {
      message("Copy", text.replaceAll("\n", "<br>"));
    }
  }
});
function tick() {
  if (!$("#seconds")) return;
  const ms = Math.max(0, state.elapsed + performance.now() - stamp);
  $("#seconds").textContent = Math.max(0, Math.ceil(30 - ms / 1000)) + "s";
  $(".clock i").style.width = Math.max(0, 100 - ms / 300) + "%";
}
setInterval(tick, 75);
function round(s) {
  const duel = s.mode === "friend";
  show(
    duel ? "duel" : "round",
    `<section class="game">
 <div class="meta"><span>${names[s.mode]}</span><span>Round ${s.round + 1} / 5</span></div>
 <div class="scoreboard">${duel ? "<b>You</b>" : ""}<strong>${fmt(s.points)} <small>PTS</small></strong>
 ${duel ? `<span class="versus">VS</span><strong>${fmt(s.rival)} <small>PTS</small></strong><b>Friend</b>` : ""}</div>
 <div class="clock"><div><i></i></div><span id="seconds"></span></div>
 <div id="clues" aria-live="polite"></div>
 ${
   s.timedOut
     ? "<h2>Time’s up</h2>"
     : s.locked
       ? `<h2>${s.locked} locked in</h2>`
       : `<form><label for="year">Your guess</label>
 <div class="inputRow"><input id="year" autocomplete="off" inputmode="numeric" placeholder="YYYY" maxlength="4" required><button class="gold">Lock in ${ico("zap")}</button></div>
 <small id="hint">1800 – ${year}</small></form>
 <button class="skip" data-act="skip" type="button"></button>`
 }
 ${duel ? '<div id="rival" class="status"></div>' : ""}</section>`,
  );
  const input = $("#year");
  if (!input) return;
  input.oninput = () => (input.value = input.value.replace(/\D/g, ""));
  $("form").onsubmit = (e) => {
    e.preventDefault();
    const guess = Number(input.value);
    if (guess < 1800 || guess > year) {
      $("#hint").textContent = "Enter a year from 1800 to " + year;
      return;
    }
    request("guess", { guess });
  };
  if (matchMedia("(pointer:fine)").matches)
    input.focus({ preventScroll: true });
}
// Keep the visible time consistent across the reveal and results.
// The server handles clue costs independently of time spent answering.
function answerTime(row) {
  return (row.ms - (row.skippedMs ?? 0)) / 1000;
}
function answer(s) {
  const { year, guess, ms, points, clues, opponent } = s.history.at(-1);
  const off = Math.abs(year - guess);
  const exact = guess === year,
    close = off <= 3;
  const headline =
    guess == null
      ? "Time’s up"
      : exact
        ? "Spot on!"
        : off === 1
          ? "One year off!"
          : off + " years off";
  const subtitle =
    guess == null
      ? "No guess this round"
      : (exact
          ? "Clue " + (Math.floor(ms / 10000) + 1)
          : "Your guess " + guess) +
        " · " +
        answerTime(s.history.at(-1)).toFixed(1) +
        "s";
  show(
    "answer",
    `<section class="reveal panel ${exact ? "exact" : close ? "close-call" : ""}">
  ${exact ? '<canvas aria-hidden="true"></canvas>' : ""}
  <span class="kicker">Round ${s.round + 1} / 5</span>
  <h2>${headline}</h2>
  <div class="flaps" role="img" aria-label="Correct year ${year}">${String(year)
    .split("")
    .map((digit, i) => `<b style="--index:${i}">${digit}</b>`)
    .join("")}</div>
  <div class="guess-summary">${subtitle}</div>
  <div class="award" aria-label="${points} points earned"><span aria-hidden="true">+<span class="earned">${fmt(points)}</span> pts</span></div>
  ${opponent ? `<div class="opponent">Friend · ${opponent.guess ?? "No guess"} · +${opponent.points} pts</div>` : ""}
  <div class="review">${clues.map((c, i) => `<div><span>0${i + 1}</span>${c}</div>`).join("")}</div>
  ${s.done ? button("results", "See results", "gold") : opponent ? '<div id="next"></div>' : button("next", "Next round " + ico("arrow-right"), "gold")}</section>`,
  );
  if (s.reveal < 1200) celebrate(s.history.at(-1), muted ? null : audio);
}
function results(s) {
  screen = "results";
  const duel = s.mode === "friend",
    rows = s.history;
  const title = s.forfeit
    ? "Friend left · You win"
    : duel
      ? s.points === s.rival
        ? "Draw"
        : s.points > s.rival
          ? "You win!"
          : "Friend wins"
      : names[s.mode] + " complete";
  show(
    "results",
    `<section class="results panel"><span class="kicker">${title}</span>
 <div class="big">${fmt(s.points)}<small>${duel ? " vs " + fmt(s.rival) : " / 5,000"}</small></div>
 ${
   rows.length
     ? `<div class="summary">${rows.filter((r) => r.year === r.guess).length} exact · ${(rows.reduce((t, r) => t + answerTime(r), 0) / rows.length).toFixed(1)}s average</div>
 <table><thead><tr><th>Year</th><th>Guess</th><th>Time</th><th colspan="2">Points</th></tr></thead><tbody>
 ${rows.map((r) => `<tr><td>${r.year}</td><td>${r.guess ?? "—"}</td><td>${answerTime(r).toFixed(1)}s</td><td><div class="meter"><i style="width:${r.points / 10}%;background:${r.guess === r.year ? "var(--gold)" : "var(--aqua)"}"></i></div></td><td>+${r.points}</td></tr>`).join("")}
 </tbody></table>`
     : ""
 }
 ${button(duel ? "friend" : "practice", ico("rotate-ccw") + (duel ? "New duel" : s.mode === "daily" ? "Practice" : "Play again"), "gold")}
 ${button("copy", ico("copy") + "Copy score", "blue")}
 ${button("leave", ico("house") + "Home", "purple")}</section>`,
  );
}
function render(s, action) {
  if (s.waiting) return waiting(s);
  if (!s.mode) {
    if (s.error) return friend(s.error);
    if (action === "status" && screen.startsWith("waiting-"))
      return friend("Room expired. Create a new one.");
    return lobby();
  }
  if (s.forfeit || (s.done && action === "play" && s.mode === "daily"))
    return results(s);
  const key = [
    s.mode,
    s.round,
    s.reveal != null,
    s.locked,
    s.timedOut,
    s.elapsed < 0,
  ].join("-");
  if (screen !== key) {
    screen = key;
    if (s.reveal != null) answer(s);
    else if (s.elapsed < 0)
      show(
        "duel",
        '<section class="panel"><span class="kicker">Friend joined</span><h2>Get ready</h2><div class="big" id="count"></div></section>',
      );
    else round(s);
  }
  if ($("#count")) $("#count").textContent = Math.ceil(-s.elapsed / 1000);
  const clues = $("#clues");
  if (clues && clues.dataset.num != s.clues.length) {
    clues.innerHTML = s.clues
      .map(
        (c, i) =>
          `<div class="${i === s.clues.length - 1 ? "current" : "past"}"><span>Clue 0${i + 1}</span><p>${c}</p></div>`,
      )
      .join("");
    const skip = $(".skip");
    if (skip) {
      const count = s.clues.length;
      skip.hidden = count >= 3;
      if (count < 3) {
        skip.innerHTML =
          "Next clue " +
          ico("arrow-right") +
          "<span>" +
          (30 - count * 10) +
          "s left</span>";
        skip.disabled = false;
      }
    }
    clues.dataset.num = s.clues.length;
    if (!s.timedOut && !s.locked) beep(670);
  }
  if ($(".skip") && action === "status") $(".skip").disabled = false;
  if ($("#next"))
    $("#next").textContent =
      "Next round in " + Math.ceil((5500 - s.reveal) / 1000) + "s";
  if ($("#rival"))
    $("#rival").textContent = s.rivalLocked
      ? "✓ Friend locked in"
      : s.locked || s.timedOut
        ? "Waiting for your friend"
        : "Friend is thinking…";
  tick();
}
request();
