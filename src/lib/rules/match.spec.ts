import { describe, expect, it } from 'vitest';
import { makeBoard, type Cells } from './board.ts';
import {
	after,
	canBe,
	hasExtraMove,
	isCertain,
	momentsOf,
	MOST_PLAYERS,
	placesIn,
	play,
	startMatch,
	type Match,
	type MatchRules,
	type MatchSize,
	type Move
} from './match.ts';

/** A finished 6×6 board, with boxes of 3×2 */
const SOLUTION = [
	[1, 2, 3, 4, 5, 6],
	[4, 5, 6, 1, 2, 3],
	[2, 3, 1, 5, 6, 4],
	[5, 6, 4, 2, 3, 1],
	[3, 1, 2, 6, 4, 5],
	[6, 4, 5, 3, 1, 2]
].flat();
/** The cell in this row and column, counted from 0 */
const at = (row: number, column: number) => 6 * row + column;
/** Three rows are empty, so that a number there opens nothing until somebody has filled more. */
const EMPTY = [...new Array(18).keys()];
const without = (...empty: number[]): Cells =>
	SOLUTION.map((value, i) => (empty.includes(i) ? 0 : value));

const start = (players = 3, rules: Partial<MatchRules> = {}, givens = without(...EMPTY)) =>
	startMatch({ size: 6, lives: null, hasOpenMarks: false, ...rules }, givens, players);
const current = (match: Match) => match.toPlay[0];

/** Whoever's Turn it is makes these moves, one after the other */
function go(match: Match, ...moves: Move[]): Match {
	for (const move of moves) {
		const step = play(match, current(match), move, SOLUTION);
		if (!step) throw new Error(`Not possible: ${JSON.stringify(move)}`);
		match = after(match, step);
	}
	return match;
}
const right = (cell: number): Move => ({ type: 'number', cell, number: SOLUTION[cell] });
const wrong = (cell: number, number: number): Move => ({ type: 'number', cell, number });
const timeUp: Move = { type: 'time up' };
/** Anyone can leave at any time */
function leave(match: Match, ...players: number[]): Match {
	for (const player of players) {
		match = after(match, play(match, player, { type: 'leave' }, SOLUTION)!);
	}
	return match;
}
const isPossible = (match: Match, move: Move, player = current(match)) =>
	play(match, player, move, SOLUTION) !== null;

describe('a correct number', () => {
	it('stays on the board for everyone to see, with who entered it, and earns 1', () => {
		const match = start();
		const player = current(match);
		const next = go(match, right(at(0, 0)));
		expect(next.cells[at(0, 0)]).toBe(1);
		expect(next.filledBy[at(0, 0)]).toBe(player);
		expect(next.players[player]).toMatchObject({ score: 1, mistakes: 0, biggestCombo: 0 });
	});

	it('also earns 1 for each cell that its Combo opens', () => {
		// The row is full but for two cells, and the second one is also the last of its column
		const match = start(2, {}, without(at(0, 0), at(0, 5), at(4, 0), at(4, 1), at(5, 0), at(5, 1)));
		const player = current(match);
		const next = go(match, right(at(0, 0)));
		expect(next.cells[at(0, 5)]).toBe(6);
		expect(next.filledBy[at(0, 5)]).toBe(player);
		expect(next.players[player]).toMatchObject({ score: 2, biggestCombo: 1 });
	});
});

describe('a Mistake', () => {
	it('costs 1, also below 0, and does not stay on the board', () => {
		const match = start();
		const player = current(match);
		const next = go(match, wrong(at(0, 0), 2));
		expect(next.cells[at(0, 0)]).toBe(0);
		expect(next.players[player]).toMatchObject({ score: -1, mistakes: 1 });
	});

	it('blocks this number in this cell for everyone, and nowhere else', () => {
		const match = go(start(), wrong(at(0, 0), 2));
		expect(match.wrong[at(0, 0)]).toEqual([2]);
		expect(isPossible(match, wrong(at(0, 0), 2))).toBe(false);
		expect(isPossible(match, right(at(0, 1)))).toBe(true);
	});
});

