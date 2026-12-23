# RecallBuzzer ideas

Check off items as they ship. The later sections are options to revisit after playtesting.

See [LAUNCH.md](LAUNCH.md) for the first playtest and [the question bank prompt](QUESTION_BANK_PROMPT.md) for the content project.

## Before sharing the first public link

- [ ] **Expand the clue bank.** Start with a month of daily games without repeated clue sets. Five rounds a day for 30 days takes 150 sets. Track when each set last appeared.
- [x] Keep today’s five sets out of Practice and friend duels.
- [ ] **Check each event.** Save a source and a brief explanation for each answer. Specify country, release format or milestone when multiple dates could be correct. Have a second reader flag giveaways and events that share a topic.
- [ ] **Playtest the clue order.** Ask trivia fans and casual players to play the same ten rounds. Note which clue helped them. Replace first clues nobody recognizes and third clues that need specialist knowledge.
- [ ] **Check scoring against real guesses.** Compare median points by era and clue number. Try the same rounds with and without the exact-year bonus. Watch for players who consistently benefit from guessing a midpoint immediately.
- [ ] **Test phone keyboards and accessibility.** Try Safari and Android Chrome, large text, keyboard-only play and a screen reader. Confirm the Lock in button stays reachable as clues appear.
- [ ] **Set up hosting.** Use one persistent Node instance with HTTPS and a backed-up SQLite volume. Test restoring the database before inviting players. Add request limits for room joins and sign-in.
- [ ] **Verify account sync.** Configure the Google client ID and allowed origins, then test guest import, sign-out, a second device and streak rollover at midnight UTC. Document saved data and provide account deletion.
- [ ] **Test interruptions.** Try a slow connection, a locked phone, a tab refresh, duplicate tabs and a server restart during a duel. Decide how long a disconnected player can rejoin.

## First updates after launch

- [x] Let a friend open a private invitation link and tap Join room.
- [ ] Add a rematch vote so the same pair can play again without exchanging another code.
- [ ] Add a spoiler-free daily score card with the date, exact years and a challenge link. Keep correct years out of the share text.
- [ ] Let players review each round, see the score calculation and report an ambiguous clue.
- [ ] Show a daily score distribution once there are enough completed games. Display the actual sample size and explain how ties are counted.
- [ ] Add an untimed practice option for players who want to read at their own pace. Keep its scores separate.
- [ ] Compare daily completions, returning players, friend invites that turn into games and rematches. Collect only what is useful and explain it to players.

## Experiments to revisit

- [ ] **Asynchronous challenges.** Send a friend the same five rounds to play later. Hide guesses until both finish.
- [ ] **Academic team night.** Let a host run a private room for several players with a shared scoreboard.
- [ ] **Special editions.** Try a music night, a sports pack or a pre-1800 history mode while keeping the regular Daily mixed and unlabeled.
- [ ] **Personal bests.** Track longest streak, best comeback, first-clue exact guesses and progress by era.
- [ ] **Studio customization.** Offer alternate stage lighting, pixel avatars, buzzer sounds and themed podiums as cosmetic rewards.
- [ ] **Ranked play.** Revisit only when enough players are online together. Measure queue times in a limited event before opening a permanent queue. Decide how to handle disconnects, repeat opponents and unfair play.
