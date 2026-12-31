const escapeText = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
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
const testLogin = new URLSearchParams(location.search).get("signin") === "test";
let invitation = location.hash
  .match(/^#room=([A-HJ-NP-Z2-9]{6})$/i)?.[1]
  .toUpperCase();
function roomUrl(code) {
  return shareOrigin() + "/#room=" + code;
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
  muted = false;
try {
  muted = localStorage.muted === "1";
} catch {
  // Some browsers block storage. Sound still works for this page.
}
function countEvent(action, kind) {
  fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, kind, gameId: state.gameId }),
    keepalive: true,
  }).catch(() => {});
}
for (const kind of ["error", "unhandledrejection"]) {
  window.addEventListener(
    kind,
    () => {
      if (state.clientErrors) countEvent("clientError", kind);
    },
    { once: true },
  );
}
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
let inFlight,
  failures = 0,
  cooldown = 0,
  dailyDue = Infinity,
  unconfirmed;
const errorBar = $("#error");
function connectionNotice(text, retry = true) {
  errorBar.textContent = text;
  if (retry) {
    const button = document.createElement("button");
    button.textContent = "Retry now";
    button.onclick = () => request();
    errorBar.append(button);
  }
}
function retryStatus() {
  // Backgrounded tabs wait for visibilitychange instead of retrying forever.
  if (!document.hidden) request();
}
function syncGame() {
  if (document.hidden || inFlight) return;
  if (
    failures ||
    unconfirmed ||
    state.waiting ||
    (state.mode && !state.done) ||
    (screen === "home" && dailyDue <= Date.now())
  )
    request();
}
window.addEventListener("online", syncGame);
window.addEventListener("offline", () => {
  if (inFlight || unconfirmed || Date.now() < cooldown) return;
  if (state.waiting || (state.mode && !state.done)) {
    connectionNotice(
      state.mode && state.reveal == null
        ? "Offline. The clock is still running."
        : "Offline. Waiting for your connection…",
    );
  }
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted) syncGame();
});
document.addEventListener("visibilitychange", syncGame);

