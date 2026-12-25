import { on } from 'svelte/events';
import { comboAfter } from '#lib/rules/combo.ts';
import { canBe, hasExtraMove, type Match } from '#lib/rules/match.ts';
import { isQuick, type MatchSettings } from '#lib/rules/matchSettings.ts';
import { glowAfter } from '../utils/glow';
import { nameOf } from '../utils/matchWords.ts';
import { TurnClock } from '../utils/turnClock.svelte.ts';
import type { LiveBoard, LiveMatch, ShownMatch } from './match.svelte.ts';
import type { MatchLook, ShownCell } from './types';

/** How long changed Pencil Marks wait for more of them, in milliseconds */
const SAVE_MARKS = 5000;

type Missing =
	/** Something that is in the way of every move */
	| 'connection'
	| 'break'
	| 'out'
	/** What to pick next */
	| 'cell'
	| 'cell for later'
	| 'number'
	| 'marks'
	/** An Extra Move makes this cell the wrong one */
	| 'second cell'
	| 'another cell'
	/** Everything is ready */
	| 'turn';

/** The object stays the same, and what it says changes. */
class Cell implements ShownCell {
	readonly x: number;
	readonly y: number;
	#look = $derived.by(() => this.game.look(this.index));

	constructor(
		private game: MatchGame,
		readonly index: number,
		size: number
	) {
		this.x = (index % size) + 1;
		this.y = Math.floor(index / size) + 1;
	}

	get val() {
		return this.#look.val;
	}
	get isFixed() {
		return this.#look.isFixed;
	}
	get isValid() {
		return this.#look.isValid;
	}
	get guess() {
		return this.#look.guess;
	}
	get match() {
		return this.#look.match;
	}
}

/** With this number, or without it when it was there. 0 takes out all of them. */
function toggled(numbers: Iterable<number>, number: number): Set<number> {
	const changed = setOf(number ? numbers : []);
	if (number && !changed.delete(number)) changed.add(number);
	return changed;
}

const setOf = (numbers: Iterable<number>) => new Set(numbers);

/** A running Match on this device: what the board shows, and what the player prepares. */
export class MatchGame {
	/** The cell that the player picked, counted from 0 in reading order like all cells here */
	selected: number | null = $state(null);
	isMarking = $state(false);
	isPickingSecond = $state(false);
	/** The number that lights up everywhere on the board */
	highlighted: number | null = $state(null);
	/** The player whose numbers are the only ones that show */
	person: number | null = $state(null);

	#number: number | null = $state(null);
	#marks: ReadonlySet<number> | null = $state.raw(null);
	#second: number | null = $state(null);
	/** The last tap on a cell, and how many moves there were before it */
	#tap: { cell: number; steps: number } | null = $state.raw(null);
	/** The Secret Pencil Marks for every cell, or null until they are here */
	#secret: number[][] | null = $state.raw(null);
	#saving: ReturnType<typeof setTimeout> | undefined;
	/** What happened before was no news when the page opened */
	#opened: number;

	constructor(
		readonly match: LiveMatch,
		readonly settings: MatchSettings,
		private source: () => { shown: ShownMatch; board: LiveBoard }
	) {
		const { steps, game } = source().board;
		this.#opened = steps;
		this.cells = game.cells.map((_, i) => new Cell(this, i, game.size));
	}

