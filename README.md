# RecallBuzzer

Guess the year shared by three events. Each game has five rounds. Clues arrive at 0, 10 and 20 seconds. Lock in once before 30 seconds. **Next clue** jumps to 20 or 10 seconds remaining, with exactly the same time and clue cost as waiting. In a duel it only advances your clock. The answer stays hidden until both players finish.

## Free playtest

[Deploy to Render](https://render.com/deploy?repo=https://github.com/damonko1/year-arcade-game) using the included free guest-only configuration. Progress is temporary. Read [the launch checklist](LAUNCH.md) first.

## Play locally

Use Node.js 24 or later.

```sh
npm ci
npm test
npm start
```

Open [localhost on port 3000](http://localhost:3000). Set `PORT` to change the port and `DB` to change the SQLite file (default `recall.sqlite`).

- **Daily Challenge** gives everyone the same five sets each UTC day. Every 200 consecutive days use all 1,000 Daily sets once. Leaving a round keeps its clock running. Complete consecutive days to build a streak.
- **Practice** draws five distinct years. Practice and private duels exclude today’s Daily sets.
- **Play a Friend** creates a private six-character code valid for ten minutes. Share the invite link to fill in the code automatically, or send the code. Joining starts a three-second countdown. Both see the same events. Guesses stay hidden until both submit or time expires. Leaving the match through the menu forfeits the duel. Test locally in a regular and a private window.

## Interruptions

Returning to the tab checks the current game on the server. The clock keeps running while disconnected. If a guess loses its reply, the browser checks whether it was saved. If the same round is open and the guess was not received, the player can submit the typed year again. Refreshing a completed game opens the results.

Friend matches show a reconnecting notice after five seconds without contact. Network loss does not immediately forfeit a match. Leaving through the menu still does. A server restart ends active duels and Practice runs. The free playtest also loses Daily progress and stats on restart.

## Scoring

Start at 1,000 points. Each second costs 5 points and each new clue costs 100. An exact guess earns all remaining points. Other guesses earn 90% of the remainder times a Gaussian based on year error. The curve widens by one year for every 12 years of historical distance, starting at four years. Round to the nearest point with a minimum of 10 per valid guess. Timeouts score zero.

## Profiles

Guests use a browser cookie. With no client ID set, Google sign-in stays hidden. To enable it, create a Google web client, register the site's JavaScript origin including the port for development, then set `GOOGLE_CLIENT_ID` on the server. Preserve the original Host header behind a proxy. First sign-in copies guest progress into the account. Returning players load their existing account, and signing out restores their separate guest profile. Account sessions last 30 days.

## Development

See [the question bank brief](QUESTION_BANK_PROMPT.md) for the expansion plan. Multiple sets can share a year. Daily, Practice and Play a Friend have independent banks. Practice and friend games draw randomly from 50 sets each. A set can recur within its own mode. Append numbered JSON batches to `bank/`, `bank-practice/` or `bank-friend/` and run `node check-bank.js` and `npm test`. See [progress](QUESTION_BANK_PROGRESS.md). Give each set a permanent ID and year with three independent events in increasing order of recognizability. Restart the server after editing assets or code. Scoring lives in `public/rules.js`.

Use a single Node process with persistent SQLite storage, HTTPS and `NODE_ENV=production` for secure cookies when hosting. Private rooms, live duels and practice games stay in memory. See [FUTURE.md](FUTURE.md) for launch checks and ideas.

The studio art was created for RecallBuzzer with image generation. The wordmark and mode symbols are original SVGs. The interface uses Jersey 15, Inter, Space Mono and Lucide.
