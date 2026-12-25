import { shuffle, type Cells } from './board.ts';
import { comboAfter, groupsOf } from './combo.ts';

/**
 * The version of these rules, which every Match keeps. When a change would make a running Match go on
 * differently, raise it, and leave the old way in here for the Matches that started with it.
 */
export const RULES = 1;

/** What a Match can be played on, with the most players that fit */
export const MOST_PLAYERS = { 6: 4, 8: 8, 9: 8 };
export type MatchSize = keyof typeof MOST_PLAYERS;

/** Correct numbers that a player enters for an Extra Move */
const EXTRA_MOVE = 2;

export interface MatchRules {
	size: MatchSize;
	/** Null in a Score Match */
	lives: number | null;
	hasOpenMarks: boolean;
}

/** How a player stands. Players are numbers, counted from 0 in the order in which they joined. */
export interface Standing {
	score: number;
	mistakes: number;
	/** The most cells that a Combo has opened for them */
	biggestCombo: number;
	lives: number | null;
	/** Correct numbers since the last Extra Move, up to the 2 that make the next one ready */
	towardsExtraMove: number;
	/** After a Turn with Open Pencil Marks, the next one has to be a number. */
	owesNumber: boolean;
	/** Whether their last Turn was a Missed Turn */
	missedLast: boolean;
	/** In which Turn they went out, and why. Their place never changes after that. */
	out: { why: 'lives' | 'missed' | 'left'; turn: number; place: number } | null;
}

/** An Open Pencil Mark with the player who wrote it */
export interface Mark {
	number: number;
	by: number;
}

export interface Match extends MatchRules {
	/** The board with its Givens and everything entered so far. A wrong number does not stay on it. */
	cells: Cells;
	/** The player who filled a cell */
	filledBy: (number | null)[];
	/** The wrong numbers that everyone has seen in a cell */
	wrong: number[][];
	/** Open Pencil Marks, with the lowest first */
	marks: Mark[][];
	players: Standing[];
	/** Turns and Rounds count from 1 */
	turn: number;
	round: number;
	/** Who still plays in this Round. The first one plays now. Empty at the end. */
	toPlay: number[];
	/** Who has played in this Round, in the same order */
	played: number[];
	/** Who had the last Turn */
	last: number | null;
	/** The cell for the second number of an Extra Move, once the first one was correct */
	second: number | null;
	/** Null until the end. Nobody has won when everyone stopped playing. */
	winners: number[] | null;
}

export type Move =
	/** `second` is the cell that a player picks for the second number of an Extra Move. */
	| { type: 'number'; cell: number; number: number; second?: number }
	/** All the Pencil Marks that the cell has afterwards */
	| { type: 'marks'; cell: number; numbers: number[] }
	| { type: 'time up' }
	/** The only move that is possible at any time */
	| { type: 'leave' };

interface Filled {
	cell: number;
	number: number;
}

type Event =
	| ({ type: 'number'; isCorrect: boolean; opened: Filled[] } & Filled)
	| { type: 'marks'; cell: number; marks: Mark[] }
	| { type: 'missed' }
	/** The time ran out before the second number of an Extra Move. This is no Missed Turn. */
	| { type: 'late' }
	| { type: 'left' };

/** What a move did. It says everything, so that showing it takes no rules. */
export type Step = Event & {
	player: number;
	/** How the player stands now. A Step never changes anyone else. */
	standing: Standing;
	next: Pick<Match, 'turn' | 'round' | 'toPlay' | 'played' | 'last' | 'second' | 'winners'>;
};

export function startMatch(rules: MatchRules, givens: Cells, players: number): Match {
	return {
		...rules,
		cells: givens,
		filledBy: givens.map(() => null),
		wrong: givens.map(() => []),
		marks: givens.map(() => []),
		players: Array.from({ length: players }, () => ({
			score: 0,
			mistakes: 0,
			biggestCombo: 0,
			lives: rules.lives,
			towardsExtraMove: 0,
			owesNumber: false,
			missedLast: false,
			out: null
		})),
		turn: 1,
		round: 1,
		toPlay: shuffle([...new Array(players).keys()]),
		played: [],
		last: null,
		second: null,
		winners: null
	};
}

