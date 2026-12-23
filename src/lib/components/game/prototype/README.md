# PROTOTYPE, throwaway: online play UI

Question: how do sharing, signing in and the Leaderboard fit into the game? (GitHub issue #20)

**Round two.** Layout A (Home page) was picked in round one. This round puts the real game's board behaviour into it and asks how much it should move. The arrows in the black bar switch between:

- Smooth: short, soft movements.
- Playful: the same movements, longer and with a bounce.
- No motion: only quick fades. Devices set to "reduce motion" always get this one.

Round one, with layouts B (Tabs) and C (Board first), is the first commit on this branch.

Run: `bun install && bun run dev`, then open `/?variant=A`. `&feel=smooth|playful|off` and `&scene=` jump to a version and a moment.

Everything is pretend and in memory: players, times, sign-in and sync. Never merge this branch.
