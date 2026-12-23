# RecallBuzzer first release

## Private playtest

The local game is ready to test. Daily, Practice and Play a Friend work as a guest. On one computer use a normal window and a private window for two independent players. Both players need to reach the same server. A localhost link only reaches the machine opening it.

### Decisions for the owner

- [ ] Choose a hosting account and spending limit, and authorize access to this repository for deployment. A provider URL is enough for the first test.
- [ ] Choose guest-only or Google sign-in for launch. Guest-only is the faster path. Add a domain later if you want one.
- [ ] Invite a few friends with different trivia backgrounds to play on their phones. Ask when they skipped, which events felt ambiguous, whether the score matched their intuition, and whether they wanted another game.
- [ ] Review a sample of new sets and decide if the clue order feels right. No need to personally write all the clues.

### Technical work for a shared test link

- [ ] Deploy one long-running Node 24 instance with HTTPS. Install with `npm ci`, run `npm test`, and launch with `npm start`. Use the host's assigned `PORT`. Set `NODE_ENV=production` and point `DB` at a file on a writable persistent volume. Preserve the original Host header.
- [ ] Verify a guest can complete Daily, refresh, close the browser, and return with the same streak. Restart the server between games and confirm the profile survives. Configure backups and restore a test copy.
- [ ] Run a duel on two phones on different networks. Check the numeric keyboard, double skips, a timeout, lock-in privacy, sound, reduced motion and the score copy button. Check what happens when a phone sleeps. Live rooms run in memory and end when the server restarts.
- [ ] If enabling Google, the owner needs access to a Google Cloud project. Register the exact web origin, set `GOOGLE_CLIENT_ID`, and test first sign-in and returning on another device. No client secret belongs in the repo or chat.

## Before promoting a public Daily

- [ ] Reach 150 reviewed sets as a first content milestone. Schedule them so a set cannot repeat during the first 30 days. Random drawing alone does not guarantee this. Keep the active Daily stable when importing a new batch.
- [ ] Verify UTC rollover, including a player who still has yesterday’s game open. Review guest cookie and account data handling, provide a way to remove data, and publish a short explanation of what is saved.
- [ ] Limit abusive room joins, sign-in attempts and excessive API traffic. Add error monitoring and test a recovery from a lost connection.
- [ ] Write down what changed after the private playtest. Fix confusing clues, scoring surprises and any launch-blocking bugs.

The full 1,000-set bank, ranked matchmaking, cosmetic rewards and global leaderboards can follow. See [FUTURE.md](FUTURE.md) and [the question bank prompt](QUESTION_BANK_PROMPT.md).