/** Whether a number can go into a cell, as far as everybody can see */
export function canBe({ size, cells, wrong }: Match, cell: number, number: number): boolean {
	if (cells[cell] !== 0 || !Number.isInteger(number) || number < 1 || number > size) return false;
	const isUsed = groupsOf(size, cell).some((group) => group.some((i) => cells[i] === number));
	return !isUsed && !wrong[cell].includes(number);
}

/** Whether only one number can go into a cell, as far as everybody can see */
export const isCertain = (match: Match, cell: number): boolean =>
	Array.from({ length: match.size }, (_, i) => canBe(match, cell, i + 1)).filter(Boolean).length ===
	1;

export const hasExtraMove = ({ towardsExtraMove }: Standing) => towardsExtraMove >= EXTRA_MOVE;

/**
 * What happens when this player makes this move, or null when it is not possible. Only the server
 * can call this, because nobody else knows the solution.
 */
export function play(match: Match, player: number, move: Move, solution: Cells): Step | null {
	const before = match.players[player];
	if (match.winners || !before || before.out) return null;
	if (move.type === 'leave') {
		const standing = { ...before, out: outNow(match, 'left') };
		return stepOf(match, player, { type: 'left' }, standing);
	}

	if (player !== match.toPlay[0]) return null;
	if (move.type === 'time up') {
		if (match.second !== null) return stepOf(match, player, { type: 'late' }, before);
		const out = before.missedLast ? outNow(match, 'missed') : null;
		return stepOf(match, player, { type: 'missed' }, { ...before, missedLast: true, out });
	}
	return move.type === 'marks'
		? writeMarks(match, player, move)
		: enterNumber(match, player, move, solution);
}

function writeMarks(
	match: Match,
	player: number,
	{ cell, numbers }: Extract<Move, { type: 'marks' }>
): Step | null {
	const before = match.players[player];
	if (!match.hasOpenMarks || match.second !== null || before.owesNumber) return null;

	const old = match.marks[cell] ?? [];
	const marks = [...new Set(numbers)]
		.sort((a, b) => a - b)
		.map((number) => old.find((mark) => mark.number === number) ?? { number, by: player });
	// Writing the same again would be a way to pass
	const isSame = marks.length === old.length && marks.every((mark) => old.includes(mark));
	if (isSame || !marks.every(({ number }) => canBe(match, cell, number))) return null;

	const standing = { ...before, missedLast: false, owesNumber: true };
	return stepOf(match, player, { type: 'marks', cell, marks }, standing);
}

function enterNumber(
	match: Match,
	player: number,
	move: Extract<Move, { type: 'number' }>,
	solution: Cells
): Step | null {
	const { cell, number } = move;
	const second = move.second ?? null;
	const before = match.players[player];
	const isSecond = match.second !== null;
	if (!canBe(match, cell, number) || (isSecond && cell !== match.second)) return null;
	if (second !== null) {
		if (isSecond || !hasExtraMove(before)) return null;
		if (second === cell || match.cells[second] !== 0) return null;
	}

	const standing = { ...before, missedLast: false, owesNumber: false };
	if (solution[cell] !== number) {
		standing.score--;
		standing.mistakes++;
		if (second !== null) standing.towardsExtraMove = 0;
		if (standing.lives !== null && --standing.lives === 0) standing.out = outNow(match, 'lives');
		const event: Event = { type: 'number', cell, number, isCorrect: false, opened: [] };
		return stepOf(match, player, event, standing);
	}

	const opened = comboAfter(match.size, match.cells.with(cell, number), cell).map((i) => ({
		cell: i,
		number: solution[i]
	}));
	standing.score += 1 + opened.length;
	standing.biggestCombo = Math.max(standing.biggestCombo, opened.length);

	// An Extra Move stays ready when a Combo has opened its cell
	const usesExtraMove = second !== null && !opened.some((filled) => filled.cell === second);
	if (usesExtraMove) standing.towardsExtraMove = 0;
	else if (!isSecond && !hasExtraMove(standing)) standing.towardsExtraMove++;

	const event: Event = { type: 'number', cell, number, isCorrect: true, opened };
	return stepOf(match, player, event, standing, usesExtraMove ? second : null);
}

const isIn = ({ out }: Standing) => !out;

