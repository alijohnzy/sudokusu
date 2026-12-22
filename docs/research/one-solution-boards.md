# Boards with exactly one solution: findings

## Short answer

- **Yes, for every Size.** Removing givens one at a time while a solver confirms a single solution worked on every board tested.
- **Time on an emulated slow phone (CPU slowed 16×):** 9×9 at today's 32 givens takes about 2 ms, 7 ms at worst. Removing as many as possible takes 13 ms (median), 226 ms at worst. The first board after opening the app took up to 77 ms. This is an estimate, not a real phone.
- **The ticket's percentages hold up.** A larger run gives 100, 28, 8, 12 and 9%.
- **Difficulty** can be graded by the solving techniques a board needs, in under 1 ms on average.

## Results

Givens are median (5th–95th percentile). Desktop times are median / p95 / max; throttled times are **mean** / p95 / max, all in ms.

| Size | Method | Givens | Desktop | 4× | 16× |
| --- | --- | --- | --- | --- | --- |
| 2×2 | all three | 1, 2, 2 | <0.01 / <0.01 / 7.6 | <0.01 / <0.01 / 2.5 | <0.1 / 0.01 / 3.7 |
| 4×4 | fewest | 4 (4–5) | 0.01 / 0.02 / 0.07 | 0.04 / 0.3 / 0.8 | 0.2 / 1.6 / 7.6 |
| | near today | 5 (5–5) | 0.01 / 0.01 / 0.07 | 0.03 / 0.1 / 0.8 | 0.1 / 0.6 / 7.7 |
| | add givens | 6 (5–8) | 0.01 / 0.01 / 0.06 | 0.02 / 0.01 / 0.7 | 0.1 / 0.01 / 3.7 |
| 6×6 | fewest | 10 (9–11) | 0.06 / 0.08 / 0.2 | 0.2 / 0.7 / 0.9 | 0.9 / 3.4 / 4.5 |
| | near today | 11 (11–11) | 0.04 / 0.06 / 0.1 | 0.1 / 0.7 / 0.9 | 0.6 / 3.1 / 11.2 |
| | add givens | 14 (12–17) | 0.02 / 0.03 / 0.09 | 0.1 / 0.6 / 1.0 | 0.3 / 2.7 / 4.2 |
| 8×8 | fewest | 19 (18–21) | 0.3 / 0.6 / 2.0 | 1.3 / 2.3 / 15.6 | 5.1 / 9.2 / 26.4 |
| | near today | 26 (26–26) | 0.08 / 0.1 / 0.1 | 0.3 / 0.8 / 1.1 | 1.2 / 3.5 / 4.9 |
| | add givens | 28 (25–33) | 0.05 / 0.1 / 0.2 | 0.2 / 0.7 / 3.6 | 0.8 / 3.4 / 5.6 |
| 9×9 | fewest | 24 (23–26) | 0.8 / 2.4 / 11.2 | 4.5 / 10.5 / 52.7 | 16.8 / 38.5 / 226 |
| | near today | 32 (32–32) | 0.1 / 0.2 / 0.4 | 0.6 / 1.0 / 3.0 | 2.2 / 4.2 / 7.1 |
| | add givens | 36 (31–41) | 0.08 / 0.2 / 1.6 | 0.4 / 0.9 / 5.4 | 1.5 / 3.7 / 15.6 |

Throttling pauses the page in slices, so throttled medians below about 1 ms are misleading; the mean is shown instead. Medians for 9×9 "fewest" are 3.6 ms (4×) and 13.3 ms (16×).

## Were the original numbers right?

Yes. I ran the game's real `SudokuGame` class outside the app and the port with the same random seed. All 10,000 boards per Size were identical, which covers box shapes, probabilities, limits and the final pass.

The port's solution counter agreed with a separately written exact-cover solver ([Knuth's Algorithm X][knuth]) on all 50,000 boards. On 2×2 and 4×4, both also matched a full listing of every grid.

| Size | Ticket (2,000) | Real code (10,000) | 95% margin |
| --- | --- | --- | --- |
| 2×2 | 100% | 100% | – |
| 4×4 | 30% | 28.1% | ±0.9 |
| 6×6 | 7% | 7.8% | ±0.5 |
| 8×8 | 12% | 12.5% | ±0.7 |
| 9×9 | 8% | 9.0% | ±0.6 |

A single solution does not remove every surprise. An entry can still break no visible rule and be wrong, but it then makes the board unsolvable, so it really is a mistake.

