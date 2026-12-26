# How easy is it to name the year?

The biggest problem was the last reveal. In the original Daily bank, 284 sets ended with an event that looked difficult to date even for a player who recognized it. The revised bank has 42 such sets. Across the pinned 200-day calendar, the number of days with at least two difficult finishes falls from 88 to five.

## Editorial review

I assessed events by subject across the three banks, then compared their positions in the original sets. The scale estimates how well an English-speaking general trivia fan could place a single event in its calendar year. A familiar name helps less if the question hinges on an award ceremony, a particular chart appearance or a title won several times. The rating is independent of how close a guess needs to be to earn points.

| Accessibility | Typical clue |
| --- | --- |
| 1–2 | Specialist record such as the year UNESCO listed a site |
| 3–4 | A familiar name with a hard-to-place milestone, such as a chart position or recurring sports result |
| 5–6 | A widely known release or event with a distinct time frame |
| 7–8 | A cultural or historical landmark strongly associated with its year |
| 9 | A common reference point such as the first Moon landing |

The initial pass used whole points. I sorted the clues, exchanged events only within the same year and mode, and compared close calls in context. I used half steps for fine distinctions and reassessed revised wording. For example, in rb-035-01, Pato Banton’s UK chart hit now comes before Schumacher’s F1 title, then the Friends premiere. In rb-028-22 the assassination of Alexander II now precedes Chester Arthur becoming US president.

| Bank | Clear rises before | At least one drop | Ties without a drop | Final clue below 5, before → after | Revised mean by reveal |
| --- | ---: | ---: | ---: | ---: | --- |
| Daily | 270 | 360 | 370 | 284 → 42 | 2.94 → 4.29 → 6.05 |
| Practice | 17 | 14 | 19 | 18 → 9 | 3.01 → 4.12 → 5.41 |
| 1v1 | 16 | 15 | 19 | 12 → 3 | 2.96 → 4.23 → 5.63 |

The baseline is the bank at 6958e91. Of 1,100 sets, 828 changed event order or membership, including 568 that exchanged events. Sorting the original groups alone would still leave 220 sets below 5 at the final reveal. The edit also revised 81 clue texts. The two new reference links point to annual North American box office tables in place of individual film pages.

## What to watch

These are subjective rankings. The averages summarize ordering and have no direct conversion to a percentage of players who will guess correctly. All sets rise on the editorial scale, but 130 have a half-point step. In particular, sports and music fans may reverse those judgments. Practice has the largest share of hard finishes, with nine in 50. Historical birth dates and the early chart records are good candidates for further playtesting.

Run `node scripts/content-report.js --review` to list hard finishes and close steps. Run `npm run bank` to validate every rating and see upcoming Daily difficulty. Keep the numeric `accessibility` field with the event when moving it. Reassess changed wording. The validator catches missing ratings, ties and reversals. It cannot judge the underlying trivia.

For a player check, use fresh post-rollout results from the owner dashboard. Separate pre-edit and post-edit dates because the same IDs persist. The dashboard aggregates exact answers per set and reveal timing per mode. Those counts cannot tell whether a specific hint helped. For a direct test, randomly show different players one, two or all three clues from the same set with equal response time. Compare exact-year accuracy and median absolute error across groups. Players who wait for clue three in normal games are already more likely to be struggling.