describe('a cell', () => {
	it('is certain when only one number fits by its row, column and box together', () => {
		const match = start(2, {}, without(at(0, 0), at(0, 1), at(1, 0), at(3, 0), at(2, 1)));
		// 1 is in neither the row, the column nor the box, and everything else is in one of them
		expect(isCertain(match, at(0, 0))).toBe(true);
		expect(isCertain(start(), at(0, 0))).toBe(false);
		expect(isCertain(match, at(5, 5))).toBe(false);
	});

	it('is also certain when everybody knows that the other numbers are wrong', () => {
		const match = start(2, {}, without(...EMPTY.slice(0, 12)));
		const cell = at(0, 0);
		const options = [1, 2, 3, 4, 5, 6].filter((number) => canBe(match, cell, number));
		expect(options).toEqual([1, 4]);
		expect(isCertain(match, cell)).toBe(false);
		expect(isCertain(go(match, wrong(cell, 4)), cell)).toBe(true);
	});
});

describe('a number', () => {
	it.each([
		['row', at(0, 3)],
		['column', at(2, 0)],
		['box', at(1, 2)]
	])('is blocked once its %s has it', (_, cell) => {
		const match = start();
		const move = wrong(cell, SOLUTION[at(0, 0)]);
		expect(isPossible(match, move)).toBe(true);
		expect(isPossible(go(match, right(at(0, 0))), move)).toBe(false);
	});

	it.each([
		['a cell that is not empty', at(5, 5), 2],
		['a cell that does not exist', 36, 1],
		['half a cell', 0.5, 1],
		['0', at(0, 0), 0],
		['a number that is too high', at(0, 0), 7]
	])('is refused: %s', (_, cell, number) => {
		expect(isPossible(start(), wrong(cell, number))).toBe(false);
	});

	it('is refused from everyone but the player whose Turn it is', () => {
		const match = start();
		for (const player of [...match.toPlay.slice(1), 3, -1])
			expect(isPossible(match, right(at(0, 0)), player)).toBe(false);
	});
});

describe('the order', () => {
	/** Who plays in the next Turns, when nobody goes out for missing all of them */
	function turns(match: Match, count: number) {
		const played: number[] = [];
		const rounds: number[] = [];
		for (let i = 0; i < count; i++) {
			played.push(current(match));
			rounds.push(match.round);
			match = go(match, timeUp);
			match = { ...match, players: match.players.map((p) => ({ ...p, missedLast: false })) };
		}
		return { played, rounds, match };
	}

	it('gives everyone one Turn a Round', () => {
		const { played, rounds, match } = turns(start(4), 40);
		expect(rounds).toEqual([...new Array(40).keys()].map((i) => 1 + Math.floor(i / 4)));
		for (let i = 0; i < 40; i += 4) expect(played.slice(i, i + 4).sort()).toEqual([0, 1, 2, 3]);
		expect(match.turn).toBe(41);
	});

	it('is a new one every Round, but nobody plays twice in a row', () => {
		const { played } = turns(start(4), 400);
		const orders = new Set<string>();
		for (let i = 0; i < 400; i += 4) orders.add(played.slice(i, i + 4).join());
		expect(orders.size).toBeGreaterThan(15);
		expect(played.some((player, i) => player === played[i + 1])).toBe(false);
	});

	it('lets two players take turns', () => {
		const { played } = turns(start(2), 20);
		expect(new Set(played.filter((_, i) => i % 2)).size).toBe(1);
	});

	it('is known for the whole Round, with those who have played already', () => {
		const match = start(4);
		const [first, second, ...others] = match.toPlay;
		const next = go(match, right(at(0, 0)), right(at(1, 1)));
		expect(next.toPlay).toEqual(others);
		expect(next.played).toEqual([first, second]);
	});
});

