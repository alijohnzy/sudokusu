# PROTOTYPE, throwaway: online play UI

Question: how do sharing, signing in and the Leaderboard fit into the game? (GitHub issue #20)

Three variants on the existing `/` route, switchable with `?variant=A|B|C`, plus `&scene=` to jump to a moment.

- A, Home page: a real start page with today's Levels; a Level opens on its Leaderboard first.
- B, Tabs: Today, Play, Ranking and Me along the bottom; a Level opens straight on its hidden board.
- C, Board first: no menu; the board is always there and its cover does the talking.

Run: `bun install && bun run dev`, then open `/?variant=A`.

Everything is pretend and in memory: players, times, sign-in and sync. Never merge this branch.
