# SudokuSu

A small sudoku game for the browser. It works offline and can be installed on your phone or computer.

**Play it at [sudokusu.app](https://sudokusu.app)**

- Boards from 2×2 to 9×9, with short lessons for beginners to try out
- Pencil marks, statistics and dark mode
- Hints when you are stuck: a cell where only one number fits blinks after 10 seconds
- Greek, Japanese, Chinese or Korean letters, shapes and holiday pictures in place of the numbers, and a Collection of the ones you have learned
- Share a board with a friend and compare your stars and time
- Four new boards every day, with other letters or pictures each day, also without a connection. They have Leaderboards, a Monthly Ranking and a Player Level that grows with them
- Three quests every week for more XP, and pictures of animals, food, space and the sea that a higher Player Level unlocks
- Matches: take turns on one board with 1 to 7 others, at once or over several days. Your phone can tell you when it is your turn, and you can watch a Match again afterwards
- No account needed to play alone: your game is saved on your device. Sign in to have it on all of them

## Development

You need [Bun](https://bun.sh) 1.4 or newer. Node is not needed.

```sh
bun install
bun run dev
```

| Command           | What it does                          |
| ----------------- | ------------------------------------- |
| `bun run dev`     | starts the game with live reload      |
| `bun run build`   | makes the production build            |
| `bun run preview` | serves that build on port 4173        |
| `bun run backend` | runs the backend, for signing in      |
| `bun run check`   | checks the types                      |
| `bun run lint`    | checks formatting and code style      |
| `bun run test`    | runs the unit tests and browser tests |

Without the backend the game works as usual, but nobody can sign in. It runs on your computer and needs no account.

The browser tests need `bunx playwright install chromium` once.

It is built with [SvelteKit](https://svelte.dev/docs/kit), Svelte 5 and Tailwind CSS. [CLAUDE.md](CLAUDE.md) explains how the code is organised, and [GLOSSARY.md](GLOSSARY.md) defines the words we use for the game.

## License

[MIT](LICENSE)
