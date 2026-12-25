# PROTOTYPE, never merge: which Symbols come first, and can everyone tell them apart?

For [this ticket](https://github.com/alijohnzy/sudokusu/issues/42).

`symbols.html`: open it in a browser. It has three versions (One colour, Own colours, With 1–9), seven sets, four Sizes and five situations. It can also show the board the way colour-blind players see it. `?variant=A&set=christmas&size=9&scene=1` leads to one of them.

- `symbols.src.html` and `drawings.js` are the page and the pictures. `bun build.ts` puts them together with one board for each Size.
- `letters.json` has letters as drawings, so that they look the same on every device. `python3 letters.py` makes it from Noto Sans and Source Han Sans, which are under the Open Font License.
- `results-alike.txt`: how alike the Symbols of each set look, from `bun render.ts <folder>` and then `python3 measure.py <folder>`. 1.0 is the most similar pair of digits in Roboto, the font of Android. Every Symbol is drawn as a phone shows it, 11 px wide as a Pencil Mark, then blurred like good or weaker eyes do it, and compared at the best fit.
- `results-colours.txt`: how alike nine colours look, also for colour-blind players, from `python3 colours.py`.

These figures say how different two pictures are. They do not say how fast a person finds one, or whether it is fun.

`bun holidays.ts <folder>` draws the start page around a holiday, for [this ticket](https://github.com/alijohnzy/sudokusu/issues/54).
