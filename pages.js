// Public information is available without JavaScript or a guest cookie.
const origin = new URL(
  process.env.PUBLIC_ORIGIN || "https://recallbuzzer.onrender.com",
).origin;
const temporary = process.env.PLAYTEST === "true" || process.env.DB === ":memory:";
const help = {
  about: [
    "About RecallBuzzer",
    "Three events. One year. A five-round trivia game inspired by academic team competitions.",
    `<p>Recognize an early clue and you can lock in before the next event appears. A film, a scientific breakthrough and a game-winning shot can all point to the same year.</p>
    <p>Everyone gets the same Daily. Practice draws from its own pool. Play a Friend gives two players the same five questions, with separate clocks for advancing clues.</p>`,
  ],
  faq: [
    "Frequently asked questions",
    "How Daily, Practice and private friend matches work.",
    `<h2>What year can I enter?</h2><p>Enter a four-digit year from 1800 through the current UTC year. Each round allows one guess.</p>
    <h2>When does Daily change?</h2><p>At midnight UTC. Finish all five rounds before then to record the day. A new Daily replaces unfinished rounds.</p>
    <h2>Can we play together?</h2><p>Choose Play a Friend, then Create room. Send the link or code to a friend on a different device or browser. Join within ten minutes. Both players start after a short countdown.</p>
    <h2>What if my connection drops?</h2><p>The clock keeps running. Reopen the game in the same browser. If your guess reached the server, it stays locked. Leaving via the menu forfeits a duel.</p>
    <h2>Why did my streak reset?</h2><p>Complete consecutive Daily games in the same profile. ${temporary ? "Playtest progress resets when the server stops." : "Use the same browser and keep its guest cookie to access your streak."}</p>`,
  ],
  scoring: [
    "How scoring works",
    "Earn up to 1,000 points per round and 5,000 per game.",
    `<h2>Time and clues</h2><p>Each second costs five points. The second and third clues each cost another 100. An exact guess after two seconds earns 990 on clue one. Two seconds into clue three earns 690, even if you went straight there.</p>
    <p>Next clue advances your clock to 20 or 10 seconds remaining. Results show the real time spent and the clue you reached. Your friend's clock is independent.</p>
    <h2>How close were you?</h2><p>An exact guess keeps every remaining point. Other guesses start at 90% of the remaining points and fall along a bell curve. The curve gets wider by one year per 12 years into the past, starting at four years for the current year.</p>
    <p>We round to the nearest point. A valid guess earns at least 10. A timeout earns zero. In Accuracy view, a minus sign means early and a plus sign means late.</p>
    <h2>Sharing a Daily</h2><p>Green means exact, yellow means within three years, blue means farther away and white means no answer. Your card leaves the years out.</p>`,
  ],
  feedback: [
    "Feedback",
    "Found an ambiguous clue or a problem with the game?",
    `<p>For a clue, open the round in your results and select Report a clue. Include which event seems off and why. For other issues, include your device, game mode and what you expected.</p>
    <form id="feedback"><label for="note">Your feedback</label><textarea id="note" maxlength="1500" rows="6" required></textarea><button class="gold">Copy feedback</button><p role="status"></p></form>
    <p>Send your note to the person who invited you. This page keeps your text on your device. Leave out personal information and room codes.</p>`,
  ],
  data: [
    "Saved data",
    "Your browser uses a guest cookie to find your profile.",
    `<p>We store scores, streaks, recent set IDs and Daily progress on the game server. ${temporary ? "Playtest progress is temporary." : "Your stats and Daily progress survive server restarts. Practice runs and friend matches end on restart."} Sound preferences stay in your browser. Clearing cookies can remove guest access.</p>
    <h2>Removing a profile</h2><p>Open your profile from the lobby and choose Privacy &amp; saved data, then Delete profile. Confirm only if you want to remove that profile and its stats. Backups, when enabled, can retain earlier copies.</p>`,
  ],
  credits: [
    "Credits",
    "Original game-show graphics and lettering for RecallBuzzer.",
    `<p>The studio backdrops were created with image generation. The wordmark and mode symbols were drawn for this game.</p><h2>Fonts and icons</h2>
    <p><a href="/assets/jersey-LICENSE.txt">Jersey 15</a> · <a href="/assets/inter-LICENSE.txt">Inter</a> · <a href="/assets/space-mono-LICENSE.txt">Space Mono</a> · <a href="/assets/lucide-LICENSE.txt">Lucide</a></p>`,
  ],
};
const nav = Object.entries(help)
  .map(([slug, [title]]) => `<a href="/${slug}">${title}</a>`)
  .join("");
export function page(title, description, content = "", slug = "") {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${title} · RecallBuzzer</title><meta name="description" content="${description}"><meta name="theme-color" content="#080523">
  ${slug ? `<link rel="canonical" href="${origin}/${slug}">` : '<meta name="robots" content="noindex">'}
  <link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/style.css"></head>
  <body class="info"><main><a href="/"><img class="wordmark" src="/logo.svg" alt="RecallBuzzer home"></a>
  <article class="panel"><h1>${title}</h1><p>${description}</p>${content}<a class="blue" href="/">Back to lobby</a></article>
  <nav aria-label="Information">${nav}</nav></main>${slug === "feedback" ? '<script src="/feedback.js"></script>' : ""}</body></html>`;
}
export const pages = Object.entries(help).map(([slug, parts]) => [
  slug,
  page(...parts, slug),
]);
export const sitemap = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${["", ...Object.keys(help)].map((name) => `<url><loc>${origin}/${name}</loc></url>`).join("")}</urlset>`;
export { origin };