describe('an Extra Move', () => {
	const SECOND = at(2, 5);
	const withSecond = (move: Move, second = SECOND) => ({ ...move, second }) as Move;
	/** Two players, and the one who plays now has one ready. The cells are far apart, so nothing opens. */
	const ready = () =>
		go(start(2), right(at(0, 0)), right(at(1, 1)), right(at(0, 3)), right(at(1, 4)));

	it('is ready after 2 correct numbers, also with a Mistake in between', () => {
		let match = go(start(2), right(at(0, 0)), right(at(1, 1)));
		expect(isPossible(match, withSecond(right(at(0, 3))))).toBe(false);
		match = go(match, wrong(at(0, 3), 5), wrong(at(0, 4), 2), right(at(0, 3)));
		// The other player still has only 1 correct number
		expect(isPossible(match, withSecond(right(at(1, 4))))).toBe(false);
		match = go(match, right(at(1, 4)));
		expect(isPossible(match, withSecond(right(at(1, 2))))).toBe(true);
	});

	it('does not come closer with the cells that a Combo opens', () => {
		const match = start(2, {}, without(at(0, 0), at(0, 5), at(4, 0), at(4, 1), at(5, 0), at(5, 1)));
		const next = go(match, right(at(0, 0)), timeUp);
		expect(next.players[current(next)].biggestCombo).toBe(1);
		expect(isPossible(next, withSecond(right(at(4, 0)), at(5, 0)))).toBe(false);
	});

	it('gives a second number in the same Turn, in the cell that was picked before', () => {
		const match = ready();
		const player = current(match);
		const next = go(match, withSecond(right(at(1, 2))));
		expect(next).toMatchObject({ turn: match.turn, second: SECOND });
		expect(current(next)).toBe(player);
		expect(isPossible(next, right(at(0, 1)))).toBe(false);
		expect(isPossible(next, right(SECOND), 1 - player)).toBe(false);

		const end = go(next, right(SECOND));
		expect(end).toMatchObject({ turn: match.turn + 1, second: null });
		expect(end.players[player].score).toBe(4);
		expect(current(end)).not.toBe(player);
	});

	it('starts from zero after it was used, and its own numbers do not count', () => {
		const used = go(ready(), withSecond(right(at(1, 2))), right(SECOND));
		const match = go(used, timeUp, right(at(2, 0)), right(at(0, 1)));
		expect(isPossible(match, right(at(0, 4)))).toBe(true);
		expect(isPossible(match, withSecond(right(at(0, 4)), at(2, 3)))).toBe(false);
	});

	it('is lost when the first number is wrong', () => {
		const match = ready();
		const next = go(match, withSecond(wrong(at(0, 1), 3)), timeUp);
		expect(next).toMatchObject({ turn: match.turn + 2, second: null });
		expect(isPossible(next, right(at(0, 1)))).toBe(true);
		expect(isPossible(next, withSecond(right(at(0, 1))))).toBe(false);
	});

	it('stays ready when a Combo opens the second cell', () => {
		// Only two cells of the first row are empty in the end
		let match = go(start(2), right(at(0, 0)), right(at(0, 1)), right(at(0, 3)), right(at(0, 2)));
		const player = current(match);
		match = go(match, withSecond(right(at(0, 4)), at(0, 5)));
		expect(match.cells[at(0, 5)]).toBe(6);
		expect(match.second).toBe(null);
		match = go(match, timeUp);
		expect(current(match)).toBe(player);
		expect(isPossible(match, withSecond(right(at(1, 1))))).toBe(true);
	});

	it('is lost when the time runs out, but the first number counts and the Turn is not missed', () => {
		const match = ready();
		const player = current(match);
		const next = go(match, withSecond(right(at(1, 2))), timeUp);
		expect(next).toMatchObject({ turn: match.turn + 1, second: null });
		expect(next.players[player]).toMatchObject({ score: 3, missedLast: false });
	});

	it.each([
		['the same cell', at(0, 1)],
		['a full cell', at(0, 0)],
		['a cell that does not exist', 36]
	])('cannot go into %s', (_, second) => {
		expect(isPossible(ready(), withSecond(right(at(0, 1)), second))).toBe(false);
	});
});