	#board = $derived.by(() => this.source().board);
	#shown = $derived.by(() => this.source().shown);
	/** How it stands */
	now: Match = $derived(this.#board.game);
	players = $derived(this.#shown.players);
	/** Outsiders never get a board */
	me = $derived(this.#shown.me!);
	mine = $derived(this.now.players[this.me]);
	clock = new TurnClock(() => this.#board);

	/** Who has the running Turn, or null at the end */
	current = $derived(this.now.toPlay.at(0) ?? null);
	isMyTurn = $derived(this.current === this.me);
	/** Nobody thinks ahead before a quick Match begins */
	isWaiting = $derived.by(
		() =>
			isQuick(this.settings) && !this.#board.steps && !this.clock.hasBegun && this.current !== null
	);
	/** What the last move did */
	last = $derived(this.#board.last);
	/** Its number, or null when it happened before the page opened */
	news = $derived.by(() => (this.#board.steps > this.#opened ? this.#board.steps : null));

	/** For an effect. What a player wrote on another device is here when they come back to this one. */
	open = (): (() => void) => {
		const comeOrGo = () => (document.hidden ? this.#saveMarks() : this.#visit());
		comeOrGo();
		const stop = on(document, 'visibilitychange', comeOrGo);
		return () => {
			stop();
			this.#saveMarks();
		};
	};

	#visit = (): void => {
		this.match.visit().then((marks) => {
			// Nothing is newer than what the player has just written here
			if (!this.#saving) this.#secret = marks ?? this.now.cells.map(() => []);
		}, console.error);
	};

	/** For an effect */
	keepTime = () => this.clock.run(this.#visit);

	/** The cell that the player wants to know about, until the next move */
	asked = $derived(this.#tap?.steps === this.#board.steps ? this.#tap!.cell : null);

	// What the player prepares. All of it is possible while others play, and waits for the Turn.

	/** The number that Enter would play. It goes when somebody fills the cell or uses the number. */
	number = $derived(
		this.selected !== null && this.#number && canBe(this.now, this.selected, this.#number)
			? this.#number
			: null
	);
	/** The Open Pencil Marks that Enter would write, or null when nothing would change */
	marks = $derived.by(() => {
		if (this.selected === null || !this.#marks) return null;
		const old = this.now.marks[this.selected].map(({ number }) => number);
		const marks = [...this.#marks].filter((number) => this.#canBe(number));
		const isSame = marks.length === old.length && marks.every((number) => old.includes(number));
		return isSame || !this.#isEmpty(this.selected) ? null : marks;
	});
	/** The cell for the second number: one that the player picked, or the one that is to be filled now */
	second = $derived.by(() => {
		if (this.now.second !== null) return this.now.second;
		const isPossible = this.#second !== null && hasExtraMove(this.mine);
		return isPossible && this.#isEmpty(this.#second!) ? this.#second : null;
	});
	canMark = $derived(!this.mine.out && (!this.now.hasOpenMarks || !this.mine.owesNumber));
	/** Null when Enter is possible */
	missing: Missing | null = $derived.by(() => {
		const { selected, second } = this;
		if (!this.match.isReachable) return 'connection';
		if (this.#shown.isPaused) return 'break';
		if (this.mine.out) return 'out';
		if (this.isPickingSecond) return 'cell for later';
		if (selected === null || !this.#isEmpty(selected)) return 'cell';
		if (this.isMarking && !this.marks) return 'marks';
		if (!this.isMarking && !this.number) return 'number';
		if (!this.isMyTurn || this.isWaiting) return 'turn';
		if (this.now.second !== null && selected !== second) return 'second cell';
		return selected === second && this.now.second === null ? 'another cell' : null;
	});
	/** What the prepared number is worth when it is correct */
	worth = $derived.by(() => {
		if (!this.number) return 0;
		const cells = this.now.cells.with(this.selected!, this.number);
		return 1 + comboAfter(this.now.size, cells, this.selected!).length;
	});

	#isEmpty = (cell: number) => this.now.cells[cell] === 0;
	#canBe = (number: number) => canBe(this.now, this.selected!, number);

	/** How many of this number are still to place */
	left = (number: number): number =>
		this.now.size - this.now.cells.filter((other) => other === number).length;
	isBlocked = (number: number): boolean =>
		!!this.mine.out ||
		!this.left(number) ||
		(this.selected !== null && this.#isEmpty(this.selected) && !this.#canBe(number));

	pick = (cell: number): void => {
		if (this.isWaiting) return;
		this.match.problem = this.person = null;
		if (this.isPickingSecond) {
			if (!this.#isEmpty(cell)) return;
			this.isPickingSecond = false;
			this.#second = cell;
			this.selected = null;
			return;
		}
		if (cell !== this.selected) this.#number = this.#marks = null;
		this.selected = cell;
		this.#tap = { cell, steps: this.#board.steps };
		this.highlighted = this.now.cells[cell] || this.highlighted;
	};

	/** 0 erases. The same number again takes it back. */
	press = (number: number): void => {
		const cell = this.selected;
		this.match.problem = this.person = null;
		if (this.mine.out || cell === null || !this.#isEmpty(cell)) return;
		if (number && !this.#canBe(number)) return;
		this.highlighted = number || null;
		if (!this.isMarking) this.#number = number === this.#number ? null : number;
		else if (this.now.hasOpenMarks) this.#marks = toggled(this.#openMarks(cell), number);
		else if (this.#secret) {
			this.#secret = this.#secret.with(cell, [...toggled(this.#secretMarks(cell), number)]);
			this.#saving ??= setTimeout(this.#saveMarks, SAVE_MARKS);
		}
	};

	toggleMarks = (): void => {
		if (!this.canMark) return;
		this.isMarking = !this.isMarking;
		this.#number = this.#marks = null;
	};

	/** Asks for the cell of the second number, or takes it back */
	toggleExtraMove = (): void => {
		if (!hasExtraMove(this.mine) || this.mine.out) return;
		this.isPickingSecond = !this.isPickingSecond && this.#second === null;
		this.#second = null;
	};

	enter = async (): Promise<void> => {
		const { selected, number, marks, now } = this;
		if (this.missing || selected === null) return;
		const isDone = await this.match.play(
			now.turn,
			this.isMarking
				? { type: 'marks', cell: selected, numbers: marks! }
				: {
						type: 'number',
						cell: selected,
						number: number!,
						...(now.second === null && this.second !== null && { second: this.second })
					}
		);
		if (!isDone) return;
		this.#number = this.#marks = this.#second = null;
		// The second number of an Extra Move comes next
		if (this.isMyTurn && this.now.second !== null) this.selected = this.now.second;
		if (this.mine.owesNumber || this.now.second !== null) this.isMarking = false;
	};

	#saveMarks = (): void => {
		if (!this.#saving) return;
		clearTimeout(this.#saving);
		this.#saving = undefined;
		if (this.current === null) return;
		this.match.saveMarks(this.now.cells.map((_, i) => this.#secretMarks(i))).catch(console.error);
	};

	/** Without those that are not possible any more */
	#secretMarks = (cell: number): number[] =>
		this.#secret?.[cell].filter((number) => canBe(this.now, cell, number)) ?? [];
	/** With what the player is changing */
	#openMarks = (cell: number): Iterable<number> =>
		cell === this.selected && this.#marks
			? this.#marks
			: this.now.marks[cell].map(({ number }) => number);

	// What the board shows

	colorOf = (player: number) => `var(--player-${this.players[player].colour})`;
	nameOf = (player: number) => (player === this.me ? 'You' : nameOf(this.players[player]));

	readonly cells: Cell[];
	selectedCell = $derived.by(() => (this.selected === null ? null : this.cells[this.selected]));
	/** The cells of a Combo open one after the other. */
	glow = $derived.by(() => {
		if (this.last?.type !== 'number' || !this.last.isCorrect) return null;
		const { cell, opened } = this.last;
		return glowAfter(
			[cell, ...opened.map(({ cell }) => cell)].map((i) => ({ cell: this.cells[i], finished: [] }))
		);
	});

	look(cell: number): Omit<ShownCell, 'x' | 'y'> {
		const { now, person, last } = this;
		const player = now.filledBy[cell];
		const isPrepared = cell === this.selected && !!this.number;
		const color = isPrepared || player === null ? null : this.colorOf(player);
		const marks = now.hasOpenMarks ? [...this.#openMarks(cell)] : this.#secretMarks(cell);
		const writerOf = (number: number) =>
			now.marks[cell].find((mark) => mark.number === number)?.by ?? this.me;
		const isTried = last?.type === 'number' && !last.isCorrect && last.cell === cell && !!this.news;
		return {
			val: isPrepared ? this.number! : now.cells[cell],
			isFixed: now.cells[cell] !== 0 && player === null,
			isValid: true,
			guess: setOf(marks),
			match: {
				color,
				by: player === null ? null : this.nameOf(player),
				isPrepared,
				tried: isTried ? last.number : null,
				wrong: now.wrong[cell],
				marks: now.hasOpenMarks
					? Object.fromEntries(marks.map((number) => [number, this.colorOf(writerOf(number))]))
					: {},
				frame: this.#frameOf(cell),
				isTheirs: person === null ? null : player === person
			}
		};
	}

	#frameOf(cell: number): MatchLook['frame'] {
		if (this.#isEmpty(cell)) {
			const own = this.colorOf(this.me);
			if (this.isPickingSecond) return { kind: 'choice', color: own };
			const isTheirs = this.now.second !== null && this.current !== null;
			if (cell === this.second)
				return { kind: 'second', color: isTheirs ? this.colorOf(this.current!) : own };
		}
		const { last } = this;
		if (this.person !== null || (last?.type !== 'number' && last?.type !== 'marks')) return null;
		const color = this.colorOf(last.player);
		if (cell === last.cell) return { kind: 'entered', color };
		const isOpened = last.type === 'number' && last.opened.some((opened) => opened.cell === cell);
		return isOpened ? { kind: 'opened', color } : null;
	}
}
