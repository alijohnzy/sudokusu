# SudokuSu

A small sudoku game played in the browser, where players can compete on the same board.

## Language

**Level**:
One fixed board with exactly one solution, in one Game Mode, that anyone can open through its own link. Every player of a Level gets the same Givens.
_Avoid_: Puzzle, map, difficulty

**Daily Level**:
A Level that every player gets on the same day. Each day has one per Size, except 2×2.
_Avoid_: Daily puzzle, daily board

**Givens**:
The numbers already filled in when a board starts.
_Avoid_: Fixed cells, clues, hints

**Size**:
The dimensions of a board: 2×2, 4×4, 6×6, 8×8 or 9×9.
_Avoid_: Level, game mode

**Game Mode**:
The rules on the board, the same whether a player plays alone or in a Match. It can have its own ranked lists. There is one today: the normal game, called Classic.
_Avoid_: Size, Level, Match, Symbols, difficulty

**Match**:
A game in which 2 to 8 players take turns on one shared board.
_Avoid_: Multiplayer game, room, lobby, party

**Symbols**:
What a board shows in place of the numbers, such as letters, colours, shapes or holiday pictures. They never change the rules.
_Avoid_: Theme, skin, design, Game Mode

**Attempt**:
A player's one play of a Level that counts, from pressing Start until the board is finished. It cannot be started over.
_Avoid_: Run, try, session

**Replay**:
Any play of a Level after the player's Attempt is finished. It never counts.
_Avoid_: Retry, second attempt, rematch

**Result**:
The Stars, time and Mistakes of a finished Attempt. A player has at most one per Level.
_Avoid_: Score

**Pencil Mark**:
A number a player notes in a cell as one it might be. It is never a Mistake.
_Avoid_: Guess, note, candidate

**Mistake**:
A wrong number entered in a cell. Entering the number already showing there again is not another Mistake.
_Avoid_: Error, wrong guess

**Stars**:
The rating of a finished board, from one to four, based only on Mistakes. Four Stars means none, also called a perfect game.
_Avoid_: Score, rating

**Leaderboard**:
The ranking of players on one Level by their Results: Stars first, then time. Results from different Levels are never ranked together.
_Avoid_: High scores, global ranking

**Points**:
What a player earns for a Result on a Daily Level: its Stars, multiplied by 1 to 4 depending on the Size.
_Avoid_: Score, stars

**Monthly Ranking**:
The ranking of players by the Points they earned in one calendar month, across all Daily Levels.
_Avoid_: Leaderboard, global ranking, overall ranking

**Nickname**:
The public name a signed-in player picks, unique among all players. A player without one is hidden from every public list.
_Avoid_: Username, display name, Google name