describe('Open Pencil Marks', () => {
	const marks = (cell: number, ...numbers: number[]): Move => ({ type: 'marks', cell, numbers });
	const open = (players = 3) => start(players, { hasOpenMarks: true });

	it('take a Turn, and everyone sees who wrote them', () => {
		const match = open();
		const [first, second] = match.toPlay;
		const next = go(match, marks(at(0, 0), 4, 1), marks(at(0, 0), 1, 2));
		expect(next.turn).toBe(3);
		// The 1 stays, so it keeps its writer
		expect(next.marks[at(0, 0)]).toEqual([
			{ number: 1, by: first },
			{ number: 2, by: second }
		]);
		expect(next.players[first].score).toBe(0);
	});

	it('do not exist in a Match with Secret Pencil Marks', () => {
		expect(isPossible(start(), marks(at(0, 0), 1))).toBe(false);
	});

	it.each([
		['in a full cell', marks(at(5, 5), 2)],
		['in a cell that does not exist', marks(36, 1)],
		['with a number that the row, column or box has', marks(at(0, 0), 5)],
		['when they change nothing', marks(at(0, 0))]
	])('are refused %s', (_, move) => {
		expect(isPossible(open(), move)).toBe(false);
	});

	it('cannot be used to pass a Turn', () => {
		const match = go(open(), marks(at(0, 0), 1, 2));
		expect(isPossible(match, marks(at(0, 0), 2, 1, 2))).toBe(false);
		expect(isPossible(match, marks(at(0, 0)))).toBe(true);
	});

	it('are followed by a number in the next own Turn, also after a Missed Turn', () => {
		const match = go(open(2), marks(at(0, 0), 1, 2), right(at(1, 1)));
		expect(isPossible(match, marks(at(0, 1), 2))).toBe(false);
		const missed = go(match, timeUp, right(at(1, 2)));
		expect(isPossible(missed, marks(at(0, 1), 2))).toBe(false);
		const paid = go(missed, wrong(at(0, 1), 3), right(at(0, 3)));
		expect(isPossible(paid, marks(at(0, 1), 2))).toBe(true);
	});

	it('lose a number once it is in the row, column or box, or wrong in the cell', () => {
		const numbersIn = (match: Match, cell: number) => match.marks[cell].map(({ number }) => number);
		let match = go(
			open(4),
			marks(at(0, 0), 1, 2),
			marks(at(0, 3), 1, 4),
			marks(at(2, 0), 1, 2),
			marks(at(1, 2), 1, 3, 6)
		);
		match = go(match, right(at(0, 0)), wrong(at(1, 2), 3));
		const left = [at(0, 0), at(0, 3), at(2, 0), at(1, 2)].map((cell) => numbersIn(match, cell));
		expect(left).toEqual([[], [4], [2], [6]]);
	});

	it('cannot take the place of the second number of an Extra Move', () => {
		let match = open(2);
		match = go(match, right(at(0, 0)), right(at(1, 1)), right(at(0, 3)), right(at(1, 4)));
		match = go(match, { ...right(at(0, 1)), second: at(2, 5) } as Move);
		expect(isPossible(match, marks(at(2, 5), 4))).toBe(false);
	});
});

