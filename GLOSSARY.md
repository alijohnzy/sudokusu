# SudokuSu

A small sudoku game played in the browser, where players can compete on the same board.

## Language

**Level**:
One fixed board with exactly one solution, in one Game Mode, that anyone can open through its own link. Every player of a Level gets the same Givens, in the same Symbols if it does not use numbers.
_Avoid_: Puzzle, map, difficulty

**Daily Level**:
A Level that every player gets on the same day, from midnight to midnight UTC. Each day has one per Size, except 2×2, and all of them have the Symbols of the day.
_Avoid_: Daily puzzle, daily board

**Streak**:
The days in a row on which a player finished at least one Daily Level before its day ended.
_Avoid_: Series, run, chain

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

**Creator**:
The player who made a Match. They choose its settings and start it, and have no advantage in it.
_Avoid_: Host, owner, admin

**Invite**:
The link or code through which players join a Match before it starts.
_Avoid_: Invitation, lobby, request

**Survival**:
The kind of Match in which players without Lives are out. The last one left wins, or the highest Score among those still in when the board is full.
_Avoid_: Elimination, battle royale

**Score Match**:
The kind of Match that the player with the highest Score wins when the board is full, or the last one left when everyone else is out. It has no Lives.
_Avoid_: Points match, race

**Turn**:
One player's move in a Match: entering one number, or writing Open Pencil Marks in one cell.
_Avoid_: Round, go

**Round**:
One Turn for every player still in the Match, in an order that is new each time.
_Avoid_: Turn, lap

**Missed Turn**:
A Turn whose time ran out before the player confirmed anything. It costs nothing else, but two in a row put the player out.
_Avoid_: Pass, skip, timeout

**Out**:
No longer playing in a Match, after losing all Lives, two Missed Turns in a row, or leaving. It is final, but the player can still watch.
_Avoid_: Eliminated, dead, kicked, inactive

**Lives**:
How many more Mistakes a player can make in Survival before they are out.
_Avoid_: Health, hearts, Stars

**Score**:
What a player collects in a Match: 1 for every correct number, also those a Combo opens, and 1 less for every Mistake. It ends with the Match and is never added to Points.
_Avoid_: Points, Stars

**Combo**:
The empty cells that open by themselves after a correct number, each because it was the last one in its row, column or box. In a Match they count for the player who entered the number.
_Avoid_: Chain, streak, auto-fill

**Extra Move**:
A second number in the same Turn, which a player collects with correct numbers in a Match. They pick its cell before entering the first number, and play it only if that one is correct.
_Avoid_: Superpower, bonus, joker

**Head-to-Head**:
How often each of two players finished ahead of the other, over all the Matches they were both in. Only the two of them see it.
_Avoid_: Record, rivalry, Leaderboard

**Recap**:
The playback of what happened in a Match since the player last looked.
_Avoid_: Replay, history

**Symbols**:
What a board shows in place of the numbers, such as letters, shapes or holiday pictures. They never change the rules, and everyone on a Level or in a Match sees the same ones. Only on a Daily Level can a player have numbers instead, for half the XP. Every new board draws other letters or pictures from its set.
_Avoid_: Theme, skin, design, Game Mode

**Collection**:
Every letter and picture of the Symbols that a player has found by seeing it on a board, with how often they have placed it. The others stay hidden. A letter that they have placed 20 times is learned.
_Avoid_: Album, achievements, unlocks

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

**Open Pencil Marks**:
The setting of a Match in which everyone sees all Pencil Marks, in the colour of the player who wrote them. Writing them takes a Turn.
_Avoid_: Shared guesses, public notes

**Secret Pencil Marks**:
The setting of a Match in which players see only their own Pencil Marks. Writing them is free at any time.
_Avoid_: Sneaky mode, hidden guesses

**Mistake**:
A wrong number entered in a cell. Entering the number already showing there again is not another Mistake.
_Avoid_: Error, wrong guess

**Hint**:
The blinking of one cell where only one number fits, by its row, column and box together, after a player did nothing for 10 seconds. A Match has none unless its Creator chose them. Then only whoever has the Turn sees them, and a number that is known to be wrong in a cell does not count as fitting.
_Avoid_: Help, tip, clue, Givens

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

**XP**:
What a signed-in player earns by playing Daily Levels, half as much with numbers in place of the Symbols, with more for every day of a Streak, and by finishing Quests. It never goes away.
_Avoid_: Points, Score, experience

**Player Level**:
The number that grows with a player's XP. Everyone sees it next to the Nickname. It says how much somebody has played, not how well, and has nothing to do with a Level. Some pictures need one before a player can begin games with them.
_Avoid_: Level, account level, rank

**Quest**:
Something to do until the end of the week, such as finishing 5 Daily Levels, which gives a signed-in player XP. Three new ones come every Monday, the same for everyone, and one more for those who play Matches.
_Avoid_: Challenge, mission, task

**Nickname**:
The public name a signed-in player picks, unique among all players. A player without one is hidden from every public list.
_Avoid_: Username, display name, Google name
