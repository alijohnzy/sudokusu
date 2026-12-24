# Running Matches on our own Convex server

Checked and tested on 2026-12-24 for [issue 50](https://github.com/alijohnzy/sudokusu/issues/50). "Tested" means I ran it on a local backend ([setup](#how-i-tested)). "Docs" and "source" link to what Convex says. "My view" marks a conclusion of my own.

Versions: backend `precompiled-2026-12-16-5564bc6`, `convex` 1.52.0, `convex-test` 0.0.76, `@convex-dev/presence` 0.4.1, Bun 1.4.5. The docs have no version, so I read them as they were today. Source links point to the tested backend.

## Short answer

**Yes. One Convex server can run live and slow Matches, and 2 GB of memory is enough to start.** Four things need care:

1. **A Turn can lose its timer.** Restoring a backup drops every timer, and a code change can break one that is waiting. A small check every minute repairs both.
2. **Open pages use the memory, not Matches.** Each open page costs about 0.6 MB. At its memory limit, the server is stopped at once.
3. **Every selected cell shown to others is a write.** Convex has no way around that.
4. **Our own server sends error texts and logs to the browser** unless we turn that off.

## Turns: can two moves both count?

No. A move is one mutation. It reads, checks and writes in one step, and all of it is saved or none ([docs](https://docs.convex.dev/functions/mutation-functions#transactions)). If something it read has changed meanwhile, Convex runs it again with the new data ([docs](https://docs.convex.dev/database/advanced/occ)).

Tested:

| What arrived at once                          | Result                                                      |
| --------------------------------------------- | ----------------------------------------------------------- |
| 2 moves for the same Turn, 250 Turns          | exactly one counted every time                              |
| 8 moves for the same Turn, 250 Turns          | exactly one counted every time                              |
| Moves right when the time was up, 20 Matches  | 670 counted, 83 refused, 86 Turns ended by time, no overlap |
| A move sent while the server was off, 3 times | counted once, after the server was back                     |

- Convex had to run moves again about 2,500 times in this test, so they really did collide. None failed. It tries again [up to 4 times](https://github.com/convex/convex-backend/blob/precompiled-2026-12-16-5564bc6/crates/common/src/knobs.rs#L326).
- **Each move must carry the number of its Turn.** The server refuses it when that Turn is over. Tested without this, with one player left: two taps at once both counted, 50 times out of 50.
- The browser client sends a move again after a lost connection, and the server still runs it once ([docs](https://docs.convex.dev/client/react/overview#retries)).

## Time per Turn: are timers reliable?

Yes, with a safety net. Timers are stored in the database and can be months ahead ([docs](https://docs.convex.dev/scheduling/scheduled-functions)), at most [5 years](https://github.com/convex/convex-backend/blob/precompiled-2026-12-16-5564bc6/crates/udf/src/validation.rs#L194). Setting one is part of the move, so there is never a move without its timer ([docs](https://docs.convex.dev/scheduling/scheduled-functions#scheduling-from-mutations)). A scheduled mutation runs exactly once ([docs](https://docs.convex.dev/scheduling/scheduled-functions#error-handling)).

The server finds waiting timers [in the database](https://github.com/convex/convex-backend/blob/precompiled-2026-12-16-5564bc6/crates/application/src/scheduled_jobs/mod.rs#L467), so one that came due while it was off runs at the next start.

| Tested                                                           | Result                                                                                                                                             |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| One timer, server running                                        | 1 to 3 ms late                                                                                                                                     |
| 400 timers due at the same moment                                | all done in 2.9 s. [8 run at a time](https://github.com/convex/convex-backend/blob/precompiled-2026-12-16-5564bc6/crates/common/src/knobs.rs#L589) |
| 300 due while the server was off for 10 s, normal stop           | all ran once after the start                                                                                                                       |
| The same, but killed instead of stopped                          | all ran once after the start                                                                                                                       |
| The same, with an update from the backend of 10 November         | all ran once after the start                                                                                                                       |
| 900 late timers, killed three times while catching up            | all 900 ran exactly once                                                                                                                           |
| A 3-day Turn, server off, clock moved on by almost 3 days        | ended 2 ms after its time                                                                                                                          |
| A 2-day and a 7-day timer that came due while the server was off | both ran at the next start                                                                                                                         |

The server was ready 0.2 seconds after each start, with a small database.

**What breaks a timer**

- **Restoring a backup.** Backups contain no waiting timers ([docs](https://docs.convex.dev/database/backup-restore)). Tested: after an export and import, the timer was gone and the Turn did not end. Moving from Convex's cloud to our server, and [one of the two ways to update](https://github.com/convex/convex-backend/blob/precompiled-2026-12-16-5564bc6/self-hosted/advanced/upgrading.md), work the same way.
- **New code.** A waiting timer calls a function by name. Tested: when that function was gone or wanted other arguments, the timer failed. It is [not tried again](https://github.com/convex/convex-backend/blob/precompiled-2026-12-16-5564bc6/crates/application/src/scheduled_jobs/mod.rs#L925), so the Match stands still.

**The safety net.** Store the end time of the Turn in the Match. A [cron job](https://docs.convex.dev/scheduling/cron-jobs) looks every minute for Turns that are past it and ends them. Tested with a check every 3 seconds: this repaired the restored Match.

**After a restart, players need a moment.** A move that was waiting in the page got its answer 2.6, 3.4 and 20 seconds after the server was back. The 20 came after two restarts in a row. The client [doubles its wait](https://github.com/convex/convex-backend/blob/precompiled-2026-12-16-5564bc6/npm-packages/convex/src/browser/sync/web_socket_manager.ts#L231) from 1 to 16 seconds, give or take half. A Turn of 30 seconds can be lost that way. The function that ends a Turn can see how late it runs, so it could give extra time when the server was away (my view).

## Showing moves live

Tested on one computer, so without the time over the internet:

| What                                          | Median | 95 of 100 | Slowest |
| --------------------------------------------- | ------ | --------- | ------- |
| A move, until the next player sees it         | 21 ms  | 27 ms     | 39 ms   |
| A move, until all 8 players see it            | 22 ms  | 28 ms     | 39 ms   |
| A selected cell, until another player sees it | 18 ms  | 23 ms     | 32 ms   |

With 500 Matches and 1,500 open pages, a move still took about 25 to 31 ms. Over the internet, add the way to the server and back out. Most of this will be the network, not Convex (my view).

**A selected cell cannot be shown without a write.** Convex says: "No ephemeral broadcast: every update is a write" ([docs](https://docs.convex.dev/recipes/what-to-use-when)).

- **The disk sets the limit.** With 8 busy players my computer managed 129 writes a second, and 1,006 with the database in memory. A server with a slower disk manages fewer.
- Past the limit, writes wait in line, and moves would wait with them. At 200 selected cells a second, a typical write took 1.7 seconds.
- A selected cell uses about 2.4 KB of disk until old versions are cleaned up.

**The [presence component](https://www.convex.dev/components/presence)** shows who is online, and can carry a selected cell for each player ([source](https://github.com/convex/presence/blob/afd7e838e03c9e0208ca8c9719f26c8b412b18be/src/component/public.ts#L348)).

- It works on our own server. 80 signs of life caused no updates for other players, and 40 selected cells caused 40.
- Each open page writes once every 10 seconds, so 100 open pages use about 10 writes a second. Pages in the background stop ([source](https://github.com/convex/presence/blob/afd7e838e03c9e0208ca8c9719f26c8b412b18be/src/react/index.ts)). A longer interval makes it cheaper.
- A player who vanishes is shown as offline after [2.5 intervals](https://github.com/convex/presence/blob/afd7e838e03c9e0208ca8c9719f26c8b412b18be/src/component/public.ts#L39), so 25 seconds.
- It comes with React code only. We would write a small Svelte version.

Convex's [batched-replay](https://www.convex.dev/components/batched-replay) is for drawing and moving pointers. It sends a few writes a second, which is more than a selected cell needs.

## Secrets

**A browser receives exactly what a query returns, so secrets go in their own tables.** A query for the Match never reads them. Tested by recording everything the server sent to Bob's page:

| What                                              | Did Bob receive it?                            |
| ------------------------------------------------- | ---------------------------------------------- |
| The solution                                      | no                                             |
| Ann's Secret Pencil Marks, changed 10 times       | no, and not even a sign that something changed |
| A text the server wrote to its log in Bob's query | **yes**, unless logs are hidden                |
| The text of an unexpected error                   | **yes**, unless logs are hidden                |
| The Match, asked for by someone who is not in it  | no, refused                                    |
| A function marked as internal                     | no, refused                                    |

- **Set `REDACT_LOGS_TO_CLIENT=true` on our server.** It is [off by default](https://github.com/convex/convex-backend/blob/precompiled-2026-12-16-5564bc6/crates/local_backend/src/config.rs#L134), while Convex's cloud does this by itself ([docs](https://github.com/convex/convex-backend/blob/precompiled-2026-12-16-5564bc6/self-hosted/advanced/disabling_logging.md)). Tested: with it, both leaks were gone.
- Every public function must check who is asking. It takes the player from the sign-in, never from what the browser sends ([docs](https://docs.convex.dev/understanding/best-practices)).
- Everything only the server needs is an [internal function](https://docs.convex.dev/functions/internal-functions).

## The Recap

Store one small row per Turn, with the Match and the number of the Turn, and never change it. The Recap reads the rows after the last number the player saw, through an [index](https://docs.convex.dev/database/reading-data/indexes/).

- Tested in a Match with 62 moves: reading the last 5 moves cost 1.7 KB and 3 ms, and all of them 17 KB.
- **Load the Recap once, not live.** A live query sends its whole result again after every change ([docs](https://docs.convex.dev/recipes/what-to-use-when)). Live, the page only needs the Match and the newest move.

**Space for a finished 9×9 Match with 62 moves**

| When                                            | Size   |
| ----------------------------------------------- | ------ |
| Right after playing, with every old version     | 501 KB |
| After 2 days, when old versions are gone        | 280 KB |
| After 7 days, when finished timers are gone too | 138 KB |
| After 2 weeks, for as long as the Match is kept | 67 KB  |

- The moves themselves are only 12 KB. The rest is indexes and housekeeping. Packing a finished Match into one row would save most of it (my view).
- 1,000 finished Matches take about 67 MB. With 6,000 moves a day, everything that goes away later adds about 250 MB at any time (calculated).
- The last step removes the notes Convex keeps [for 2 weeks](https://github.com/convex/convex-backend/blob/precompiled-2026-12-16-5564bc6/crates/common/src/knobs.rs#L1001) so that no move runs twice.
- **Set `DOCUMENT_RETENTION_DELAY` to 2 days**, which the table assumes. Convex's [Docker file](https://github.com/convex/convex-backend/blob/precompiled-2026-12-16-5564bc6/self-hosted/docker/docker-compose.yml#L32) does. Without it, the server keeps old versions for [14 days](https://github.com/convex/convex-backend/blob/precompiled-2026-12-16-5564bc6/crates/common/src/knobs.rs#L806).
- **A Match that everyone left must end.** With 1 minute per Turn, it would write 1,440 missed Turns a day, forever (calculated).

## Load: what fits in 2 GB?

Tested with the backend limited to 1.5 GB and 2 processor cores. Each Match had 3 open pages, and there were 500 more Matches with nobody connected.

| State                                  | Memory of the backend             |
| -------------------------------------- | --------------------------------- |
| Just started, with our functions       | 128 MB                            |
| 500 Matches, nobody connected          | 413 MB                            |
| 100 Matches open, 300 pages            | 717 MB                            |
| 300 Matches open, 900 pages            | 1,102 MB                          |
| 500 Matches open, 1,500 pages          | 1,445 MB                          |
| 60 moves a second in those 500 Matches | 1,453 MB, moves seen after 176 ms |

- **A more likely evening**: 300 Matches, 50 of them open with 150 pages, and one move a second. Memory stayed between 640 and 648 MB for 9 minutes. One minute after everyone left, it was 449 MB.
- **Matches without open pages cost almost nothing.** They are rows on the disk with one timer each. The 413 MB is mostly the server warming up from making 500 boards.
- **There is no soft limit.** With only 700 MB, the backend was killed at about 350 open pages. Its data was fine, and it was ready again in 0.14 seconds.
- Convex's [Docker file](https://github.com/convex/convex-backend/blob/precompiled-2026-12-16-5564bc6/self-hosted/docker/docker-compose.yml) sets no restart rule, so the server would stay off after that. Add `restart: unless-stopped`.
- One move a minute in each of 500 Matches used about a third of one core.
- Allowing 4 functions at once instead of 16, with a smaller cache, saved about 250 MB with 1,500 pages. But at 60 moves a second, a typical move then took 4 seconds. Keep 16.

The website, the web server and the system need their share of the 2 GB. That leaves room for about 800 open pages (my view). A few hundred mostly idle Matches stay far below that.

## Shared rules

`src/lib/rules/` runs in Convex as it is. Tested: `makeBoard` and `starsFor` ran on the server, imported as `../src/lib/rules/board.ts` and as `#lib/rules/stars.ts`.

- `convex/tsconfig.json` needs `"allowImportingTsExtensions": true`, because our imports end in `.ts`.
- Making and saving a 9×9 board took about 21 ms. A function may use [1 second](https://docs.convex.dev/production/state/limits).
- `Math.random()` works on the server and gives new numbers each time ([docs](https://docs.convex.dev/functions/runtimes)).

## Tests

**[`convex-test`](https://docs.convex.dev/testing/convex-test)** is for rules, secrets and long waits. Tested with Vitest 5.1.2 on Bun: four tests, one with a 3-day Turn, took 0.2 seconds.

- `t.withIdentity({ subject: 'ann' })` acts as one player, so several players fit in one test.
- `vi.useFakeTimers()`, then `vi.advanceTimersByTime(3 * day)` and `t.finishInProgressScheduledFunctions()`, ends a Turn.
- It needs its own Vitest project with `environment: 'edge-runtime'`.
- It does not run cron jobs, so a test calls the safety net itself. It is a copy in JavaScript that runs mutations [one after another](https://github.com/convex/convex-test/blob/f7612d24f36ab6f37369ab32cafc4ed333ec52ba/index.ts#L157), so it cannot show real collisions.

**Playwright with a local backend** is for what players see. Tested with 1.66.0: two players in two [browser contexts](https://playwright.dev/docs/browser-contexts), one moves and the other sees it. Both tests passed in 2.3 seconds.

- A real backend gives no control over time ([docs](https://docs.convex.dev/testing/convex-backend)). Playwright's [clock](https://playwright.dev/docs/clock) only changes the browser. So tests need a very short limit, like 2 seconds, that players cannot pick.
- A small script against the local backend can check that two moves at once never both count. Mine did 500 Turns in well under a minute.

## Recommendation

Build Matches on our own Convex server, in this shape:

- One mutation per move, which carries its Turn number and sets the next timer in the same step.
- The end time in the Match, and a check every minute for Turns that lost their timer.
- The solution and Secret Pencil Marks each in their own table.
- One row per Turn for the Recap, read once from the last one seen.
- On the server: logs hidden, old versions kept for 2 days, automatic restart, and an alarm when memory passes 1.2 GB.

**For [what players see](https://github.com/alijohnzy/sudokusu/issues/47)**

- A finished Turn can be shown to everyone at once. That needs nothing extra.
- The selected cell is possible, but only of the player whose Turn it is, and only after it rests for a moment (about 0.3 seconds). That is at most a few writes a second per live Match. It is easy to add later, so the first version can go without.
- Do not send a number before it is entered. It costs the same writes and tells the others more than a Turn should.
- Send the end time of the Turn, and let the page count down. The clock of a device can be wrong, so the page must compare it with the server's first. A live query cannot count down itself ([docs](https://docs.convex.dev/understanding/best-practices#date-in-queries)).
- The Recap can start at any missed Turn, and can be watched again for as long as the moves are kept.

**For [what is stored](https://github.com/alijohnzy/sudokusu/issues/52)**

| Record              | What is in it                                                                       | Who may read it   |
| ------------------- | ----------------------------------------------------------------------------------- | ----------------- |
| Match               | Givens, entered numbers, players, whose Turn, its number and end time, the settings | its players, live |
| Solution            | the solution                                                                        | only the server   |
| Move                | the Turn number, player, cell, number, right or wrong, or that the time was up      | its players       |
| Secret Pencil Marks | one row per player and Match                                                        | only that player  |
| Place in the Match  | per player: Lives or Score, and the last Turn seen                                  | its players       |

- A move should point to a place in the Match, like "player 2", not to the account. When someone deletes their account, the moves can stay without a name.
- Secret Pencil Marks can be deleted when the Match ends, unless players get to see them afterwards.

## What I could not check

- **The owner's server.** Its disk and processor decide how many writes fit. Measure it before release.
- **Docker.** It is not installed here, so I ran the same backend program directly.
- **Real days.** I moved the server's clock instead of waiting.
- **Memory over weeks**, and together with the website and Convex Auth on one server.
- **Real phones and networks**, and how fast they connect again.
- **Big databases.** Starts, updates and backups were only tested with a small one.

## How I tested

- One desktop computer with 8 cores and Linux. One forced write to its disk takes 4.9 ms.
- The precompiled backend with SQLite on that disk, only reachable from the computer itself, with reporting to Convex off. No account and no cloud.
- A small Match backend with the repo's own rules, and players signed in with test keys.
- **Speed**: 300 moves and 200 selected cells, with 8 connected pages. Time runs from sending until the other page has the new state.
- **Memory**: the backend in its own Linux memory group with a hard limit, no swap, and 2 cores. I read its resident memory after each step. Pages were Convex browser clients in Bun, each with its own connection and 3 live queries.
- **Long waits**: a small library moved the clock for the backend only.
- **Space**: the SQLite file, packed, after 100 Matches with 62 moves each. For the lasting size I kept only the newest version of every row.