describe('a player is out', () => {
	it('after the last of their Lives, and keeps their Score', () => {
		const match = start(3, { lives: 2 });
		const [player] = match.toPlay;
		expect(match.players[player].lives).toBe(2);
		let next = go(match, wrong(at(0, 0), 2));
		expect(next.players[player]).toMatchObject({ lives: 1, out: null });
		const others = [at(1, 1), at(1, 5), at(2, 3), at(2, 4)];
		while (current(next) !== player) next = go(next, right(others.pop()!));
		next = go(next, wrong(at(0, 0), 4));
		expect(next.players[player]).toMatchObject({ score: -2, lives: 0, out: { why: 'lives' } });
		expect([...next.toPlay, ...next.played]).not.toContain(player);
		expect(isPossible(next, right(at(0, 0)), player)).toBe(false);
	});

	it('never for Mistakes in a Score Match', () => {
		const match = go(start(2), wrong(at(0, 0), 2), wrong(at(0, 0), 4), wrong(at(0, 1), 3));
		expect(match.players.map(({ lives, out }) => [lives, out])).toEqual([
			[null, null],
			[null, null]
		]);
	});

	it('after two Missed Turns in a row, but not with a Turn in between', () => {
		const match = start(2, { hasOpenMarks: true });
		const [first, second] = match.toPlay;
		const marks: Move = { type: 'marks', cell: at(0, 0), numbers: [1] };
		const next = go(match, timeUp, right(at(1, 1)), marks, timeUp, timeUp, right(at(1, 2)));
		expect(next.winners).toBe(null);
		const end = go(next, timeUp);
		expect(end.players[first].out).toEqual({ why: 'missed', turn: 7, place: 2 });
		expect(end.players[second].out).toBe(null);
	});

	it('when they leave, also while somebody else plays', () => {
		const match = start(4);
		const [first, second, third, fourth] = match.toPlay;
		const next = leave(match, third);
		expect(next).toMatchObject({ turn: 1, toPlay: [first, second, fourth] });
		expect(next.players[third].out).toEqual({ why: 'left', turn: 1, place: 4 });
		expect(play(next, third, { type: 'leave' }, SOLUTION)).toBe(null);
	});

	it('and their Turn ends when they leave in the middle of it', () => {
		const match = start(4);
		const [first, ...others] = match.toPlay;
		expect(leave(match, first)).toMatchObject({ turn: 2, toPlay: others, played: [] });
	});

	it('and an Extra Move of somebody else goes on', () => {
		let match = start(3);
		// Everyone enters a correct number twice
		const cells = [at(0, 0), at(1, 1), at(1, 2), at(0, 3), at(1, 4), at(2, 5)];
		match = go(match, ...cells.map(right));
		const [player, , other] = match.toPlay;
		const second = at(1, 0);
		match = go(match, { ...right(at(2, 1)), second } as Move);
		expect(leave(match, other)).toMatchObject({ second, turn: match.turn });
		expect(current(leave(match, other))).toBe(player);
	});

	it('and still nobody plays twice in a row', () => {
		for (let i = 0; i < 100; i++) {
			let match = go(start(3), right(at(0, 0)), right(at(1, 1)));
			const last = current(match);
			match = go(match, right(at(1, 2)));
			// The first one of the new Round goes before they have played
			match = leave(match, current(match));
			expect(current(match)).not.toBe(last);
			expect(match.toPlay).toHaveLength(2);
		}
	});
});

describe('the end', () => {
	it('comes when the board is full, and the highest Score wins', () => {
		// The second cell opens with a Combo
		const match = start(2, {}, without(at(0, 0), at(0, 5)));
		const [first, second] = match.toPlay;
		const end = go(match, right(at(0, 0)));
		expect(end.cells).toEqual(SOLUTION);
		expect(end.winners).toEqual([first]);
		expect(end.toPlay).toEqual([]);
		expect(placesIn(end)[second]).toBe(2);
		expect(isPossible(end, timeUp, second)).toBe(false);
		expect(play(end, second, { type: 'leave' }, SOLUTION)).toBe(null);
	});

	it('comes when only one is left, whatever the Scores are', () => {
		const match = go(start(3, { lives: 1 }), right(at(0, 0)));
		const [ahead] = match.played;
		const [second, third] = match.toPlay;
		const one = go(leave(match, ahead), wrong(at(1, 2), 3));
		expect(one.players[second].out).toMatchObject({ why: 'lives', place: 2 });
		expect(one.winners).toEqual([third]);
		expect(placesIn(one)[ahead]).toBe(3);
		expect(placesIn(one)[third]).toBe(1);
	});

	it('has no winner when everybody has stopped playing', () => {
		const end = go(start(2), timeUp, timeUp, timeUp);
		expect(end.winners).toEqual([]);
	});

	it.each([
		['leaves', (match: Match) => leave(match, current(match))],
		['makes their last Mistake', (match: Match) => go(match, wrong(at(0, 0), 2))]
	])('has a winner who missed their last Turn when the other one %s', (_, goOut) => {
		const match = go(start(2, { lives: 1 }), timeUp);
		expect(goOut(match).winners).toEqual(match.played);
	});

	it('ranks by Score, then by the biggest Combo, and shares a place when both are equal', () => {
		const match = start(4);
		const with4 = (...standings: [number, number][]) => ({
			...match,
			players: match.players.map((player, i) => ({
				...player,
				score: standings[i][0],
				biggestCombo: standings[i][1]
			}))
		});
		expect(placesIn(with4([3, 1], [5, 0], [3, 2], [-1, 0]))).toEqual([3, 1, 2, 4]);
		expect(placesIn(with4([3, 1], [3, 1], [2, 9], [2, 9]))).toEqual([1, 1, 3, 3]);
	});

	it('puts whoever is out behind the others, and whoever lasted longer ahead', () => {
		const match = go(start(4), right(at(0, 0)));
		const [ahead] = match.played;
		const [second, third, fourth] = match.toPlay;
		const places = placesIn(leave(match, ahead, third));
		expect(places[ahead]).toBe(4);
		expect(places[third]).toBe(3);
		expect([places[second], places[fourth]]).toEqual([1, 1]);
	});
});

