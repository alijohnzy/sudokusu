# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

SudokuSu: an offline-capable, client-only sudoku PWA (SvelteKit 3 + Svelte 5 runes, Vite 8, Tailwind CSS v4), deployed to Vercel via `@sveltejs/adapter-vercel`. The lockfile is `bun.lock`, so install with `bun install`.

- **Node 24 is required**, pinned in `.node-version` for local use and in `engines.node` for Vercel; change both together. SvelteKit 3 needs at least 22.17 and the build crashes on Node 20. If `node -v` shows 20, run `fnm use` first.
- **`bunfig.toml` sets `install.minimumReleaseAge` to 7 days.** Bun will not install a version published less than a week ago, and `bun outdated` marks held-back versions with `*`. Keep the rule.
- TypeScript stays on 6.0.x: SvelteKit 3 accepts `^6 || ^7.1`, but typescript-eslint requires `<6.1`. `@types/node` follows the pinned Node major (24).

## Commands

```sh
bun run dev            # dev server (no service worker in dev)
bun run build          # production build (Vercel adapter)
bun run preview        # serve the build on :4173
bun run check          # svelte-check for the app, then tsc for the service worker
bun run lint           # prettier --check + eslint
bun run test           # unit tests (run once) + e2e
bun run test:unit      # vitest in watch mode
bun run test:e2e       # playwright; builds and previews on :4173 first
```

Single test file or Vitest project:

```sh
bunx vitest run src/demo.spec.ts
bunx vitest run --project server   # node environment: src/**/*.{test,spec}.ts
bunx vitest run --project client   # real Chromium: src/**/*.svelte.{test,spec}.ts
bunx playwright test e2e/demo.test.ts
```

Browser tests need `bunx playwright install chromium` once per Playwright version. `expect.requireAssertions` is on, so a unit test without an assertion fails.

`bun run lint` does not pass: most of `src/lib/components/game` was never formatted with Prettier, and ESLint reports about 20 long-standing errors. Compare against that baseline instead of expecting a clean run, and do not run `bun run format` as part of an unrelated change, since it rewrites about 24 files.

## Architecture

There is one route, `src/routes/+page.svelte`, with `ssr = false`. It renders `Sudoku.svelte`; everything else lives in `src/lib/components/game/`.

**Game state is one class instance shared through context.** `SudokuGame` (`ts/sudoku.svelte.ts`) holds the board, mistakes, time, statistics and remaining counts, and does puzzle generation, validation and persistence. `Sudoku.svelte` calls `setSudokusuContent()`; child components call `getSudokusuContent()` (`ts/index.ts`) and read the instance directly.

**`Sudoku.svelte` is the controller for UI state**: selected cell, paused, won, menu and tutorial visibility. Child components are presentational and report through callback props. Keyboard and number pad input both end in `handleNumberSelect`, which validates the entry, updates pencil marks, checks for a win and saves.

**Board size has two copies.** `size` is a bindable prop owned by `+page.svelte`, and `game.size` is the size of the loaded puzzle. An effect in `Sudoku.svelte` calls `game.reload(size)` whenever they differ, which generates a new puzzle. `reload` does nothing while `game.init` is true, meaning the saved game is still loading.

**Board model:**

- `game.sudoku` is a `SvelteMap` keyed by cell id, `size * (y - 1) + x`, with **1-based** `x` and `y`. A `selectedCell.x` of 0 means nothing is selected.
- `cell.isFixed` is true for the given numbers and also for correct entries by the player, so solved cells cannot be edited.
- An entry is compared with the stored `cell.solution`, not with the sudoku rules. Generation does not check that a puzzle has a unique solution, so a rule-abiding entry can still count as a mistake.
- The puzzle is won when every count in `remainingNumbers` is 0.
- Sizes are 2, 4, 6, 8 and 9. Box dimensions are in `GRIDSIZE`. Adding a size also means updating `GameMode` and `DEFAULT_STATISTICS` in `ts/types.ts` and the hardcoded size lists in `Sudoku.svelte`, `GameMenu.svelte`, `WinModal.svelte` and `StatisticView.svelte`.

**Persistence** is in the browser only:

- IndexedDB `sudokusuDB` (`ts/indexedDB.ts`): the game is stored under key `gameState` and the statistics under key `statistics`, both in the `gameState` store. Time is in `timeState`. The `statsState` store and its `saveStats`/`loadStats` helpers are unused. Values go through `JSON.stringify`, so the `guess` sets are converted to arrays on save and rebuilt as `SvelteSet` in `loadGame`. New object stores need a `DB_VERSION` bump.
- `localStorage`: `gamemode-size`, `sudoku-dark-mode`, `tutorial-completed`.

**Service worker** (`src/service-worker/index.ts`) precaches the build output and everything in `static/`, and uses network-first for other GET requests. Its cache name includes the app version, which `vite.config.ts` derives from the Vercel commit SHA, then the local git hash, then the `package.json` version. It has its own `tsconfig.json` because it needs worker types. It is only bundled by `bun run build`, so test changes with `bun run preview`.

**Tutorial highlights** find their target through `data-*` attributes (`data-cell`, `data-numpad`, `data-tutorial`, `data-area`) in `TutorialHighlight.svelte`, driven by the steps in `ts/tutorial.ts`. Check them when changing the markup of the grid or number pad.

**Auth and database are scaffolding, fully commented out**: `src/hooks.server.ts`, `src/lib/server/auth.ts` and `src/lib/server/db/`. The Drizzle, libSQL and Oslo packages and the `db:*` scripts (which need `DATABASE_URL`, see `.env.example`) exist only for that code.

## Configuration

- There is no `svelte.config.js`. SvelteKit 3 takes its options as arguments to `sveltekit()` in `vite.config.ts`, and `eslint.config.js` reads them back through `@sveltejs/load-config`.
- `$lib` no longer exists. Use `#lib/...`, declared under `imports` in `package.json`, and include the file extension (`#lib/components/game/Sudoku.svelte`). `$app/environment` is now `$app/env`.
- `biome.json` matches the style of the game code (no semicolons, double quotes), but Biome is not a dependency and no script runs it.
- `svelte-complete-medium.txt` is a 500 KB dump of old Svelte docs. Do not read it whole; it also predates SvelteKit 3.
