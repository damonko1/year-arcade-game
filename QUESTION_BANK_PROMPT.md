# RecallBuzzer question bank project

I’m building RecallBuzzer in https://github.com/damonko1/year-arcade-game. Take ownership of expanding the playable English question bank to **1,000 distinct, verified sets total**, including any existing sets that pass review. This is a content and data project. Please start doing the work in this chat, including research, editing, testing, committing and pushing. Keep the game design and scoring intact.

## Working alongside the game chat

- Another chat may be working on the game. Fetch origin, inspect the working tree, then work in a separate Git worktree on `codex/question-bank` based on the latest `origin/main`. If that branch or worktree already exists, inspect and resume it. Preserve other edits. Push each tested batch to that branch. Leave merging to me.
- Read README.md, FUTURE.md, trivia.js, deck.js, server.js, public/rules.js, public/app.js and test.js first. Use Node 24+ and npm ci in your worktree. Keep the bank server-side. Never deliver answers or sources before a reveal.
- The initial bank has 38 sets. Recount it. Each item exported by trivia.js has a numeric year and a clues array of three strings. Multiple sets can share a year. deck.js keeps the five answers in each game different. Preserve that behavior, UTC Daily consistency, and exclusion of today's sets from Practice and private duels.
- Use structured data files outside public/ with stable IDs and source metadata. Keep the runtime export compatible with the game. Keep editorial notes and sources out of saved game payloads. Use a deterministic order. Flag that changing bank order or size can change the Daily draw, and plan a UTC-boundary rollout.

## What a good set feels like

This is a friendly, fast game for general trivia fans inspired by academic team. You see one written event at the start, a second after ten seconds, and a third after twenty seconds. Earlier events stay visible. You can skip ahead at the normal time and score cost. You get one guess at the exact year. No category is announced.

- Each set needs **three independent events in the same calendar year**, never three clues about one subject. Mix domains within the set. Start with a fun, specific clue a trivia fan could get, follow with a more accessible event, and finish with the most recognizable anchor. Someone who knows sports should have another way in after missing a science clue.
- Aim for one short sentence per clue in active present tense, ideally under 100 characters. Read each aloud. Make the event interesting and concrete. Avoid ambiguous “firsts”, vague decades, multi-year milestones without a specific event, answer years embedded in titles, trivial arithmetic, category labels, HTML and spoilers.
- Cover 1800 through the current UTC year. Include only events that already happened. Favor recognizable modern trivia while covering earlier periods. Mix music, sports, movies, games, internet culture, technology, science, books, art, world events and daily life. Include multiple countries and eras. Track actual distributions rather than filling quotas with obscure material.
- Years may recur. Give each set its own three events. Avoid reusing events, rewording them as new facts or permuting the same few clues. No padding. If a year lacks enough strong events, move to another year.
- Example of the intended progression from an existing 1997 set, not a new set to add
  1. IBM’s Deep Blue defeats Garry Kasparov in a chess match.
  2. The first Harry Potter novel is published in the UK.
  3. James Cameron’s Titanic opens in US theaters.

## Verification and progress

1. Audit the existing sets first. For every clue, open a trustworthy source that explicitly supports the event and year. Prefer official records, museums, institutions, reputable archives and established publications. Specify geography and the relevant milestone, such as premiere versus wide release. Save a working source URL, a short justification in your own words and an event identifier per clue. Never invent citations or count an unchecked draft as verified. Replace disputed events or leave them outside the playable bank.
2. Work in reviewable batches of roughly 20–30 sets. First reach **150 verified sets** for the launch pool, then continue toward 1,000. Do not stop after drafting a plan or a schema. Keep going while you have capacity. If the session ends early, record the precise next batch and any blockers.
3. Add validation for unique set IDs, exactly three nonempty distinct clues, valid years, duplicate events or near-identical wording, accidental answer leaks, missing references and malformed data. Flag possible issues for editorial review. Test five unique years per draw, identical Daily draws for the same date, and no Daily set in Practice or duels. Run npm test and the content checks after each batch.
4. Keep a short progress file with verified sets, verified clues, draft counts, year and topic coverage, issues, last completed batch and next steps. Report actual counts, tests and pushed commits. The final target is 1,000 playable sets and 3,000 sourced clues.