async function request(action = "status", data = {}) {
  if (Date.now() < cooldown || (unconfirmed && action !== "status")) return;
  // A tap takes priority over a background poll. Never replay a write.
  if (inFlight) {
    if (action === "status" || inFlight.action !== "status") return;
    inFlight.controller.abort();
  }
  clearTimeout(timer);
  const controller = new AbortController();
  inFlight = { controller, action };
  const start = performance.now();
  const timeout = setTimeout(
    () => controller.abort(),
    state.mode ? 5000 : 12000,
  );
  if (action === "skip") {
    $(".skip").disabled = true;
    $(".inputRow button").disabled = true;
  }
  if (action === "guess") {
    unconfirmed = { gameId: state.gameId, round: state.round };
    $("#year").readOnly = true;
    $(".inputRow button").disabled = true;
    $(".skip").disabled = true;
  }
  let s, responseTime;
  try {
    const res = await fetch("/api", {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        round: state.round,
        gameId: state.gameId ?? null,
        roomCode: state.code ?? null,
        expectedProfile: state.profileRef,
        historyCount: action === "status" ? state.history?.length : undefined,
        requireSession: !!screen,
        testLogin: testLogin || undefined,
        ...data,
      }),
    });
    if (inFlight?.controller !== controller) return;
    if (
      res.status === 429 ||
      (res.status === 503 && res.headers.has("Retry-After"))
    ) {
      const hint = res.headers.get("Retry-After");
      const seconds = /^[1-9]\d{0,5}$/.test(hint) ? Number(hint) : 60;
      cooldown = Date.now() + seconds * 1000;
      connectionNotice(
        (res.status === 503 ? "Maintenance break." : "Server busy.") +
          " Retrying in " +
          seconds +
          "s.",
        false,
      );
      failures++;
      timer = setTimeout(() => {
        cooldown = 0;
        retryStatus();
      }, seconds * 1000);
      return;
    }
    if ([400, 403, 413, 415].includes(res.status)) {
      if (action !== "status") {
        // A rejected write must not leave the answer box permanently locked.
        failures++;
        timer = setTimeout(retryStatus, 750);
        return connectionNotice("Action declined. Checking your game…");
      }
      return connectionNotice(
        "Unable to load your game. Retry or reload this tab.",
      );
    }
    if (!res.ok) throw Error("Game unavailable");
    responseTime = Date.parse(res.headers.get("Date"));
    s = await res.json();
    if (s.mode && !s.history && s.gameId === state.gameId)
      s.history = state.history;
    if (inFlight?.controller !== controller) return;
  } catch {
    if (inFlight?.controller !== controller) return;
    const delay = Math.min(8000, 750 * 2 ** failures++);
    connectionNotice(
      unconfirmed
        ? "Checking if your guess went through…"
        : navigator.onLine
          ? "Connection interrupted. Reconnecting…"
          : "Offline. Reconnecting…",
    );
    timer = setTimeout(retryStatus, delay);
    return;
  } finally {
    clearTimeout(timeout);
    if (inFlight?.controller === controller) inFlight = null;
  }
  failures = 0;
  errorBar.replaceChildren();
  const submitted = unconfirmed;
  unconfirmed = null;
  if (s.reload) {
    if (action === "login") {
      afterLogin = true;
      modal.close();
      state = {};
      screen = "";
      return request("status");
    }
    return location.reload();
  }
  if (s.error && action === "rename")
    return message("Username unchanged", escapeText(s.error));
  if (s.sessionLost) {
    state = {};
    screen = "";
    modal.close();
    $("header").replaceChildren();
    main.innerHTML =
      '<section class="panel"><h2>Session ended</h2><p>Your profile changed or the session expired. Reload to check your profile before continuing.</p><a class="blue" href="">Reload game</a></section>';
    return;
  }
  if (s.error && action === "deleteProfile")
    return message("Profile unchanged", s.error);
  if (s.error && action === "login")
    return message("Google sign-in", escapeText(s.error));
  stamp = (performance.now() + start) / 2;
  const previous = state;
  state = s;
  if (previous.gameId && previous.gameId !== s.gameId) modal.close();
  render(s, action);
  if ($("#year")) {
    $(".inputRow button").disabled = false;
    $(".skip").disabled = false;
  }
  if (
    submitted &&
    s.gameId === submitted.gameId &&
    s.round === submitted.round &&
    $("#year")
  ) {
    $("#year").readOnly = false;
    $("#hint").textContent = "Guess not received. Lock in again.";
  }
  if (previous.mode && !previous.done && !s.mode && action !== "leave") {
    if (s.dailyExpired)
      message(
        "New Daily available",
        "The previous game ended at midnight UTC. Today’s five rounds are ready.",
      );
    else
      message(
        "Game ended",
        "That game is no longer active. Return to the lobby to play.",
      );
  }
  // Use the server clock for the interval, retaining the absolute UTC date
  // for the calendar. A fast device otherwise polls an idle lobby every second.
  dailyDue = s.nextDaily && Number.isFinite(responseTime)
    ? Date.now() + Math.max(0, s.nextDaily - responseTime)
    : s.nextDaily;
  if (s.waiting) timer = setTimeout(syncGame, 1000);
  else if (s.mode && !s.done && (s.mode === "friend" || s.reveal == null)) {
    const delay =
      s.mode === "friend"
        ? Math.min(
            s.reveal == null ? 500 : 1100,
            Math.max(
              60,
              s.reveal != null
                ? 5510 - s.reveal
                : s.elapsed < 0
                  ? -s.elapsed + 10
                  : 10010 - (s.elapsed % 10000),
            ),
          )
        : Math.max(70, 10010 - (s.elapsed % 10000));
    timer = setTimeout(syncGame, delay);
  } else if (!s.mode && s.nextDaily) {
    timer = setTimeout(syncGame, Math.max(1000, dailyDue - Date.now() + 500));
  }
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
  const loaded = !!main.querySelector(".startup");
  main.innerHTML = content;
  if (!loaded && !modal.open) {
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  $('[data-act="sound"]').setAttribute("aria-pressed", String(!muted));
}
function lobby() {
  if (invitation) {
    history.replaceState(null, "", location.pathname + location.search);
    friend();
    $("#code").value = invitation;
    $("#code").focus({ preventScroll: true });
    invitation = null;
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
function friend(error = "") {
  screen = "friend";
  show(
    "room",
    `<section class="panel"><span class="kicker">Play a friend</span><h2>Private studio</h2>
 <p>Same five rounds. Highest score wins.</p>
 ${button("host", ico("users-round") + "Create room", "gold")}
 <form id="join"><label for="code">Already have a code?</label>
 <input id="code" aria-describedby="room-error" placeholder="ABC234" minlength="6" maxlength="6" required autocomplete="off" autocapitalize="characters">
 <small id="room-error" role="alert">${escapeText(error)}</small>
 <button class="blue">Join room</button></form></section>`,
  );
  $("#join").onsubmit = (e) => {
    e.preventDefault();
    const code = $("#code").value.trim().toUpperCase();
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
      $("#join [role=alert]").textContent =
        "Check the six-character code. Room codes never use I, O, 0 or 1.";
      $("#code").focus();
      return;
    }
    request("play", { mode: "join", code });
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
  modal.innerHTML = `<h2 id="dialog-title">${title}</h2><p>${body}</p>${buttons}`;
  modal.showModal();
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button"),
    a = b?.dataset.act;
  if (!a) return;
  if (!muted && window.AudioContext && !audio) {
    try {
      audio = new AudioContext();
    } catch {
      /* Sound is optional. */
    }
  }
  modal.close();
  if (a === "sound") {
    muted = !muted;
    try {
      localStorage.muted = +muted;
    } catch {}
    b.setAttribute("aria-pressed", String(!muted));
    b.innerHTML = ico(muted ? "volume-x" : "volume-2");
  }
  beep(520);
  if (["daily", "practice", "host"].includes(a)) request("play", { mode: a });
  if (["leave", "next", "logout"].includes(a)) request(a);
  if (a === "skip") {
    if (b.disabled || state.locked || state.timedOut) return;
    request("skip", { clue: state.clues.length });
  }
  if (a === "friend") friend();
  if (a === "profile") profile();
  if (a === "connect") connectGoogle();
  if (a === "privacy") {
    const account = state.playtest
      ? "This browser uses a guest cookie. All playtest profiles reset when the server sleeps or restarts."
      : state.signedIn
        ? "A sign-in cookie connects this browser to your Google-linked profile. We store a Google account identifier. Your guest profile stays separate."
        : "A guest cookie connects this browser to your profile. Clearing cookies removes your access to it.";
    message(
      "Your saved data",
      account +
        "<br><br>We save stats, streaks and Daily progress on the server. <a href='/data' target='_blank' rel='noopener'>Privacy policy</a>. Private games are temporary. Your sound preference stays on this device.<br><br>Deleting this profile removes it from the game." +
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
  if (a === "deleteProfile")
    request("deleteProfile", { confirm: true, profileRef: state.profileRef });
  if (a === "results") results(state);
  if (state.analytics && (a === "copy" || a === "scorecard"))
    countEvent("share", a);
  if (a === "scorecard") openScorecard(state);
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
      `Guess the year shared by three events, from 1800 to ${year}. You have one guess and 30 seconds per round.<br><br>Each round starts at 1,000 points. Time costs 5 points per second. Clues two and three each cost 100 more points.<br><br>Next clue advances your timer to 20 or 10 seconds left. The cost is the same as waiting. Your friend’s clock stays unchanged.<br><br>Only an exact guess earns all remaining points. Older dates allow more room for error. Every valid guess earns at least 10 points. A timeout earns zero.<br><br>Daily resets at midnight UTC (${escapeText(localReset())} your time). ${state.playtest ? "Playtest progress is temporary." : "Complete a Daily every day on the same profile to build your streak."}`,
      '<nav aria-label="Information" class="help-links"><a href="/about">About</a><a href="/faq">FAQ</a><a href="/scoring">Scoring</a><a href="/feedback">Feedback</a><a href="/data">Privacy &amp; saved data</a><a href="/credits">Credits</a></nav>' +
        button("close", "Got it", "gold"),
    );
  if (a === "inviteLink" || a === "invite" || a === "copy") {
    const text =
      a === "inviteLink"
        ? roomUrl(state.code)
        : a === "invite"
          ? state.code
          : shareScore(state);
    try {
      await navigator.clipboard.writeText(text);
      b.innerHTML = ico("check") + "Copied";
    } catch {
      message("Copy", "Select the text below to copy it.");
      const field = document.createElement("textarea");
      field.value = text;
      field.readOnly = true;
      field.setAttribute("aria-label", "Text to copy");
      modal.querySelector("p").append(field);
      field.select();
    }
  }
});
function keepGuessVisible() {
  const field = $("#year");
  if (!field || document.activeElement !== field || !window.visualViewport)
    return;
  const box = field.getBoundingClientRect(),
    viewport = window.visualViewport;
  if (
    box.bottom > viewport.height + viewport.offsetTop - 12 ||
    box.top < viewport.offsetTop
  )
    field.scrollIntoView({ block: "center", behavior: "instant" });
}
window.visualViewport?.addEventListener("resize", keepGuessVisible);
function tick() {
  if (document.hidden || !state.mode || !$("#seconds")) return;
  const ms = Math.max(0, state.elapsed + performance.now() - stamp);
  const seconds = Math.max(0, Math.ceil(30 - ms / 1000));
  if ($("#seconds").textContent !== seconds + "s") {
    $("#seconds").textContent = seconds + "s";
    if (seconds === 5 && $("#year"))
      $("#announce").textContent = "Five seconds left";
  }
  $(".clock i").style.width = Math.max(0, 100 - ms / 300) + "%";
}
setInterval(tick, 75);
function round(s) {
  const duel = s.mode === "friend";
  show(
    duel ? "duel" : "round",
    `<section class="game" aria-label="${names[s.mode]}">
 <div class="meta"><span class="round-label">Round ${s.round + 1} / 5
 <span class="pips" aria-hidden="true">${Array.from({ length: 5 }, (_, i) => '<i class="' + (i < s.round ? "lit" : i === s.round ? "now" : "") + '"></i>').join("")}</span></span>
 ${duel ? "<span>Friend duel</span>" : "<strong>" + fmt(s.points) + " <small>PTS</small></strong>"}</div>
 ${
   duel
     ? `<div class="scoreboard"><b>You</b><strong>${fmt(s.points)}</strong>
 <span class="versus">VS</span><strong>${fmt(s.rival)}</strong><b>Friend</b></div>`
     : ""
 }
 <div class="clock"><div><i></i></div><span id="seconds" role="timer" aria-label="Time remaining"></span></div>
 <div id="clues"></div>
 ${
   s.timedOut
     ? "<h2>Time’s up</h2>"
     : s.locked
       ? `<h2>${s.locked} locked in</h2>`
       : `<form><label for="year">Your guess</label>
 <div class="inputRow"><input id="year" aria-describedby="hint" autocomplete="off" inputmode="numeric" enterkeyhint="done" placeholder="YYYY" maxlength="4" required><button class="gold">Lock in ${ico("zap")}</button></div>
 <small id="hint" role="alert"></small></form>
 <button class="skip" data-act="skip" type="button"></button>`
 }
 ${duel ? '<div id="rival" role="status" class="status"></div>' : ""}</section>`,
  );
  const input = $("#year");
  if (!input) return;
  input.onfocus = () => requestAnimationFrame(keepGuessVisible);
  input.oninput = () => {
    input.value = input.value.replace(/\D/g, "");
    $("#hint").textContent = "";
  };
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
function render(s, action) {
  if (s.waiting) return waiting(s);
  if (!s.mode) {
    if (s.error) return friend(s.error);
    if (action === "status" && screen.startsWith("waiting-"))
      return friend("Room expired. Create a new one.");
    if (action === "rename" || (s.signedIn && afterLogin)) {
      afterLogin = false;
      return profile();
    }
    return lobby();
  }
  if (
    s.forfeit ||
    (s.done && (!screen || (action === "play" && s.mode === "daily")))
  )
    return results(s);
  const key = [
    s.gameId,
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
    const label = "Clue 0" + s.clues.length + " / 03";
    clues.innerHTML = s.clues
      .map(
        (c, i) =>
          `<div class="${i === s.clues.length - 1 ? "current" : "past"}"><span>${i === s.clues.length - 1 ? label : "0" + (i + 1)}</span><p>${escapeText(c)}</p></div>`,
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
      }
    }
    clues.dataset.num = s.clues.length;
    if ($("#year")) {
      $("#announce").textContent =
        "Round " +
        (s.round + 1) +
        ", clue " +
        s.clues.length +
        ". " +
        s.clues.at(-1);
      if (action === "skip" && matchMedia("(pointer:fine)").matches)
        $("#year").focus({ preventScroll: true });
      keepGuessVisible();
    }
    if (!s.timedOut && !s.locked) beep(670);
  }
  if ($("#next"))
    $("#next").textContent =
      "Next round in " + Math.ceil((5500 - s.reveal) / 1000) + "s";
  if ($("#rival")) {
    const text = s.rivalTimedOut
      ? "Friend ran out of time"
      : s.rivalLocked
        ? s.rivalAway
          ? "Friend reconnecting · Guess locked in"
          : "✓ Friend locked in"
        : s.rivalAway
          ? "Friend reconnecting · Clock still running"
          : s.locked || s.timedOut
            ? "Waiting for your friend"
            : "Friend is thinking…";
    if ($("#rival").textContent !== text) $("#rival").textContent = text;
  }
  tick();
}
request();
