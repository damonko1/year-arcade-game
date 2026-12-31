# RecallBuzzer private beta

Review of the December 31, 2026 UTC candidate on `codex/beta-readiness`, based on `1df1211`. The branch is separate from production, the dashboard and the question edits. The public game still runs the earlier build. No live player records, provider settings, design assets or scoring rules changed.

[Tester invitations and survey](docs/beta/PLAYTEST.md) · [Release and recovery checklist](docs/beta/INCIDENTS.md) · [Privacy draft](docs/beta/PRIVACY-DRAFT.md) · [Terms draft](docs/beta/TERMS-DRAFT.md)

## Completed in this branch

### Gameplay and connections

- [x] Test disconnects before and after a duel guess, lost room creation responses, delayed guesses and return after a reveal. The opponent sees when a player reconnects with a locked guess. The server still controls both clocks.
- [x] Simulate offline submission, 600 ms delayed acknowledgment, lost responses, rejection, request limits and maintenance. Recheck state before allowing another guess. Keep the typed year on a rejected attempt. Hidden tabs defer retries until visible.
- [x] Test refresh, two tabs in different rounds, cleared cookies, stale profiles, duplicate actions and an expired invite. Check that the game neither moves a stale guess forward nor assigns it to a new profile.
- [x] Check all three modes at 9,999, 10,000, 22,000, 29,999 and 30,000 ms. Compare server points with the scoring function, verify actual time after advancing and confirm the opponent's clock is independent. Existing tests check exact, near, minimum and timeout values.

### Reliability and delivery

- [x] Review per-network, guest, new-profile, login, event and room limits. Count API requests before JSON parsing. Reject malformed room lengths early and avoid creating empty profiles from late events. Room throttling still permits a status check. Production dependency audit returned no known vulnerabilities during this run.
- [x] Rehearse SQLite restart and recovery from a disposable copy. Test partial inventory, interrupted downloads, truncated archives, retries and refusal to overwrite restored data using a simulated object store. No production restore.
- [x] Measure repeat play on Node 24. After the initial load test, 12 existing guests finished 1,080 additional Practice games in five batches. Post-GC JavaScript heap measured 13.46, 12.74, 14.22, 14.56 and 14.48 MiB. Highest sampled resident memory was 210.19 MiB. This short local run cannot establish long-term memory behavior or hosted capacity.
- [x] Add Node version checks, branch CI and `npm run preflight`. Local preflight passed 50 server tests, two release tests, the existing content checks against the unchanged baseline and the browser suite. Use Node 24 with the commands in the release checklist.
- [x] Run Chromium, Firefox and WebKit flows, seven viewport sizes, keyboard and touch checks, reduced motion, share fallbacks and automated accessibility scans, including room errors. All ten additional browser tests passed. Physical devices remain a separate check.
- [x] Check startup resources and request volume. A device clock two days fast no longer causes an idle lobby poll every second. The estimated uncompressed lobby payload is 343,538 bytes with landscape art or 230,544 bytes with portrait art. The final local benchmark ran 3,243 requests from 72 guests including 15 full duels. Median latency was 7.25 ms and p95 was 45.54 ms. Existing unchanged-state polling saved about 70% of response bytes in that sample.
- [x] Improve rejected-action recovery, locked-duel status and invalid invite feedback. Correct the example code to use allowed characters and associate errors with the input.
- [x] Test all three clue report modes. Prevent copying an empty template. Clear stale copy confirmation after edits. Keep notes out of URLs and leave sending to the player.
- [x] Check 33 local pages and resources, including social metadata, the 1200 × 630 preview, icons, styles, font links and manifest. Inspect the preview visually. The independent live check passed for `1df1211e31f8`. Social network cache behavior was not tested.
- [x] Verify monitoring continuity. The latest 50 scheduled Google runs observed from 02:16 to 06:21 UTC completed at five-minute intervals. The most recent logged Healthy. Earlier test emails reached both inbox labels. Keep GitHub scheduling as a secondary check because its runs were hours apart.

### Beta materials

- [x] Prepare a solo invitation, duel invitation, short follow-up and optional survey. No invitations sent.
- [x] Document incident triage, code rollback, separate data recovery, revalidation and reopening.
- [x] Replace the temporary-memory assumptions in the earlier drafts with persistent SQLite, private Google testing, profile separation, feedback mail, monitoring and seven-day backup handling. These are review drafts only. No public policy change.

## Owner checklist

### Before inviting friends

- [ ] Try a physical iPhone and Android device. Test the keyboard, rotation, app switching, Wi-Fi to cellular, voice accessibility and native scorecard sharing. Ask one friend to play a full duel.
- [ ] Send a nonmember message to the support group. Confirm the reply displays the group address and keeps the personal inbox private.
- [ ] Confirm account recovery and a separate secure copy of the backup key. Keep recovery material out of Git. Check billing notices and optionally confirm secondary GitHub notifications.
- [ ] Review the draft notices. Decide on beta eligibility, support retention, dispute handling, outage-related streaks and whether records carry forward.
- [ ] Review the dashboard and bank independently. Approve integration, rerun the combined checks, confirm an older Daily resumes, and choose a quiet deployment window. No merge or deployment is implied by this checklist.

### Before widening access

- [ ] Guest-only beta is the recommended starting point. Before expanding sign-in, choose the browser holding the guest record to keep. First sign-in imports it once. Test that same Google account on a second browser, then sign out. Keep the original domain reachable for existing guests.
- [ ] Confirm operator details, regions, effective dates, retention and legal review. Recheck disclosures before enabling analytics, diagnostics or additional account access.
- [ ] Decide when public Daily numbering starts. Review first-week feedback and unresolved reliability issues before inviting a larger group.
