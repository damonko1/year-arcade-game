# RecallBuzzer playtest

## Free friend test

[Open the free Render setup](https://render.com/deploy?repo=https://github.com/damonko1/year-arcade-game)

1. Sign in or create a Render account. Choose a workspace with free hours available.
2. Review the configuration from `main`. Confirm one **Free** web service, no persistent disk, no paid database and no other paid resources. Check the workspace billing limits before approving. Cancel if a paid plan is required.
3. Wait for the health check to pass. Share the resulting HTTPS address ending in `.onrender.com`. A localhost address only works on the computer running the game.
4. For a duel, open Play a Friend, create a room and copy the invite link. Your friend opens the link and taps Join room. Room codes expire after ten minutes. Use separate browsers or devices.
5. Invite a small group first. Try two phones on different networks. Ask which clues felt ambiguous, how often players wanted another clue and whether the score felt fair.

[Render's free service](https://render.com/docs/free) sleeps after 15 minutes without traffic. Expect a cold start on the next visit. This configuration uses guest profiles and in-memory SQLite. Stats, rooms and streaks disappear when the process stops. Google sign-in is disabled. The server address is public and room codes only control access to individual duels.

The [deployment configuration](render.yaml) runs the tests before startup. Automatic redeployment is off so code pushes do not interrupt a game. Deploy the latest commit manually between playtests. Use `/healthz` to confirm the service responds.

## Local checks completed

- [x] Validated the free configuration against Render's Blueprint schema.
- [x] Tested guest profile deletion, privacy controls, a full Daily and the invite-link flow with separate browser sessions.
- [x] Tested limits on login and room requests, and the general API limit logic.
- [x] Tested a file-backed guest streak and Daily results across a restart and backup restore on temporary test data.

## Later, for saved stats

- [ ] Get budget approval before switching to paid compute and persistent storage. Configure one Node 24 instance, HTTPS and a persistent volume. Set `DB` to a file on that volume, remove `PLAYTEST` and keep `NODE_ENV=production`. A free playtest has no durable data to migrate.
- [ ] Run `npm run backup` with the same file-backed `DB`. The command writes a new SQLite copy, checks its integrity and prints its path. Use `BACKUP_DIR` to choose a private destination. Schedule off-host copies, limit retention, and test recovery on a separate instance before switching over. Never commit a backup.
- [ ] Optional Google sync requires a Google web client ID and registered JavaScript origins. Test sign-in and returning on another device. No client secret belongs in this repository or chat.
- [ ] Reach 150 verified sets, schedule the first month without repeat sets and keep an active Daily stable during content updates.
- [ ] Check midnight UTC rollover and interrupted games on real devices. Set up error monitoring and fix the biggest problems from playtesting.

See [FUTURE.md](FUTURE.md) and [the question bank brief](QUESTION_BANK_PROMPT.md).

## Daily numbering

Set `DAILY_LAUNCH_DATE` on the server to the public launch date in UTC (`YYYY-MM-DD`). Leave it unset for unnumbered playtests. The launch date is #001 and each midnight UTC adds one, even on days without players. Keep the original date across deployments.
