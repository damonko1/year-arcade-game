# RecallBuzzer bank

Daily through 041 • 1,000 verified sets • 3,000 verified clues • 0 saved drafts • 161 years (1800–2026). Batch 007 reached 150 for launch (8504659). Batch 041 completes Daily.

Daily clues by topic — art 34, books 165, business 35, exploration 23, film 660, games 103, heritage 89, internet 15, life 104, music 645, radio 2, science 134, sports 514, tech 95, tv 113, world 269. Run `node check-bank.js` for decades.

Practice bank through 002 • 50 verified sets • 150 clues • 40 years (1953–2023).

1v1 bank through 002 • 50 verified sets • 150 clues • 39 years (1954–2025).

Total across all modes • 1,100 verified sets • 3,300 sourced clues • 789 distinct URLs. Content checks and all 27 tests passed after the difficulty review. Practice and 1v1 draw randomly within their own banks. The same year can appear in multiple modes, but sets and clues are exclusive to one mode.

The first bank rollout is complete. The new schedule repeats every 200 days. Any 200 consecutive days on this version cover all 1,000 Daily sets once. Before expanding Daily, update the cycle length in tests and keep the total divisible by five.

001–002 reviewed all 38 legacy slots. Emma replaces Vienna, Galileo replaces Windows 95, the euro replaces Y2K and Bolt replaces the uncertain Minecraft release. Use the web software release and Shake It Off video for specific milestones. The 3,000 Daily clues cite 758 distinct URLs, including shared yearly archives and results tables. The longest clue is 99 characters. Film, music and sports account for 1,819 clues. UK charts and North American releases feature heavily.

Review found a repeated Oscars telecast and replaced it with Cousteau’s memoir. The seven shared archive dates describe different events, including Carter’s Olympic boycott announcement and the Dallas season finale on March 21, 1980. Rewrote all 544 clues in the 840 flagged pairs from c422cda. No pairs remain at the original threshold. Use `node check-bank.js --verbose` to inspect individual pairs. Automated checks cannot establish source support or independence.

All batches belong on codex/question-bank. Leave merging to the owner. The published calendar is now pinned by set ID. Stage the release ahead of midnight UTC, drain the old process before rollover and switch all traffic at 00:00 UTC before accepting new Daily games. Verify the same five questions across two fresh sessions. Avoid mid-day changes because existing Daily games persist in SQLite.

## Difficulty review

The first pass from 6958e91 to 95efc70 kept all event IDs in their original years and modes. Set IDs, answers and the published calendar are unchanged. Reordered or regrouped 828 sets and revised 81 clues. All 1,100 now increase in editorial accessibility at both steps. See [the review](QUESTION_DIFFICULTY.md) for the baseline, scale and limitations.

The [second pass](FINAL_CLUE_REVIEW.md) changed only the 54 flagged third clues from 95efc70, covering 42 Daily, nine Practice and three 1v1 sets. It replaced 53 events and clarified California statehood. All 54 have source records. All 27 tests and the bank checks passed. No final rating falls below 5. Run `node scripts/content-report.js --review` to list the 128 sets with a half-point step.

Release at a UTC boundary. The December 25 and 26, 2026 Daily sets retain their original events. If the older version stays live longer, check for moved events from intervening days before rollout. Set IDs alone cannot prevent individual clues from repeating across versions. Check post-release results for the seven revised clues rated 5 first.

## Release update

The original 200-day sequence is pinned in daily-calendar.json using permanent set IDs. Keep released IDs stable for corrections. New bank entries do not reshuffle the active game. Run `node scripts/content-report.js` to see pool balance and the next 28 dates. Run `node scripts/next-calendar.js > output/next-calendar.json` to prepare a candidate for review. Verify its coverage, recent overlap and difficulty before replacing the published calendar at a future UTC boundary. Update the cycle assertions if expanding it. Never overwrite today's calendar during a deploy.
