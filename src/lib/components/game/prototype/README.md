# PROTOTYPE, never merge: where do Matches live, and what do creating and waiting look like?

For [this ticket](https://github.com/alijohnzy/sudokusu/issues/67). It continues `watching.html` on the branch `prototype/match`.

Open `starting.html` in a browser. It is one file and needs no server. Everything dark blue belongs to the prototype: pick one of 22 situations, and switch between three versions of the start page, the New Match page and the Invite page. The left and right arrow keys switch the page you are on.

- **Start page**: A has a section for Matches, B one card that leads to a page of its own, C mixes them into "Continue" and "New game".
- **New Match**: A shows every setting, B a list of what is chosen, C one question and a sentence.
- **Invite**: A is a letter, B has a seat per colour, C is already the page of the Match.

**Chosen**, marked with ✓: B for the start page, B for New Match and A for the Invite. The reasons are in the ticket.

The start page is a copy of the real one from December 2026, with the real `Logo`, `Stars`, `Dialog` and `MonthlyRanking`. The other players, the time and Google are pretended in `world.svelte.ts`, and the situations are in `scenes.ts`. The Symbols are only examples.

To build it again: `bun run vite build --config src/lib/components/game/prototype/vite.config.ts`, then copy `dist/index.html` to `starting.html`.
