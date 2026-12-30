const support = '<a href="mailto:recallbuzzer-support@googlegroups.com">recallbuzzer-support@googlegroups.com</a>';
// Public information is available without JavaScript or a guest cookie.
const origin = new URL(
  process.env.PUBLIC_ORIGIN || "https://playrecallbuzzer.com",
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
    <h2>What if my connection drops?</h2><p>The clock keeps running. Reopen the game in the same browser. If the server restarts, choose Resume daily to continue. Practice games and friend rooms end on restart. If your guess reached the server, it stays locked. Leaving via the menu forfeits a duel.</p>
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
    <form id="feedback"><label for="note">Your feedback</label><textarea id="note" maxlength="1500" rows="6" required placeholder="What happened? What did you expect? Include the game mode, browser and device."></textarea><button class="gold">Copy feedback</button><p role="status"></p></form>
    <p>Email your note to ${support}. Copying it keeps the text on your device until you send it. Leave out private details, sign-in codes and room codes.</p>`,
  ],
  data: [
    "Privacy & saved data",
    "RecallBuzzer lets you play as a guest or save a private profile with Google when sign-in is available.",
    `<h2>Playing as a guest</h2>
    <p>A cookie identifies your guest profile on this browser and domain for up to a year. Clearing cookies can remove access. Your device remembers your sound setting and whether you saw the offer to save your first Daily.</p>
    <p>We process the year you enter, clue number and answer time to calculate your score. We save your latest Daily, past Daily dates, scores and exact counts, streaks, mode statistics, recent question IDs and head-to-head records. ${temporary ? "Playtest progress is temporary." : "Scores and Daily progress survive server restarts."} We use this information to resume games, track progress and avoid repeated questions.</p>
    <h2>Optional Google sign-in</h2>
    <p>When you choose Google sign-in, Google provides a signed identity token that may contain your name, email and picture. We verify it and store only the Google account identifier from it to recognize you across devices. We do not save the token, Google name, email or picture. During private testing we check your verified Google email against a list of invited addresses. We do not request access to Gmail, Drive or contacts.</p>
    <p>Your first sign-in copies this guest profile. Later sign-ins load the existing account without merging other guest scores. A separate sign-in cookie connects this browser for up to 30 days. You can choose a private username. Signing out returns to the guest profile.</p>
    <h2>Who sees what</h2>
    <p>Your profile and username are private. In friend games the other player sees match activity, guesses, timing, scores and a code for your pairing. Live rooms and matches are temporary. You choose whether to share a scorecard.</p>
    <p>Render hosts the game and database. Cloudflare provides DNS and stores encrypted daily backups. These services may process connection details such as your IP address to operate the game. Google processes sign-in requests and handles support email through Google Groups. If you email support, the owner can see your email address and message to respond. We do not sell player data or use Google user data for advertising.</p>
    <h2>Removing a profile</h2>
    <p>We keep your profile until you delete it. Open Your stats, then Privacy &amp; saved data and Delete profile. Confirm to remove the current profile and its saved progress. A Google-linked profile and the original guest profile are separate. Deleting one leaves the other intact. An opponent keeps their own anonymous match record.</p>
    <p>Daily backups are scheduled to expire after seven days. Expiration can take additional time. For privacy questions or help with deletion, email ${support}.</p>`,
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
  ${slug ? `<meta property="og:title" content="${title} · RecallBuzzer"><meta property="og:description" content="${description}">
  <meta property="og:url" content="${origin}/${slug}"><meta property="og:type" content="website">
  <meta property="og:image" content="${origin}/assets/preview.jpg"><meta property="og:image:alt" content="RecallBuzzer trivia studio">
  <meta name="twitter:card" content="summary_large_image">` : ""}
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