describe('a whole Match', () => {
	const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

	/** Something that a player could do now, more or less sensible */
	function anyMove(match: Match, solution: Cells): Move {
		if (Math.random() < 0.1) return timeUp;
		const empty = [...match.cells.keys()].filter((i) => !match.cells[i]);
		const cell = match.second ?? pick(empty);
		const options = [...new Array(match.size).keys()].map((i) => i + 1);
		const possible = options.filter((number) => canBe(match, cell, number));
		const player = match.players[current(match)];
		if (match.hasOpenMarks && !player.owesNumber && match.second === null && Math.random() < 0.5) {
			const numbers = possible.filter(() => Math.random() < 0.5);
			if (numbers.join() !== match.marks[cell].map(({ number }) => number).join())
				return { type: 'marks', cell, numbers };
		}
		const number = Math.random() < 0.8 ? solution[cell] : pick(possible);
		const second = pick(empty);
		return hasExtraMove(player) && match.second === null && second !== cell
			? { type: 'number', cell, number, second }
			: { type: 'number', cell, number };
	}

	const kinds = ([6, 8, 9] as MatchSize[]).flatMap((size) =>
		[null, 1, 3].flatMap((lives) =>
			[false, true].map((hasOpenMarks) => ({ size, lives, hasOpenMarks }))
		)
	);

	it.each(kinds)('ends, whatever the players do: %o', (rules) => {
		for (let count = 2; count <= MOST_PLAYERS[rules.size]; count++) {
			const { givens, solution } = makeBoard(rules.size);
			let match = startMatch(rules, givens, count);
			const order = match.toPlay;
			const moments = [match];
			const steps = [];
			let lastPlayer: number | null = null;
			while (!match.winners) {
				const player = current(match);
				if (match.second === null) expect(player).not.toBe(lastPlayer);
				const isLeaving = Math.random() < 0.01;
				const leaver = pick([...match.toPlay, ...match.played]);
				const step = isLeaving
					? play(match, leaver, { type: 'leave' }, solution)
					: play(match, player, anyMove(match, solution), solution);
				expect(step).not.toBe(null);
				steps.push(step!);
				match = after(match, step!);
				moments.push(match);
				if (!isLeaving) lastPlayer = player;
			}

			expect(match.cells.every((number, i) => !number || number === solution[i])).toBe(true);
			const filled = match.players.map((_, i) => match.filledBy.filter((by) => by === i).length);
			expect(match.players.map(({ score, mistakes }) => score + mistakes)).toEqual(filled);
			const places = placesIn(match);
			expect(Math.min(...places)).toBe(1);
			for (const winner of match.winners) expect(places[winner]).toBe(1);
			// A device shows the same from what was saved, which has to survive as plain text
			expect(momentsOf(match, order, JSON.parse(JSON.stringify(steps)))).toEqual(moments);
		}
	});
});
