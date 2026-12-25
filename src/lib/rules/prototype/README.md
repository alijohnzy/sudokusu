# PROTOTYPE, never merge: is a Match fun, and how long does it take?

For [this ticket](https://github.com/alijohnzy/sudokusu/issues/43).

- `match.html`: open it in a browser. You play a Match against computer players, change any rule, and can let the computer play 200 Matches with the rules you picked. The first script holds the rules without any page code; the second one only shows them.
- `bun simulate.ts`: the same rules, played thousands of times. Takes about a minute; `bun simulate.ts stalling` runs one part.
- `results.txt`: what it printed for the first round. The box picked by the last player comes from there. The owner tried it and did not like it, so the page no longer offers it.
- `results-combos.txt`: the second round, `bun simulate.ts combos`, with combos, the Extra Move and a Score in Survival.
- `results-pad.txt`: Survival once the number pad blocks the numbers of the row, column and box ([pull request](https://github.com/alijohnzy/sudokusu/pull/61)), `bun simulate.ts pad9`. The other two files are from before that, so they show too many Mistakes.
- `bun rules.ts`: the figures behind [the final rules](https://github.com/alijohnzy/sudokusu/issues/44): when the Extra Move comes, an equal Score, the order of players, endless marking and Lives. Takes about half a minute and prints `results-rules.txt`. The page still plays the older rules: the Extra Move after 3, the same order all the time, and no limit on marks.
- `bun missing.ts`: what it brings to let the time of a Turn run out on purpose, for [this ticket](https://github.com/alijohnzy/sudokusu/issues/45). Takes about 20 seconds and prints `results-missing.txt`.

The answer: yes, it is fun, and it gets built. The ticket has the details.

The simulated players are a model, not real people. They notice certain numbers after a random time, slip in 1, 3 or 8% of their entries (strong, average, beginner), and guess or write Pencil Marks when they find nothing. Alone on a 9×9 that gives about 0.6, 1.8 and 4.1 Mistakes in 5, 7 and 11 minutes. Trust the differences between rules more than the exact minutes.

## What players see while others play

For [this ticket](https://github.com/alijohnzy/sudokusu/issues/47): `watching.html`, open it in a browser. It plays the final rules in 12 situations, such as coming back after a day, 8 players or the end, and switches between three ways to show the players (Line, Seats, Headline) and three Recaps (Film, At a glance, Step by step).

## How a new player learns it

`learning.html` answers [How does a new player learn how a Match works?](https://github.com/alijohnzy/sudokusu/issues/68) It has the Match from `watching.html` and three versions: Cards while you wait, Tips in the moment, and a Practice Match. Open it in a browser. `?variant=A`, `B` or `C` and `?scene=1` to `5` lead to one of them.

`first-match.ts` simulates when a new player first meets each rule. Its figures are in `results-first-match.txt`.