## Which approach fits, and how long it takes

The established method is to fill a grid, visit cells in random order, and keep a removal only if one solution remains. [QQWing][qqwing] does this (lines 373–426), as does [Simon Tatham's Solo][solo] (`solo.c`, line 3840). Berthier describes it as the [standard top-down generator][berthier].

- Removal can stop at any point and the board is still valid, so a time limit is possible.
- My check asks only whether another solution exists with a different number in the removed cell, which is enough.
- "Add givens" keeps today's board, finds a second solution, and reveals one cell where the two differ, until none is left.
- QQWing is GPL (version 2 or later) and Solo is MIT, which matters only if code is copied.

In a longer desktop run of 40,000 9×9 "fewest" boards, 99.9% finished within 7.4 ms and the slowest took 28 ms.

**First board in a fresh page** (40 pages each, 9×9, median / max):

| Method | 4× | 16× |
| --- | --- | --- |
| Fewest | 10 / 21 ms | 41 / 77 ms |
| Near today | 5 / 6 ms | 20 / 24 ms |
| Add givens | 4 / 6 ms | 14 / 26 ms |

## Givens compared with today

Today's medians are 2, 5, 11, 26 and 32.

- **Fewest:** 1, 4, 10, 19 and 24. The 9×9 mean of 24.42 matches Berthier's 24.38 for this method (Table 4).
- **Near today:** the target was reached on 99.5% of 4×4 boards, 97.7% of 6×6, and all others. The rest ended one given higher.
- **Add givens:** 2, 6, 14, 28 and 36, so somewhat fuller boards.

Today's 8×8 and 9×9 boards always show each number at least once. Removal does not guarantee that: at today's counts, 6% and 5% of boards lacked one number.

## Can difficulty be estimated cheaply?

QQWing rates a board by the hardest technique used: singles, then pairs and box/line reductions, then guessing (lines 215–222). I graded boards the same way; a second grader agreed on all 2,400 boards compared. Average cost for 9×9 was 0.03 ms on desktop and 0.35 ms at 16×.

| Boards | Singles only | Pairs or box/line | More needed |
| --- | --- | --- | --- |
| 9×9 fewest | 41% | 18% | 41% |
| 9×9 near today | 93% | 2% | 6% |
| 8×8 fewest | 69% | 10% | 21% |
| 8×8 near today | 97% | <1% | 3% |
| 6×6 fewest | 95% | <1% | 5% |
| 4×4, any | 100% | 0% | 0% |

So boards near today's counts would nearly all get the same label.

[Pelánek][pelanek] compared ratings with human solving times on 9×9 (Table 3). Solver backtracking (correlation 0.16–0.25) and number of givens (0.25–0.27) predict poorly. Technique-based ratings reach 0.68–0.87. Three coarse labels would be weaker than those detailed ratings.

## Method and limits

- **Not a real phone.** I ran Chrome's [own calibration][calib] here: about 4× matches its mid-tier target (Pixel 5) and 14–16× its low-tier one (a low-end Moto G). Chrome warns that throttling [does not copy memory speed or overheating][chrome].
- **Samples per row:** 3,000 boards for givens, all confirmed to have one solution by the independent solver. Timing used 4,000 boards (desktop), 3,000–4,000 (4×) and 1,500–2,000 (16×).
- Maximums depend on sample size; rarer, slower boards exist.
- Measured on a fast desktop with headless Chromium 160 and Node 24. Timings ran alone, on the page's main thread.
- Timings cover plain arrays, not Svelte state, drawing or saving.
- Difficulty labels were not tested with players, and the published correlations cover only 9×9.
- The generator, solver and grader are in [`board-generator.js`](./board-generator.js). The measuring scripts were not kept.

[knuth]: https://arxiv.org/abs/cs/0011047
[qqwing]: https://github.com/stephenostermiller/qqwing/blob/6048c90d84dded879e8e388c4da3da7acf0b5780/src/cpp/qqwing.cpp#L373-L426
[solo]: https://git.tartarus.org/?p=simon/puzzles.git;a=blob;f=solo.c;hb=8291b0109dbc5d67042dea5b280dbb9905466bc1
[berthier]: https://arxiv.org/abs/1111.4083
[pelanek]: https://arxiv.org/abs/1403.7373
[calib]: https://github.com/ChromeDevTools/devtools-frontend/blob/main/front_end/panels/mobile_throttling/CalibrationController.ts
[chrome]: https://developer.chrome.com/blog/devtools-grounded-real-world
