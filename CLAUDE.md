# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

SudokuSu: an offline-capable sudoku PWA (SvelteKit 3 + Svelte 5 runes, Vite 8, Tailwind CSS v4), deployed to Vercel via `@sveltejs/adapter-vercel`. [Convex](https://convex.dev) is behind signing in and everything online. The lockfile is `bun.lock`, so install with `bun install`.

- **Everything runs on Bun 1.4, and Node is not needed.** `run.bun` in `bunfig.toml` makes `bun run` use Bun even for tools that ask for Node. `bunx` ignores that setting, so write `bun run <tool>` or `bunx --bun <tool>`. On Vercel, `runtime` in `vite.config.ts` sets the Bun version of the server function, and `vercel.json` the one that builds. Keep the build on 1.4 or newer: Vercel's own Bun, 1.3.14 in December 2026, crashes while running Vite.
- **Every build on Vercel costs a full minute**, however short it is. So `vercel.json` skips it when only `.md` files changed since the last one, and for branches that start with `research/`, `prototype/` or `matches/`.
- **`bunfig.toml` sets `install.minimumReleaseAge` to 7 days.** Bun will not install a version published less than a week ago, and `bun outdated` marks held-back versions with `*`. Keep the rule.
- TypeScript stays on 6.0.x: SvelteKit 3 accepts `^6 || ^7.1`, but typescript-eslint requires `<6.1`. `@types/node` is only there for the types of the `node:` modules, which Bun also provides.

## Commands

```sh
bun run dev            # dev server (no service worker in dev)
bun run build          # production build (Vercel adapter)
bun run preview        # serve the build on :4173
bun run backend        # Convex on this computer only, see below
bun run check          # svelte-check for the app, then tsc for the service worker
bun run lint           # prettier --check + eslint
bun run test           # unit tests (run once) + e2e
bun run test:unit      # vitest in watch mode
bun run test:e2e       # playwright; starts the backend, builds, and previews on :4173 and :4174
```

Single test file or Vitest project:

```sh
bun run vitest run src/lib/rules/board.spec.ts
bun run vitest run --project server   # node environment: src/**/*.{test,spec}.ts
bun run vitest run --project client   # real Chromium: src/**/*.svelte.{test,spec}.ts
bun run playwright test e2e/clock.test.ts
```

Playwright has two projects: `alone` is the game without a backend, and `online` has one, like the live site (`e2e/online/`). Stop your own `bun run backend` before testing, because both use port 3210.

`e2e/player.ts` has the steps that the browser tests share, like starting and finishing a game.

Browser tests need `bunx playwright install chromium` once per Playwright version. `expect.requireAssertions` is on, so a unit test without an assertion fails.

`bun run lint` passes, so keep it that way: run `bun run format` before committing.

## Architecture

There are twelve routes for the game, all with `ssr = false`. Everything they show lives in `src/lib/components/game/`, except the rules.

- `/` renders `StartPage.svelte`.
- `/play` renders `Sudoku.svelte` with the normal game, and goes to `/` when there is none.
- `/classic/[size]/[[symbols]]/[board]` and `/daily/[day]/[size]` are Levels. They render `LevelPage.svelte`, and `Sudoku.svelte` once the Attempt is started.
- `/ranking` renders `RankingPage.svelte`, and does not exist without a backend.
- `/player-level` renders `PlayerLevelPage.svelte`, and does not exist without a backend.
- `/collection` renders `CollectionPage.svelte`.
- `/match` renders `MatchesPage.svelte`, `/match/new` renders `NewMatch.svelte`, and `/match/[code]` renders `MatchPage.svelte`. They do not exist without a backend, nor before the owner opens Matches.
- `/match/finished` renders `FinishedMatches.svelte`, and `/match/players` renders `PlayedWith.svelte`. They only exist once the owner has opened the extras too.
- Change pages with `travel()` (`utils/travel.ts`). It lets the element with `view-transition-name: game` grow or shrink into the one on the other page, and lets taps through meanwhile.
- The clock starts when a player opens `/play` from the start page, and stays paused after a reload, the Back button, or sharing.

**The rules of the game are plain functions in `src/lib/rules/`**: making and checking boards, the links of Levels, Symbols and holidays, Stars, Nicknames, what a Result has to be like, and how Results are ranked. They know nothing about screens, storage or Svelte, because the server will use them too. Their tests run in Bun without a browser. The words come from `GLOSSARY.md`.

**`Player` has everything on the device, `SudokuGame` has one board.** Both are classes in `ts/`, shared through context (`ts/index.ts`).

- `Player` (`ts/player.svelte.ts`) has the normal game, the started Levels, the Results, statistics, playing time and settings. `+layout.svelte` makes the only one. While `player.isLoading` is true, nothing is known yet.
- `SudokuGame` (`ts/sudoku.svelte.ts`) has the board, Mistakes, time and clock, and enters numbers. Each page chooses its game with `setSudokusuContent()`, and the components read it with `getSudokusuContent()`. `game.size` is 0 when there is no game, and `game.path` is null for a normal game.
- `player.save(game)` saves a game with everything that counts over all games, and tells the other tabs. They load again before a player can go on in them, because saving their old copy would undo what happened here.

**Levels** (`src/lib/rules/level.ts`, `e2e/levels.test.ts`)

- The link holds the whole board, so nothing is stored on a server and the same board is always the same Level. **Links never change their format**: old messages have to open forever. A new format gets a new version number next to the old one.
- Anyone can write a link, so `readLevel` refuses damaged and unfair ones.
- Sharing turns a normal game into a started Level (`player.share`), or adds a Result when it is finished. Without that, opening the own link would give a second Attempt.
- The first Result stays for good. A Replay (`game.isReplay`) is never saved and changes no statistics.
- `src/hooks.server.ts` adds the preview for chats, with a picture per Size from `static/preview/`. It never shows the board. Every Match has the same preview, because chats keep old ones.

**Symbols** (`rules/symbols.ts`, `symbols/drawings.ts`, `e2e/symbols.test.ts`) take the place of the numbers on the screen. Everything else goes on with 1 to 9: the board, the keys, links and saved games.

- `game.symbols` is the word of a set, or null for numbers. Where something is saved or sent without one, it means numbers.
- **Every new board draws other letters or pictures** (`drawSymbols`). The word then has their places in the `alphabet` of the set too, such as `greek-0369`, and `setOf` says which set it is. `twins` look almost the same, so a board never has two of them. Older boards have only the word, and show the nine `signs`.
- Saved games and the settings of a Match have the `letters` apart from the set (`splitSymbols`, `joinSymbols`), because older versions of the game read them too. The backend draws them for a Match.
- **The word of a set, the order of its signs and the order of its alphabet never change**, because links hold them. New letters and pictures go at the end. The drawings may change.
- The keys say how to read a letter (`readingOf`). A set of letters needs `areLetters` for that. Chinese ones are words, so the keys and the Collection say what they mean too (`meanings`, `meaningOf`).
- The word `japanese` stands for hiragana, because it was there before katakana.
- `Sign.svelte` shows a number or its picture. Use it wherever a number of the board is on the screen, with `nameOf` for screen readers, because the pictures say nothing to them.
- Pictures have colours of their own, with others for dark mode, and letters have the colour of the text. A wrong one is red, with the line behind it. In a Match, a corner of the cell has the colour of the player who entered the picture (`isColourful`).
- They are part of the address (`/classic/9x9/greek/<board>`), so the same board in other Symbols is another Level with its own Leaderboard. Statistics have an entry of their own too, such as `greek-9` (`STATISTICS_KEYS`).
- The start page remembers the choice for new games (`utils/chosenSymbols.svelte.ts`). A new game from the finish screen or after a reset keeps the Symbols of the old one. 2×2 always has numbers.
- **Some pictures need a Player Level** (`playerLevel` of a set, `playerLevelFor`, `UnlockList.svelte`). `chosenSymbols.isUnlocked` says whether a player can begin games and Matches with them. Everything else works without: links, Matches of others and the Collection. Only the game looks at it, not the backend, because these pictures make nobody faster. Never ask for one where everyone had a set before. A site without a backend does not offer them (`OFFERED_SETS`).
- Newer sets have a file of their own in `symbols/`. A picture has to be clear as a Pencil Mark, in dark mode and in one colour, where everything `isCut` is a hole. Parts that overlap in one path have to go around in the same direction, or there is a hole too.
- `rules/holidays.ts` says when the start page suggests a set, by the date of the device, and on which days the Daily Levels have its pictures. For a new holiday, add a set, its drawings and an entry there. Chinese New Year has another date every year, by the Hong Kong Observatory. The list ends in 2035, and browsers are one day off in some years.

**The Collection** (`CollectionPage.svelte`, `CollectionList.svelte`, `e2e/collection.test.ts`) has every letter and picture that was on the screen in a game or a Match, with how often the player placed it.

- It is part of the statistics (`statistics.collection`), so it goes to the account and to other devices with them. Each one has its set and place as a name, such as `greek-3` (`signOf`, `SIGNS`), and 0 means that the player has only seen it.
- What a Combo opens, a Mistake and a Replay do not count.
- A Match counts on the device where the player enters the number (`onPlaced`), and the account gets it when they leave its page.
- The list is in the order of how often the player placed them, with the unknown ones at the end, so their place says nothing about them either.
- The page never says which ones are still missing, not even to a screen reader. The fog (`Fog.svelte`) is one small picture that does not move.

**The game owns the clock**, and it runs exactly while `game.isPaused` is false. Only `resume()`, `pause()` and `togglePause()` change that.

- It measures real time with `performance.now()`, so a slow page or a changed device date makes no difference. Never use `Date.now()` for playing time. Times are in seconds, exact to the millisecond; a finished time is cut to tenths.
- It pauses by itself when the page is hidden, after `autoPause` seconds without input, and after the device slept. Every pause saves at once.
- While it is stopped, `SudokuGrid.svelte` shows no numbers, unless the board is finished. Anything new that shows the board must follow this rule.
- Do not stop the clock in the cleanup of an effect: Svelte hands out old values there, so the time since the last update would be lost.

**`Sudoku.svelte` is the controller for UI state**: selected cell, won and tutorial visibility. Child components are presentational and report through callback props. `SudokuGrid.svelte` and `NumberPad.svelte` know no game, because a Match uses them too: they get cells (`ShownCell`) and numbers, and only show them. Keyboard and number pad input both end in `handleNumberSelect`, which toggles a pencil mark or calls `game.enterNumber`, then checks for a win and saves.

**Board model:**

- `game.sudoku` is a `SvelteMap` keyed by cell id, `size * (y - 1) + x`, with **1-based** `x` and `y`. The map only notices cells that come and go, so each cell is `$state` itself: add cells with `addCell`. `selectedCell` in `Sudoku.svelte` is one of these cells or null.
- `cell.isFixed` is true for the given numbers and also for correct entries by the player, so solved cells cannot be edited. `cell.isGiven` is true only for the Givens, and missing in games saved before December 2026.
- Every new board has exactly one solution, so an entry is simply compared with the stored `cell.solution`. Entering the number already showing is not another Mistake.
- A double tap on a cell changes to Pencil Marks and back. `SudokuGrid.svelte` finds it by itself, because phones send `dblclick` for quick taps on two cells too.
- A correct number takes its Pencil Marks away in its row, column and box. A Match does the same in `rules/match.ts`.
- The number pad blocks what `getUsedNumbers` finds in the row, column and box. A Mistake in another cell blocks nothing, because its number may belong here. A physical keyboard enters only what the number pad offers. It works wherever the last click was, and leaves shortcuts such as Ctrl+R to the browser.
- The puzzle is won when every count in `remainingNumbers` is 0.
- **Combos** (`rules/combo.ts`, `e2e/combos.test.ts`): from 6×6 up, a correct number opens the last empty cell of its row, column or box, and that one can open the next. They are always on, because everybody on a Leaderboard has to play the same game.
  - `enterNumber` changes the whole board at once and returns every solved cell in order. Only the look comes one after the other (`utils/glow.ts`), so it can be saved and played on at any moment, and the next tap or key shows the rest.
  - A Result can be faster than one number at a time, so `shortestTime` counts on `mostOpened`.
- **Hints** (`game.hint`, `e2e/hints.test.ts`): after 10 seconds without a tap or key, the first cell blinks for which `getUsedNumbers` leaves one number. It is only one, because more would solve too much at once, and the same one until it is filled. So they show nothing that the number pad does not say after a tap on the cell, and they are always on, like Combos. There are none while the clock is stopped. In a Match, its Creator decides.
- Sizes are 2, 4, 6, 8 and 9. Adding a size means updating `Size`, `SIZES`, `BOX` and `GIVENS` in `src/lib/rules/board.ts` and `DEFAULT_STATISTICS` in `ts/types.ts`, and a picture in `static/preview/`.

**Persistence** is in the browser only:

- IndexedDB `sudokusuDB` (`ts/indexedDB.ts`): the game is stored under key `gameState` and the statistics under key `statistics`, both in the `gameState` store. Its time is in `timeState`, together with the playing time of all games. Started Levels are under `started:<path>`, with their time, and Results under `result:<path>`. What the device knows about the account is under `account`, and the boards of Daily Levels are under `board:<path>`, with their Symbols under `symbols:<path>`. `changeSaved` changes everything except Levels in one step. The `statsState` store is unused. One connection stays open, and every save commits at once: a save made while the page closes is lost if it has to open the database first. For the same reason, save what belongs together with one call of `save`, because a closing page may lose the second one. Values go through `JSON.stringify`, so the `guess` sets are converted to arrays on save and rebuilt as `SvelteSet` in `load`. A new object store needs a higher `DB_VERSION`, and then older versions of the game cannot open the database any more.
- `localStorage`: `gamemode-size`, `tutorial-completed`, `whats-new`, `effects` when the player turned them off, `symbols`, `symbols-tried` (the season in which the player last took a suggestion), `pictures-tried` (the highest Player Level whose pictures they have picked), `daily-numbers` when the player wants numbers on Daily Levels, `match-settings` and `match-colour` with what the player chose for the last Match, `has-matches` once the backend has said that there are Matches, `match-tips` with the tips that this device has shown, `collection-shown` with the letters and pictures that have come out of the fog here, `collection-view` with how the player likes that list, `notifications` with the address of this device while they are on, `no-notifications` once the player does not want to be asked again, and `theme` only when the player picked other colours than the device. `sudoku-dark-mode` from older versions means nothing, because the button never worked then.

**Service worker** (`src/service-worker/index.ts`) makes the game open without a connection after one visit.

- At install it saves the start page, About, Privacy and the files the game needs, about 0.3 MB. It saves nothing later, so the saved page always fits its files and answers about players never end up on the device. A new file in `static/` that the game needs offline must be added to `FILES`.
- Pages come from the server first. The saved start page opens instead when the server is out of reach, answers with an error of its own (500 and up), or stays silent for 4 seconds. It opens at any address except those of About and Privacy, which is why `paths.relative` is `false` in `vite.config.ts`. An address that the saved version does not know shows `+error.svelte`, so a new route opens offline only once its version is saved.
- **A page repairs itself when one of its files never arrives.** Otherwise it stays empty for good, which happened right after an update, because only then files come from the server. A script in `src/app.html` counts what arrives until `+layout.svelte` says `game-started`. After 5 quiet seconds it opens the page again, and the service worker answers with the saved one. It does so three times at most, and a slow connection does not count as quiet.
- A new version waits until every tab with the old one is closed. Do not add `skipWaiting`: it would delete files that an open page may still ask for.
- The cache name includes the app version, which `vite.config.ts` derives from the Vercel commit SHA, then the local git hash, then the `package.json` version.
- `notifications.ts` shows what the backend sends for Matches, see Notifications. The backend can use every option that `showNotification` knows, without a new version.
- It has its own `tsconfig.json` because it needs worker types. It is only bundled by `bun run build`, so test changes with `bun run preview`; `e2e/offline.test.ts` covers it.

**Moving from the old address** (`src/lib/moving.ts`, `e2e/moving.test.ts`). The game moved from `sudokusu.vercel.app` to `sudokusu.app`. The same build serves both and looks at the address to know what to do.

- `src/hooks.client.ts` runs before the game loads. At the old address it goes on to the new one, with everything saved behind the `#` of the link. When the new address is out of reach, the game opens at the old one as usual.
- Every device has a fixed id at the old address (`move-id` in `localStorage`). The new address remembers what each id already sent (key `received` in the `gameState` store) and only adds the difference, so opening the old address again is harmless.
- A game installed from the old address shows `MovedWindow.svelte`. Apple keeps the data of installed games apart from the browser, so there the player copies the link and pastes it in the new one.
- Links come from anywhere, so `unpack` must refuse what the game cannot open.
- Levels do not move, so nothing can be shared at the old address.
- Keep `static/reachable.svg`: the old address loads it to see whether the new one works. Its name must not be one that older versions had, because their service worker answers those from its own cache.
- `gamemode-size` has to match the size of the saved game. Versions from before the start page, which a device may still have in its cache, replace the board when it differs. This version only uses it to recognise a returning player.

**What's new** (`WhatsNew.svelte`) opens once per release, over the start page, for players who were here before. Someone new never sees it. For the next release, add a list at the end of `RELEASES` in `src/lib/news.ts`. Players see every list they have not read, so never remove one. The list about playing online is empty on a site without a backend.

**The backend** (`src/convex/`) runs on Convex. Its versions change fast, so read `node_modules/convex/docs/what-to-use-when.md` before writing for it.

- `bun run backend` runs it on this computer with test players, and needs no account. The data is in `.convex/`, which you can delete when it no longer fits the schema, and the address goes to `.env.local`, where `bun run dev` finds it. `src/convex/_generated/` is written by Convex and belongs in git.
- **The game has a backend only when `PUBLIC_CONVEX_URL` is set**, which is read when the site is served. Vercel sets it for the live site only, so a preview of a branch has none. To take everything online away again, remove it there and deploy a new commit: the service worker keeps the start page of a version as it was. When the backend moves, the privacy page has to name the new place of the servers. About, Privacy and What's new say more on a site with a backend.
- `src/convex/convex.config.ts` lists the settings that the backend itself needs.
- **The live backend** is on Convex's cloud in Ireland until it moves to the owner's server. `bun run deploy:backend` updates it. Vercel does that before it builds the live site, because only there `CONVEX_DEPLOY_KEY` is set. So a change to the backend has to work with the site from before it too.
- **A copy of everything in the live backend** is made once a day by `scripts/backup.ts`, on a computer of the owner and with a copy of the script there. It needs a deploy key that can make backups. Without a new copy for a day, that computer says so.
  - To go back to a copy: `bun run convex import --replace-all <file> --deployment <name>`. Everything since the copy is lost. The settings of the backend are not in it, and players who deleted their account since then have to be deleted again.
- **Test players** (`testPlayers.ts`) sign in with any name and no password. They only work while `TEST_PLAYERS` is `yes`, and `deploy:backend` leaves that file out of the live backend.
- `limits.ts` has everything that can be done only so often.
- **An account that nobody has used for three years is removed** (`removeUnused`). The game calls `visit` when a signed-in player opens it. Only the month is saved, and it counts once it is over.
- Its tests (`src/convex/*.spec.ts`) use `convex-test`, which knows no HTTP routes.

**Signing in** (`src/lib/account.svelte.ts`, `AccountWindow.svelte`). `account` is null without a backend and at the old address.

- Playing never waits for it. The Convex client (`src/lib/backend.ts`) is loaded only by `account`, when somebody signs in, is signed in or looks at a Leaderboard, so import it nowhere else.
- Google sends players back to `/oauth/google/callback` of the game, which passes them on to the backend (`PUBLIC_CONVEX_SITE_URL`). So Google can show the name of the game. The backend has to know this: its own `CONVEX_SITE_URL` is `https://sudokusu.app`, set with `update_canonical_url` of Convex's deployment API.
- Google is asked for the account number only. The package would ask for the name, email and photo too.
- The sign-in is saved in `localStorage` under a fixed name. Changing the name signs everybody out.
- Without a connection a player stays signed in. Convex gives up for good when renewing fails once, so `#fetchToken` never fails and keeps trying.

**Nicknames** (`rules/nickname.ts`, `NicknameForm.svelte`). `players.nickname` in the backend has three states: missing until the player chooses, `null` for a hidden player, or the name. The game asks for as long as it is missing.

- Every public list must leave out players without a Nickname, and look the name up when it is shown.
- The backend alone decides whether a Nickname is possible: the rules, the blocked words (`blockedWords.ts`), one player per `nicknameKey`, and 5 changes a day (`limits.ts`). Hiding is never limited.
- Save a Nickname only with `saveNickname`, which keeps `nicknameKey` right.
- The owner renames, hides and deletes players with the functions in `owner.ts`, such as `bun run convex run owner:hide '{"nickname":"…"}'`. Everything a player gets in the backend has to go in `removePlayer`.

**Syncing** (`ts/sync.svelte.ts`, `src/convex/sync.ts`). `+layout.svelte` connects it to the sign-in. Everything is saved on the device first, and works the same without an account.

- What has to be sent is found by comparing, not kept in a list: a Result without `isSent`, a started Level whose `sentTime` is not its time, and statistics that differ from the copy in `sync.account`. So a save that fails or a closed page loses nothing.
- It never runs while a clock runs. Every pause and every finish calls `Player.save`, which starts it.
- Each device counts its own statistics under a name that it makes up at sign-in. `player.statistics` are the ones of this device, and screens show `player.totals`.
- For a started Level, the place with more playing time wins. The first Result that reaches the backend counts, with at least the time and Mistakes of the place in the account. `note` on a Result says when it is not what the player played.
- **The device has one set of games.** Signed-out games join the first account that signs in. Signing out removes them (`Player.clear`), and so does somebody else signing in. A sign-in that ends by itself keeps them, except when the account was deleted (`deletedPlayers`). When it was removed because nobody used it, the games on the device join the next account that signs in.
- What arrives from the account is saved with `saveForAccount` and not announced to the other tabs: they get it themselves.
- Leave rows that are already in the backend readable: devices with an older version of the game keep sending to it.

**Leaderboards** (`Leaderboard.svelte`, `src/convex/leaderboards.ts`) are on the page of a Level and on its finish screen, and only there while there is a backend. They are live for as long as they are on the screen, with `Live` (`utils/live.svelte.ts`): `account.follow` gives visitors a connection too, which closes afterwards.

- **Only `leaderboards.ts` writes to `results`.** The place of a player and the number of players come from the aggregate component, which has to change in the same step as the Result. Never change or delete a row by hand in the dashboard, and use `owner:removeResult` for one that cannot be real.
- Finishes at the very same moment get in each other's way there. Convex tries such a save again by itself, and when it gives up, the game sends it again later. If this ever happens often, the README of `@convex-dev/aggregate` describes "queued writes".
- Each Result stores its `ranking`, a list of numbers with the lowest first. One index sorts by it, so another Game Mode only needs numbers of its own.
- `isPublic` says whether the player has a Nickname. Hiding, showing and deleting a player go through 100 Results at a time. The list looks up every Nickname, so a hidden player is gone from it at once, and the numbers follow.
- Hidden and signed-out players see their own row with `nickname: null`, which the game marks as only visible to them. The device sends its own Result along for as long as the account does not have it.
- It has to say when it cannot be reached, because an empty Leaderboard means that nobody has finished the Level.

**Daily Levels** (`src/convex/daily.ts`, `src/lib/rules/daily.ts`, `ts/daily.svelte.ts`, `DailyLevels.svelte`) are four boards a day, one for every Size except 2×2, and only there while there is a backend.

- A day goes from midnight to midnight UTC. A Result counts when it reaches the backend before the end, by the clock of the backend. Afterwards the Leaderboard is final and the board can only be played for fun, which works like a Replay.
- **The board comes from the day and the Size** (`dailyGivens` in the rules), so a device without a connection makes the same one as the backend. It must never give another board, because a device can have an old version of the game. That includes `makeBoard`, `solve`, `shuffle` and `randomFrom`: `daily.spec.ts` has a hash of 400 days that fails then. The boards from before 27 December 2026 were made by chance, and only the backend has them.
- Anybody could work out the board of a later day. We accept that, because a player could always look at today's board signed out first. The game itself only opens a Level once its day has begun: the backend says so, or the clock of the device when there is no connection.
- The clock of a device can be ahead, so a Result can come before its day. It waits on the device, or in the answer of the backend (`isYetToBegin`), until that day.
- Days are text like 2026-12-24 and always UTC, from `dayOf`. Do not use Temporal in the game yet: in December 2026, a quarter of all browsers did not know it, with nearly every iPhone among them. The tests use it to check the days in many time zones.
- The address, `/daily/2026-12-24/9x9`, does not hold the board. So `levelAt` knows only shared Levels, and `findLevel` finds any Level, in the game and in the backend. The boards of a day are kept under `board:<path>` on the device before anybody can tap them. What the backend answers replaces what the device made.
- `keepUp` makes the boards for a week ahead and opens the ones of today. It runs at midnight and every hour, and running it again changes nothing. Queries never read the clock: they go by `isOpen`, because Convex would keep giving the old answer.
- **All four have the Symbols of the day** (`dailySymbols` in `rules/holidays.ts`): the ones of the holiday for its whole season (`seasonOn`), or else the next of `DAILY_SETS`. A bigger board has every letter or picture of the smaller ones, so that players meet them again. `keepUp` notes them when it makes the board, or later as long as its day has not started, and what the backend says counts. So other than the board, they may change with a version. Boards from before 27 December 2026 can have none. Pages from before there were Symbols ask `daily.board`, which answers with the Givens alone, and show numbers.
- **A player can have numbers instead, for half the XP** (`xpFor`). They choose on the page of the Level, where `chosenSymbols.wantsNumbers` remembers it, or in the pause window (`game.switchSymbols`). `game.withNumbers` becomes true once the clock runs with numbers, and stays true, because nobody may solve a board in numbers and take the XP for the Symbols. It goes to the account with the place and the Result. Points and the Leaderboard are the same for both.
- A started Daily Level goes away after 30 days, on the device and in the account. Results stay.
- The start page asks for the numbers when it opens, and is not live. `account.ask` asks one question and gives up after 5 seconds. `utils/keepAsking.svelte.ts` says when to ask again, for example when a Result has arrived in the account.
- `utils/day.svelte.ts` has everything on the screen that depends on the time of day.

**The Monthly Ranking** (`MonthlyRanking.svelte`, `RankingPage.svelte`, `src/convex/monthlyRanking.ts`, `src/lib/rules/points.ts`) adds up the Points of all Daily Levels in a calendar month, by UTC. The start page shows the first three.

- `monthlyPoints` has one row for each player and month. `addResult` and `removeResult` in `leaderboards.ts` change it in the same step as the Result, so nothing else may write there.
- Shared Levels never earn Points, because anyone could make endless boards and solve them signed out first.
- A month is over when the boards of the next one open, so its ranking is final. The Streak only shows for this month, because it goes on.
- It looks like a Leaderboard: both use `RankedList.svelte` for the rows and `JoinList.svelte` for the way onto the list.

**The Player Level** (`PlayerLevelPage.svelte`, `src/convex/xp.ts`, `src/lib/rules/xp.ts`) grows with the XP that a signed-in player gets for Daily Levels, for the first one of every day of a Streak, and for Quests.

- `players.xp` is the only number that is saved. The Player Level is worked out from it, so another formula changes everyone's at once. It must never go down for a player.
- `changeXp` runs in the same step as the Result comes or goes, and before that. The XP for a Streak stays when a Result is removed.
- Players from before there was any XP have none saved. `keepUp` counts them from their Results, 20 at a time.
- The answer to a saved Result says what it `earned`, for the finish screen. The device keeps the XP in `localStorage` like the Nickname.
- `PlayerBadge.svelte` shows the Player Level next to a Nickname, wherever the backend sends one. Hidden players have none. A running Match does not show it, because its names are short of room.

**Quests** (`src/lib/rules/quests.ts`, `src/convex/quests.ts`, `ts/progress.svelte.ts`, `QuestList.svelte`) are new every Monday, by UTC. `questsOf` finds them from the week alone, so they are stored nowhere.

- **Changing the lists in `quests.ts` changes the running week too**, and the id of a Quest stays the same forever, because the backend remembers which ones a player has finished.
- `checkQuests` gives the XP. It has to run after everything that can count is saved: a Daily Level, new statistics, and the end of a Match that a player has seen. A Quest that is done stays done.
- What a player did on Daily Levels comes from the Results. Everything else is counted in the table `quests`, with one row for each player that starts again every week. The game says these counts itself, so nothing but Quests may depend on them.
- `player.progress` is live while a player is signed in. Its `news` has what the player has finished or unlocked and not been told yet. `ProgressNews.svelte` shows it over the end of a game, where nothing may move for it.

**Matches** (`src/lib/rules/match.ts`) follow [the spec](https://github.com/alijohnzy/sudokusu/issues/78), which opened them in three parts.

- Only the server calls `play`, because only it knows the solution. It answers with a `Step`, which says everything that happened and is saved. `after` adds a Step to a Match, and is all that a device needs.
- So a device never knows why something happened, only what. Keep it that way: a running Match keeps the rules it started with, also when they change.
- Players are numbers in the order in which they joined, never accounts. Only the list `players` of a Match says who they are, so a deleted account only has to go from there.
- `matchSettings.ts` in the rules has everything that a Creator can choose. A new kind of Match is an entry in `KINDS`, and its own rule in `match.ts`. A new setting has to be optional, because Matches from before, and devices with an older version of the game, do not have it.
- **In the backend**, `matches.ts` has everything before the start and after the end, and `turns.ts` the playing. `matches` holds what rarely changes, and `matchGames` what every Turn changes. Keep them apart: a page asks again for everything that shares a row with a change, and every answer counts as a call.
- **Secrets have tables of their own**: `matchSolutions`, which no query may read, and `matchMarks`, only for their player.
- A timer ends each Turn (`turns.timeUp`). A Turn can take days, so its name and arguments have to stay. When it runs much too late, the backend was away, and the Turn starts again. `matches.keepUp` runs every 5 minutes, for Turns whose timer got lost and for everything that goes away after a while.
- **The owner's switch** (`matchSwitch.ts`): `bun run convex run owner:setMatches '{"state":"paused"}'`, or `open`, `no new` and `closed`. It is closed until somebody opens it, but open for test players. `'{"hasExtras":true}'` opens the extras, which work the same way. `owner:closeMatch` ends one that is broken.
- **Matches stop before the free plan of Convex is used up.** Its tightest limit is 1 GB of database traffic a month for everything online, reads and writes together. So every Match that starts adds an estimate, and nobody can start one after 600 MB (`mostTraffic` of the switch). A Turn moves the whole board to everyone, so think about bytes before you store or read more in it.
- **The page of a Match** (`MatchPage.svelte`, `ts/match.svelte.ts`) is the Invite, the running Match and its end. `LiveMatch` has what the backend says about it, and what a player does before the start.
- **What a player taps before the start** (Join, Start) stays in one place on the Invite, however many others join. In a group, everybody taps at the same moment, and a tap on a button that moves away gets lost.
- **The board of a running Match** (`RunningMatch.svelte`, `ts/matchGame.svelte.ts`, `e2e/online/match.test.ts`). `MatchGame` turns what the backend says into what the board shows, and has what the player prepares. A move can be prepared while others play, so what a player picked stays until it is no longer possible, and `missing` says what is in the way of Enter.
  - The device never shows a move before the backend has answered, because only the backend knows whether it is correct.
  - A Turn ends 2 seconds early on the screen (`utils/turnClock.svelte.ts`), so that a number from the last moment still arrives in time.
  - Secret Pencil Marks wait 5 seconds before they are sent, because every call counts. A device sends only the cells that it changed, so two devices of a player do not undo each other's.
  - **Hints** (`MatchGame.hint`, `utils/stuck.ts`) are a setting of the Match, off unless its Creator chose them. They only blink while the player can play, only in cells that they can fill now, and also count the numbers that everybody knows are wrong (`isCertain` in the rules). The backend only keeps the setting: each device sees by itself when its player is stuck.
  - Browser tests use `testPlayers:endTurnIn` in place of waiting for the end of a Turn. `e2e/match.ts` has the steps that they share.
- **The Recap and earlier Turns** (`ts/film.svelte.ts`, `MatchFilm.svelte`, `e2e/online/recap.test.ts`). A `Film` has every moment of a Match and plays or shows them. While it does, `MatchGame.now` is that moment, so everything on the page follows.
  - `isKnown` is false until the page knows whether there is a Recap. Show nothing about the board before, because it would give away what the Recap is going to show.
  - What a player has seen is sent when they go away (`turns.watched`), and every own move says it too. The page never sends it after each Turn, because every call counts. Only the end is sent at once: a Match counts once its player has seen it.
- **"Play again"** makes the next Match, or joins it when another player was quicker (`matches.playAgain`), so there is always one next Match for everybody.
- **The Matches page and the card on the start page** (`MatchesPage.svelte`, `MatchesCard.svelte`, `ts/matches.svelte.ts`, `e2e/online/matches.test.ts`) both show `matches.mine`, which is live while one of them is on the screen.
  - They never say who is ahead or who won, because the Recap tells that. A finished Match is only "See the end" until its player has seen it.
  - `isListed` in `matchPlaces` says what is on the page of a player, so that the backend does not read every old Match. `hasTurn` is there for `matches.waiting`, the number in the title of the tab. That one is live on every page, so it only reads the places that have the Turn: "I am here" writes to the others every 10 seconds.
  - Whether there are Matches at all is in `src/lib/hasMatches.svelte.ts`. It comes along with `daily.today`, because a question of its own would cost more, and with a Match that somebody opens from a link. Pages that would otherwise not exist yet ask with `askForMatches`.
  - What the page knows belongs to one sign-in: `ts/matches.svelte.ts` forgets it as soon as there is another connection.
- **What stays of a finished Match** (`src/convex/headToHead.ts` counts, `finishedMatches.ts` answers, `e2e/online/finished.test.ts`). Pages ask for it once, and it is never live.
  - Everything about a Match goes away 30 days after its end. Only its row in `matchRankings` stays, which is made at the end, so those rows are also the list of finished Matches in their order.
  - The end counts for each player once they have seen it, on their own rows only (`countMatch`). Before that, no answer may say who won: `winners` in the list of finished Matches is null.
  - `FinishedMatches.svelte` and `PlayedWith.svelte` share `LookUpPage.svelte`, which asks for more rows when the player wants them. `MatchRow.svelte` is a Match in a list, also on the Matches page.
  - In a Match, `MatchGame.compare` asks for the Head-to-Head only when it has a place on the screen: after a tap on a player, and at the end with two players. After the end it waits until this Match counts, so that nobody reads an old number.
- **Tips** (`ts/tips.svelte.ts`, `MatchTip.svelte`, `e2e/online/tips.test.ts`) explain each rule of a Match the first time it matters, in the place of the news. `Tips` decides which one, and `frame` marks what it is about. A tip is two lines high at most, also at 360 pixels, so that the board never moves.
  - A tip only counts as read once there was time for it on the screen. The ones about the own Turn count once the player has played, so not after a Missed Turn.
  - A tap on a tip opens "How a Match works" (`MatchRules.svelte`), which has only the rules of this Match. A new rule needs an entry there and a picture in `RulePicture.svelte`.
  - Browser tests start without tips, unless they ask `startMatch` for `hasTips`.
- **"Report a Nickname"** in the menu of a Match opens an email to the address in `src/lib/contact.ts`. The game does not save who reported whom.
- **Joining and creating need an account and a Nickname.** The player says once what they want (`utils/wish.svelte.ts`), and `WishWindow.svelte` asks for what is missing. The wish is in `sessionStorage`, so it survives the way to Google. Whoever says "Not now" or cancels at Google never joins later by accident.
- **In a quick Match only those who are here play.** The waiting page says "I am here" every 10 seconds while it is in sight, and keeps the screen on. Browser tests use `testPlayers:goAway` in place of waiting for 25 seconds.
- **Times come from the server** (`src/lib/serverTime.svelte.ts`), because the clock of a device can be wrong. So everyone sees 3, 2, 1 at the same moment.
- **A whole Turn fits on the screen**, also with the bars of a browser: the board of a Match gets smaller on a `short:` screen. Count the height again when something above or below the board changes, also `--high` in `RunningMatch.svelte`.
- The colours of the players are `--player-0` to `--player-7` in `src/app.css`. They differ in brightness too, for players who are colour-blind, and every player also has two letters (`Face.svelte`).
- **Nobody moves in the list of players** (`MatchPlayers.svelte`). The one who is looking is in front, all places are equally wide, and whoever plays has the frame. The order of a Round is only in "next" and in what a screen reader says.
- **Simulated players**: `bun scripts/play-matches.ts` plays many Matches at once against `bun run backend`, with lost connections and deleted accounts. Run it after every change to the backend of Matches.

**Notifications** (`src/convex/notifications.ts`, `devices.ts` and `webPush.ts`, `src/lib/notifications.svelte.ts`) tell players who have the game closed that it is their Turn. Players can turn them on while the backend has its two keys.

- **The keys** come from `bun scripts/push-keys.ts`. The owner keeps a copy outside of git, because with other keys every player has to turn notifications on again. Without them, nobody sees anything about notifications. `bun run backend` makes its own.
- **A message comes only when it is still true, and never while the player is looking.** So everything goes through `check`, a few seconds after it happened. An open page calls `notifications.looked` when something happens in front of the player, but only while `account.isNotified` says that they get notifications on any device, because every call counts. Something new to tell needs both sides.
- After 3 messages without an answer, only the reminders before the end of a Turn still come. Opening the game anywhere is an answer.
- A message never says a Score, who won or a time of day: it can arrive late, and the Recap tells the rest.
- `webPush.ts` sends without a package, because the usual one needs Node. It only sends to the companies that make browsers, since anyone can make up an address. The format is "declarative web push", which some browsers show without our service worker.
- **"Block" is final in every browser**, so only a tap leads to its question. `Notifications.choice` says what is possible on this device: the switch on the Matches page shows all of it, and `TellMe.svelte` offers them after joining and after the own Turn in a slow Match. An iPhone needs the game on its Home Screen first.
- A page asks the active service worker `can you show notifications?` before it offers them, because an old version shows nothing.
- An address goes away with the sign-in, and when a browser does not want any more messages. It belongs to a player, so it never goes into the logs.
- Browser tests (`e2e/online/notifications.test.ts`) have a company of their own on this computer, and only Chromium can take part.

**About and Privacy** (`src/routes/about`, `src/routes/privacy`, `TextPage.svelte`) are made by the server and work without JavaScript. They are not prerendered, because they say more on a site with a backend. Links from the game to them need `data-sveltekit-reload`. The privacy page makes promises: a change to what is saved, sent or loaded from elsewhere must change its text and date too. `e2e/pages.test.ts` fails when the game sends something or contacts another server, and `e2e/online/pages.test.ts` when it contacts more than the backend.

**The tutorial** (`Tutorial.svelte`, `PracticeBoard.svelte`, `ts/tutorial.ts`, `e2e/tutorial.test.ts`) is a window with short lessons, called "How to play". It opens before the first normal game, from the start page and from the pause window.

- Every lesson has a small board of its own to try something on. That is a real `SudokuGame`, so it always works like the game does, but its clock never runs and nothing on it is saved or counted.
- The player's own game waits until the window closes, and its first number appears after that.
- When the game changes, look through `LESSONS`. Give the player something to do in a new lesson, and keep it as short as the others: the buttons stay in the same place.

**A game grows with its window** (`fits-window` in `src/app.css`), and nobody has to scroll on a computer. Phones and windows without room for more keep the usual sizes.

- `--px` is how much one pixel has grown. The spaces and text sizes of Tailwind follow it, so inside a game write `text-sm`, `gap-2` or `em`, and never `rem` or a fixed number of pixels for something that has to grow.
- `--high` is how high everything is together with a board of 500 pixels. Count it again when something is added.
- In a window that is wider than high (`beside:`), the keys and everything else are next to the board. The board has the class `fits-window-board` there.

**Movement** follows the "Smooth" version agreed in issue #20.

- **It never costs a player time.** The clock runs from the first visible number, taps reach the board while a window closes, and the first tap or key skips the numbers still appearing and the celebration after a win.
- **Devices set to reduce motion get quick fades only.** Styles that move something go inside `@media (prefers-reduced-motion: no-preference)` or `motion-safe:`. Svelte transitions use `utils/motion.ts`. `e2e/motion.test.ts` fails when anything moves anyway.
- **On the page of a Level and on the finish screen, no button moves after it has appeared.** What the backend answers comes below the buttons, or into a place that is already there (`EarnedXp.svelte`). A window that gets longer keeps its top edge with `growsDown`.
- Every window over the game is a `Dialog.svelte`. Its transitions must not be `|global`: the old page would stay alive until they end. The shared speeds `--pop` and `--glide` are in `src/app.css`.
- A page or window that can get longer than the screen has its main button in a `BottomBar.svelte`, so that nobody has to scroll for it.
- When the clock stops, numbers disappear at once and are never faded out.

**Effects** (`Weather.svelte`, `Heap.svelte`, `Avalanche.svelte`, `utils/weather.ts`, `e2e/effects.test.ts`) are the snow in December and January, the petals from then until Chinese New Year is over (`fallingOn` in `rules/holidays.ts`), and what belongs to the pictures of a board at any time: snow, petals, or leaves for Halloween. In a Match nothing lies on the board, because the news is right above it.

- **Nothing lies there at first.** At the bottom of the screen it builds up within ten minutes, and every page goes on from there (`utils/fallen.svelte.ts`). It is gone when the player leaves the game and comes back. On a board it grows with every number that the player finds, and the Givens do not count.
- **Too much on a board falls off its edges**, once in a game on 8×8 and 9×9 and never on smaller ones (`heapOn`), so that it stays special. A finished board is always full. `utils/fall.ts` works out the way down like in nature: everything lets go at once and falls faster and faster. Pieces one after the other on the same way look like a snake. On a phone there are only 16 pixels beside the board, so one block falls there. It must never come in front of the numbers.
- `weatherFor` decides what falls: what belongs to the pictures of the board, or else what falls everywhere on that day.
- The pages of the game without a board have it too (`MenuWeather.svelte`), except messages. A new one needs it, and `isolate` on the element with its background.
- They are behind everything, stop with the clock, and a player can turn them off (`utils/effects.svelte.ts`).
- **A phone must hardly notice them.** Measure a change: with and without them, the main thread has to be equally idle.

**Colours**: `dark:` follows the `dark` class on `<html>`, not the device. `src/lib/theme.svelte.ts` decides, and a small script in `src/app.html` sets the class before the first paint.

- The bar of the phone above an installed game has the colour of the page, through `<meta name="theme-color">`. The page is green while a player makes Pencil Marks, so a page like that calls `theme.showMarking`.
- **The manifest has no `theme_color`.** Chrome on Android would paint the bar below the game with it, in light and in dark mode, and nothing on the page can change that. Without it, that bar is light or dark like the device. Drawing the page behind that bar (`viewport-fit=cover`) was still off in Chrome for installed apps in December 2026.

**Around Christmas** (`isHatTime` in `rules/holidays.ts`, `e2e/hat.test.ts`), from December 1 to January 15, the logo and the icon of the game wear a hat.

- `/manifest.json` comes from the server (`src/routes/manifest.json/`), which gives the icons in `static/christmas/` instead. An installed game follows by itself on Android within some days. On iPhones the icon never changes, so `apple-touch-icon` always names the usual one.
- Chrome notices another icon only by its address, so never put a new picture under an old name. It asks the player first when a tenth of the picture or more changes. The hat changes about 5%.

## Configuration

- `src/env.ts` lists the settings of the site. All are optional.
- There is no `svelte.config.js`. SvelteKit 3 takes its options as arguments to `sveltekit()` in `vite.config.ts`, and `eslint.config.js` reads them back through `@sveltejs/load-config`.
- `$lib` no longer exists. Use `#lib/...`, declared under `imports` in `package.json`, and include the file extension (`#lib/components/game/Sudoku.svelte`). `$app/environment` is now `$app/env`.
