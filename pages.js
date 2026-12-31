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
    "RecallBuzzer is a trivia game that you can play as a guest or, when available, with a Google-linked profile.",
    `<p><em>Last updated December 31, 2026</em></p>
    <p>We collect information to run the game, save your progress, maintain the service and understand how to improve the experience.</p>
    <p>We do not sell your personal information, use your information for targeted advertising or track you across unrelated websites.</p>

    <h2>Playing as a guest</h2>
    <p>You can play RecallBuzzer without creating a Google-linked account.</p>
    <p>We use a cookie to identify your guest profile on your browser for up to one year. This allows us to recognize your profile and restore your saved progress when you return.</p>
    <p>Clearing your cookies, changing browsers or using another device may cause you to lose access to your guest profile.</p>
    <p>Your device also remembers your sound preference and whether you have seen the invitation to save your first Daily result.</p>

    <h2>Your gameplay and saved progress</h2>
    <p>When you play, we process your guesses, answer times and clue information to calculate your scores and run the game.</p>
    <p>Depending on how you play, we may save the following information.</p>
    <ul>
      <li>Your latest Daily game and its progress.</li>
      <li>Previous Daily results and dates.</li>
      <li>Scores, personal bests and streaks.</li>
      <li>Accuracy and gameplay statistics.</li>
      <li>Recent question identifiers to help avoid repeated questions.</li>
      <li>Friend match results and head-to-head records.</li>
    </ul>
    <p>We use this information to provide your game history, resume eligible games and maintain your progress. ${temporary ? "Playtest progress is temporary." : "Scores and Daily progress survive server restarts."}</p>
    <p>Your profile and personal statistics are private.</p>

    <h2>Optional Google sign-in</h2>
    <p>When Google sign-in is available, you can use it to save your progress across devices.</p>
    <p>Google provides a signed identity token that may contain your name, email address, profile picture and Google account identifier.</p>
    <p>We verify this information and store your Google account identifier to recognize your account. We do not save your Google password, identity token, Google name, email address or profile picture in your player profile.</p>
    <p>We may check your verified email address to manage access to private testing or restricted administrative features.</p>
    <p>We do not request access to your Gmail, Google Drive, contacts or other unrelated Google services.</p>
    <p>The first time you sign in, we copy your current guest progress into your Google-linked profile. Subsequent sign-ins load your existing Google-linked profile without merging other guest progress.</p>
    <p>A separate sign-in cookie keeps you signed in for up to 30 days. You can sign out at any time.</p>
    <p>You may also choose a private username.</p>

    <h2>Gameplay analytics</h2>
    <p>When analytics are enabled, we collect gameplay statistics to understand how RecallBuzzer is used, improve questions and identify areas where the game could be improved.</p>
    <p>We measure the following activity.</p>
    <ul>
      <li>Daily active and returning players.</li>
      <li>Player retention.</li>
      <li>Games started and completed.</li>
      <li>Round progression and unfinished games.</li>
      <li>Scores and answer times.</li>
      <li>Clue usage, skipped clues and timeouts.</li>
      <li>Question difficulty and accuracy.</li>
      <li>Friend rooms, matches and forfeits.</li>
      <li>Use of score-copying and scorecard buttons.</li>
    </ul>
    <p>We store these measurements as aggregate counts and totals, grouped by date, game mode and, where relevant, question identifier.</p>
    <p>To measure returning players, we also save the most recent date on which your profile started a game.</p>
    <p>Our analytics do not record your name, email address, individual guessed years, IP address or precise location in the analytics counters.</p>
    <p>We do not use third-party advertising trackers, tracking pixels or additional analytics cookies.</p>
    <p>We do not know whether you actually sent a shared scorecard, who received it or which application you used to share it.</p>

    <h2>Playing with friends</h2>
    <p>When you play a friend match, the other player can see information needed for the match, including your guesses, timing, scores and match activity.</p>
    <p>We use a pairing code to maintain head-to-head records without displaying your account identifier or private username to your opponent.</p>
    <p>Live friend rooms and matches are temporary. Completed match statistics may remain in each player's saved profile.</p>
    <p>Only share room links or codes with people you intend to invite.</p>

    <h2>Sharing your results</h2>
    <p>You choose whether to copy or share your results.</p>
    <p>When you share information through another application or website, that service's own privacy practices apply.</p>
    <p>We do not automatically publish your results to social media.</p>

    <h2>Cookies and local storage</h2>
    <p>RecallBuzzer uses cookies and local browser storage to recognize your guest profile, keep you signed in when you choose Google sign-in, remember your sound preferences and remember certain game prompts.</p>
    <p>We do not set additional cookies for advertising or gameplay analytics.</p>
    <p>You can manage or clear cookies through your browser settings. Doing so may affect your ability to access saved progress.</p>

    <h2>Hosting and service providers</h2>
    <p>Render hosts the game and its database. Cloudflare provides domain services and stores encrypted database backups. Google provides optional sign-in and support email services.</p>
    <p>These providers may process technical information, such as your IP address and connection details, when providing their services.</p>
    <p>If you contact us by email, we receive your email address and the information you choose to include in your message.</p>
    <p>We do not sell player data or use Google account information for advertising.</p>

    <h2>How long we keep information</h2>
    <p>${temporary ? "Temporary profiles and progress are lost when the server stops." : "We keep your saved profile, game history and associated progress until you delete your profile."}</p>
    <p>We retain aggregate gameplay analytics for up to 12 months. Older analytics are automatically removed through routine maintenance.</p>
    <p>We retain the last activity date used for analytics for up to 12 months after your most recent recorded game.</p>
    <p>Deleting your profile removes the activity date associated with that profile. Previously recorded aggregate statistics may remain until their normal expiration because they are stored as combined totals.</p>
    <p>Daily database backups are encrypted and scheduled to expire after seven days. Backup expiration may take additional time to complete.</p>

    <h2>How we protect your information</h2>
    <p>We use technical and administrative safeguards to protect saved information.</p>
    <p>These include secure connections, restricted administrative access, verified sign-in and encrypted off-site backups.</p>
    <p>Access to the private analytics dashboard is restricted to the verified game owner. The dashboard displays aggregate gameplay statistics and service health information.</p>
    <p>No online service can guarantee absolute security.</p>

    <h2>Deleting your profile</h2>
    <p>You can delete your current profile from within the game.</p>
    <ol>
      <li>Open <strong>Your stats</strong>.</li>
      <li>Select <strong>Privacy &amp; saved data</strong>.</li>
      <li>Select <strong>Delete profile</strong>.</li>
      <li>Confirm your decision.</li>
    </ol>
    <p>Deleting your profile removes its saved progress and associated account information from the active game database.</p>
    <p>Your guest profile and Google-linked profile are separate. Deleting one does not automatically delete the other.</p>
    <p>An opponent may retain their own head-to-head match record.</p>
    <p>Previously created backups may temporarily retain a copy of deleted information until those backups expire.</p>
    <p>If you need help accessing or removing your information, please contact us.</p>

    <h2>Your privacy choices</h2>
    <p>You can play as a guest, sign in or sign out of a Google-linked profile, decide whether to share your results, manage cookies through your browser and delete your saved profile.</p>
    <p>Depending on where you live, you may have additional rights regarding your personal information, including rights to request access, correction or deletion, or to object to certain uses of your information.</p>
    <p>You can contact us to make a privacy-related request.</p>

    <h2>Changes to this policy</h2>
    <p>We may update this policy as RecallBuzzer develops or our data practices change.</p>
    <p>We will update the date at the top of this page when we make changes and provide additional notice where required.</p>

    <h2>Contact</h2>
    <p>If you have questions about this policy, your saved information or a privacy-related request, please contact us at ${support}.</p>`,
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