const outNow = ({ players, turn }: Match, why: 'lives' | 'missed' | 'left') => ({
	why,
	turn,
	place: players.filter(isIn).length
});

/** Adds who plays next. With a cell for a second number, the same player goes on. */
function stepOf(
	match: Match,
	player: number,
	event: Event,
	standing: Standing,
	second: number | null = null
): Step {
	const { turn, round, toPlay, played, last, winners } = match;
	const step = { ...event, player, standing };
	const now = { turn, round, toPlay, played, last, second: match.second, winners };

	const { players, cells } = after(match, { ...step, next: now });
	const stillIn = [...players.keys()].filter((i) => isIn(players[i]));
	const isStillIn = (i: number) => stillIn.includes(i);
	const end = { ...now, toPlay: [], played: [], second: null };

	if (cells.every(Boolean)) {
		const places = placesIn({ players });
		return { ...step, next: { ...end, winners: stillIn.filter((i) => places[i] === 1) } };
	}
	if (stillIn.length === 1) {
		const nobodyPlays = event.type === 'missed' && players[stillIn[0]].missedLast;
		return { ...step, next: { ...end, winners: nobodyPlays ? [] : stillIn } };
	}

	if (second !== null) return { ...step, next: { ...now, second } };
	if (player !== toPlay[0]) {
		const others = { toPlay: toPlay.filter(isStillIn), played: played.filter(isStillIn) };
		return { ...step, next: { ...now, ...others } };
	}

	const next = {
		...now,
		turn: turn + 1,
		toPlay: toPlay.slice(1).filter(isStillIn),
		played: [...played, player].filter(isStillIn),
		last: event.type === 'left' ? last : player,
		second: null
	};
	// Nobody plays twice in a row, also when the one in between has left
	if (!next.toPlay.length) {
		do next.toPlay = shuffle([...stillIn]);
		while (next.toPlay[0] === next.last);
		next.round++;
		next.played = [];
	} else if (next.toPlay[0] === next.last) {
		const [first, other, ...others] = next.toPlay;
		next.toPlay = [other, first, ...others];
	}
	return { ...step, next };
}

/** The Match after a Step. This is all that a device needs, also for a Match with older rules. */
export function after(match: Match, step: Step): Match {
	const players = match.players.with(step.player, step.standing);
	const next = { ...match, ...step.next, players };
	if (step.type === 'marks') return { ...next, marks: match.marks.with(step.cell, step.marks) };
	if (step.type !== 'number') return next;

	const { cell, number } = step;
	next.marks = [...match.marks];
	if (!step.isCorrect) {
		next.wrong = match.wrong.with(cell, [...match.wrong[cell], number]);
		next.marks[cell] = withoutNumber(next.marks[cell], number);
		return next;
	}
	next.cells = [...match.cells];
	next.filledBy = [...match.filledBy];
	for (const filled of [step, ...step.opened]) {
		next.cells[filled.cell] = filled.number;
		next.filledBy[filled.cell] = step.player;
		for (const i of groupsOf(match.size, filled.cell).flat())
			next.marks[i] = withoutNumber(next.marks[i], filled.number);
		next.marks[filled.cell] = [];
	}
	return next;
}

/**
 * Every moment of a Match, from the start until after the last of these Steps. The board can be from any
 * of them.
 */
export function momentsOf(match: Match, order: number[], steps: Step[]): Match[] {
	const givens = match.cells.map((number, i) => (match.filledBy[i] === null ? number : 0));
	const moments = [{ ...startMatch(match, givens, match.players.length), toPlay: order }];
	for (const step of steps) moments.push(after(moments.at(-1)!, step));
	return moments;
}

const withoutNumber = (marks: Mark[], number: number) =>
	marks.filter((mark) => mark.number !== number);

/** The place of every player, now or in the final ranking. Players can share one. */
export function placesIn({ players }: Pick<Match, 'players'>): number[] {
	const isAhead = (a: Standing, b: Standing) =>
		a.score > b.score || (a.score === b.score && a.biggestCombo > b.biggestCombo);
	const stillIn = players.filter(isIn);
	return players.map(
		(player) => player.out?.place ?? 1 + stillIn.filter((other) => isAhead(other, player)).length
	);
}
