# RecallBuzzer

Guess the year behind three different events. Each five-round game draws from a starter bank of 38 years. Clues appear at 0, 10 and 20 seconds with no category preview. Lock in once before 30 seconds.

## Run locally

Use Node.js 24 or later.

```sh
npm ci
npm test
npm start
```

Open [localhost on port 3000](http://localhost:3000). Override the port with `PORT` or the SQLite file with `DB` (default `recall.sqlite`).

- **Daily Challenge** uses the same five years for everyone each UTC day. Returning to an unfinished game resumes the clock, including time spent away.
- **Practice** draws five random years without repeats within a game.
- **Ranked Duel** pairs two players on the same server. Try it in a regular browser window and a private window. Both players get the same events on a shared clock. Guesses stay hidden until both lock in or time expires. Ratings start at 1000 and update using Elo with K = 32. Leaving through the game menu forfeits the duel.

## Scoring

Start at 1,000 points. Each 100 ms costs one point and each new clue costs 150 more. Multiply remaining points by a Gaussian based on the error in years. The standard deviation is 10 years before 1900, 5 from 1900–1999, and 3 from 2000 onward. Round to the nearest point with a minimum of 5 for a valid guess. Timeouts score zero.

## Development

Edit `trivia.js` to add a year and three independent events in increasing order of recognizability. Restart the server after editing assets or code. Scoring lives in `public/rules.js`.

This prototype uses a single Node process. SQLite stores anonymous profiles, ratings and daily progress. Clearing the browser cookie loses access to the profile. The queue, live matches and practice runs are in memory. A public deployment needs a Node host with persistent storage. Static hosting alone cannot run the game server.

Fonts are Lilita One and Nunito via Fontsource. Interface icons are from Lucide. The buzzer and mode illustrations are original SVGs.
