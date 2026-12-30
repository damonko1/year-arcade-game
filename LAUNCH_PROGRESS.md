# RecallBuzzer launch progress

[Current game](https://playrecallbuzzer.com) · Persistent SQLite on Render · Manual deployments

## Release readiness

- [x] Add [scheduled checks](https://github.com/damonko1/year-arcade-game/actions/workflows/monitor.yml), storage pressure warnings, daily restore monitoring and a [recovery guide](LAUNCH.md).
- [x] Check profile changes before actions. Test duplicate and simultaneous submissions, rejoining, forfeits, rematches, UTC year changes, save failures and lost responses.
- [x] Test 72 local players with a temporary disk database. Reduce duplicate history on polls and pause background polling while the game is hidden.
- [x] Check keyboard, simulated touch, rotation, sharing fallbacks, no-spoiler text, public information pages and accessibility. Group clue reports by reference in their email subject.
- [x] Keep Google sign-in in restricted testing. Keep analytics and browser diagnostics disabled.

## Guest and account profiles

- [x] Configure an owner-only support inbox for incoming player messages. Keep the administrator’s personal email off player-facing pages.
- [x] Add per-mode stats, Daily history and private head-to-head records. Keep earlier unclassified scores in all-time totals.
- [x] Test guest import, private names, guest fallback, sign-out and account recovery with simulated Google identity responses.
- [ ] Verify Google consent and returning sign-in on two real devices.
- [x] Activate private daily encrypted R2 snapshots with a seven-day lifecycle and verify a downloaded production copy in isolation.

## Original playtest

- [x] Test and improve responsive layouts, keyboard access, screen reader support, contrast and motion.
- [x] Optimize existing artwork and fonts, caching, browser sharing and social previews.
- [x] Harden requests, sessions, limits and storage. Test recovery and backups.
- [x] Rotate Practice and Friend sets, freeze the Daily schedule and prepare content review tools.
- [x] Add operational diagnostics, fallback pages, optional metrics and a private dashboard. Keep tracking off.
- [x] Add help, scoring, privacy controls, feedback and attribution. Keep legal drafts private.
- [x] Automate cross-browser and server checks, local benchmarks, release checks and CI.
- [x] Review documentation and rehearse release verification.
- [x] Deploy once and verify the running release.

## Owner checks before a public release

- [ ] Verify delivery of GitHub Actions failure notifications and a support email round trip. Confirm off-site recovery key custody, account recovery and MFA.
- [ ] Test native iOS and Android keyboards, screen readers, share sheets, link previews and a two-device match across Wi-Fi and cellular.
- [ ] Decide whether and when to open Google sign-in after the private test.
- [ ] Review the audience, privacy, saved-data retention, optional analytics, launch date and response to disputed clues. Confirm search ownership if desired.
- [ ] Coordinate the separate content release and beta feedback. Private administration remains deferred.

## Historical release record

The entries below describe earlier playtest releases. For the current hosting and persistence settings see [the operations guide](LAUNCH.md).

### Content rotation

19 tests passed. The 200-day sequence was captured from the previous draw. Generated a separate 1,000-ID candidate and a four-week audit under ignored output. Activation needs editorial review. Look up commits with `git log --oneline -- LAUNCH_PROGRESS.md`.

### Database preparation
- [x] Versioned migration, startup integrity check, transaction guard, health probe, session cleanup, configurable inactive guest expiry and opt-in verified backup timer.
- [x] 21 tests passed including restart, backup restoration, simulated read-only failure, duplicate scoring, legacy migration and rollback. Off-site backup delivery and actual disk recovery remain owner work.

### Public site
- [x] Added metadata, icons, manifest, sitemap, ETag revalidation, font preloads, optimized existing WebP backgrounds, launch artwork and Jersey license. Legal drafts excluded from the public repository.
- [x] Help pages, offline-friendly copyable reports with set references, custom 404, maintenance mode and response headers. 22 tests passed. npm audit reported zero known vulnerabilities. Check actual share previews tomorrow.
- Previous batches [7161d8c](https://github.com/damonko1/year-arcade-game/commit/7161d8c) and [f7ccf4f](https://github.com/damonko1/year-arcade-game/commit/f7ccf4f).

### Browser and accessibility pass
- [x] Fixed rotated chevron overflow and announcement labels after the first failed run. Reduced motion, focus, tap targets, device insets, short layouts, clue announcements, visual viewport handling and scorecard text labels are in place.
- [x] Chromium at seven sizes (320×568 to 1366×768 including landscape and tablet), WebKit and Firefox at phone width. All three finished Daily, switched views, downloaded the card and reopened results. Automated axe checks covered key Chromium screens. Emulation cannot confirm real keyboards or assistive technology.
- Site and preview commit [ec5d8fd](https://github.com/damonko1/year-arcade-game/commit/ec5d8fd).

### Owner metrics and operations
- [x] Optional counters for active and returning players, retention, starts, finishes, forfeits, averages, clues, timeouts, difficulty, drop-off and sharing. No analytics or client error reports by default. Dashboard generation reads a local database with no web endpoint.
- [x] Client diagnostics send only an allowlisted kind when enabled. Reviewed server errors, guest and shared-IP budgets, dependency audit, secrets exclusions, polling and optional environment settings.
- [x] 25 tests passed, including synthetic activity and default-off behavior. Browser pass [61fe2cd](https://github.com/damonko1/year-arcade-game/commit/61fe2cd).

### Test automation
- [x] Added CI for public main and pull requests using the standard GitHub-hosted Ubuntu runner with read-only repository permissions. No automatic Render release.
- [x] Extended browser coverage to lost responses and private room invites. Local benchmark used 624 requests by 24 guests over 24 Practice games and 12 concurrent duels through the first reveal. Median 5.67 ms, 95th percentile 18.98 ms. Local timings do not predict hosting capacity.
- [x] Added npm run verify for checking a specific playtest release against two Daily runs, Practice and a full duel. Diagnostics commit [6163a8f](https://github.com/damonko1/year-arcade-game/commit/6163a8f).

### Hosted QA correction
The first Linux [CI run](https://github.com/damonko1/year-arcade-game/actions/runs/51745546975) finished the games but failed on two browser console reports about an unsupported viewport key. Removed the key. The 375×440 touch layout kept Lock in visible after advancing both clues in Chromium and WebKit. Feedback navigation and copy fallback worked. The check still fails on unexpected console errors.

### Final rehearsal
- [x] [Hosted browser and bank checks passed](https://github.com/damonko1/year-arcade-game/actions/runs/51745828852) after the viewport fix. An isolated production-mode rehearsal completed two Dailies, Practice and a five-round duel.
- [x] Local suite now covers 27 cases, including a confirmation from a different profile, expired invite replacement and 20 consecutive Practice sets with no immediate repeats. The lobby became available in 1.55 seconds in one throttled local Chromium run (390×844, 180 ms latency, 200 KB/s download, 4× CPU slowdown). Practice accepted the guess without a page error.
- [x] Updated instructions, future work, changelog and rollback plan. Private policy drafts, a data inventory and a clearly labeled synthetic dashboard preview are in the local ignored output/owner-review folder. No live player information or draft legal text is published.
- The free guest service still loses data on restart. Compare X-Recall-Release with the intended application commit on each release.

### Small-screen verification
- [x] [Hosted checks passed on 6940b47](https://github.com/damonko1/year-arcade-game/actions/runs/51746227314). An extra 320-pixel touch review caught a two-line clue number on exact reveals. Kept each number together and added a regression check.
- [x] Tested the normal animated reveal, failed clipboard fallback, card preview, feedback set ID and deletion of a synthetic local guest. Verified the four tables in the private sample dashboard.

### Verified free playtest release

- [x] [Application commit 3c51455](https://github.com/damonko1/year-arcade-game/commit/3c51455bdb6cfeb3bb2d375cb5e76f085cba122e) passed [GitHub Actions](https://github.com/damonko1/year-arcade-game/actions/runs/51746503736), including the bank checks and Chromium, Firefox and WebKit. A clean production-mode install passed 27 tests and a full gameplay rehearsal.
- [x] Deployed once from main to [RecallBuzzer](https://recallbuzzer.onrender.com) on Render Free. The build passed all 27 tests. The live health response identified release `3c51455bdb6c`. Verified the stylesheet, player script, scorecard script, portrait art and share preview against the tested files. The public canonical and preview links point to the live service.
- [x] Two fresh guests completed the same five Daily sets. Practice and a private two-player game each completed five rounds from their own pools. Both players saw matching scores after every round. The live check confirmed playtest mode with analytics and browser error reports disabled.
- The follow-up commit records this verification only. Automatic deployment remains off. The next decision is whether the public launch needs saved progress. The current link is ready for friends to test with temporary guest profiles.
