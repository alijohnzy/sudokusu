import { untrack } from 'svelte';
import { on } from 'svelte/events';
import { comboAfter } from '#lib/rules/combo.ts';
import { canBe, hasExtraMove, isCertain, type Match } from '#lib/rules/match.ts';
import { isQuick, REMINDER, type MatchSettings } from '#lib/rules/matchSettings.ts';
import { glowAfter } from '../utils/glow';
import { nameOf, type HeadToHead } from '../utils/matchWords.ts';
import { watchStuck } from '../utils/stuck.ts';
import { TurnClock } from '../utils/turnClock.svelte.ts';
import { Film, type Moment } from './film.svelte.ts';
import type { LiveBoard, LiveMatch, ShownMatch } from './match.svelte.ts';
import { Tips } from './tips.svelte.ts';
import type { MatchLook, ShownCell } from './types';

/** How long changed Pencil Marks wait for more of them, in milliseconds */
const SAVE_MARKS = 5000;
/** A Recap never takes longer, in milliseconds. In a quick Match the time of a Turn runs meanwhile. */
const LONGEST_RECAP = 10_000;
const LONGEST_QUICK_RECAP = 3000;
/** Nobody waits for the end when they watch the whole Match. */
const LONGEST_FILM = 14_000;
/** How long the cells of a Combo take to open in a film */
const FILM_COMBO = 260;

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

/** A Match after its start, on this device: what the board shows, and what the player prepares. */
export class MatchGame {
	/** The cell that the player picked, counted from 0 in reading order like all cells here */
	selected: number | null = $state(null);
	#isMarking = $state(false);
	isPickingSecond = $state(false);
	/** The number that lights up everywhere on the board */
	highlighted: number | null = $state(null);
	/** The player whose numbers are the only ones that show */
	person: number | null = $state(null);

	#number: number | null = $state(null);
	#marks: ReadonlySet<number> | null = $state.raw(null);
	#second: number | null = $state(null);
	/** Where the arrow keys are while the player picks that cell */
	#pointer: number | null = $state(null);
	/** The last tap on a cell, and how many moves there were before it */
	#tap: { cell: number; steps: number } | null = $state.raw(null);
	/** The Secret Pencil Marks for every cell, or null until they are here */
	#secret: number[][] | null = $state.raw(null);
	/** Those that the backend does not have yet */
	#unsaved: { cell: number; numbers: number[] }[] = [];
	#saving: ReturnType<typeof setTimeout> | undefined;
	/** What happened before this Step was on the screen already, or came in a film */
	#opened: number;

	/** Earlier moments, for the Recap and for looking back */
	film = new Film();
	/** False until we know whether there is a Recap, because the board would give it away */
	isKnown = $state(false);
	/** What the page shows until we know what the player has missed */
	#left: Moment | null = $state.raw(null);
	/** The newest moment that the page has shown without a film */
	#newest: Moment;
	/** How many Steps the player has watched, and how many of them the backend knows about */
	#seen = 0;
	#saved = 0;
	/** Where the last Recap began. Null once the player has moved on. */
	#recapFrom: number | null = $state(null);
	/** Whether its numbers still stand out */
	#isFresh = $state(false);
	/** What the backend would send a message about, as it was when the player last looked */
	#noticed = '';
	/** Whether the end has just come */
	isNewEnd = $state(false);
	/** Whether the player has done nothing for a while */
	#isStuck = $state(false);
	/** Whether this Match counts for the player, who has seen its end */
	#isCounted = $state(false);
	/** The Head-to-Head with every player, by their number, and whether this Match is in it */
	#headToHeads: { isCounted: boolean; all: (HeadToHead | null)[] } | null = $state.raw(null);
	/** Whether this Match counted when we last asked for them. Null before that. */
	#asked: boolean | null = null;

	constructor(
		readonly match: LiveMatch,
		readonly settings: MatchSettings,
		private source: () => { shown: ShownMatch; board: LiveBoard },
		/** Called with every number that the player has placed on this device */
		private onPlaced: (number: number) => void
	) {
		const { board } = source();
		this.#newest = board;
		this.#opened = board.steps;
		this.isKnown = !board.steps;
		this.cells = board.game.cells.map((_, i) => new Cell(this, i, board.game.size));
	}

	#board = $derived.by(() => this.source().board);
	#shown = $derived.by(() => this.source().shown);
	#moment: Moment = $derived.by(() => this.film.moment ?? this.#left ?? this.#board);
	/** What the page shows: how the Match stands, or how it stood in a film */
	now: Match = $derived(this.#moment.game);
	players = $derived(this.#shown.players);
	/** Outsiders never get a board */
	me = $derived(this.#shown.me!);
	mine = $derived(this.now.players[this.me]);
	clock = new TurnClock(() => this.#board);

	/** Who has the Turn, or null at the end */
	current = $derived(this.now.toPlay.at(0) ?? null);
	/** Also while the page shows a film */
	isMyTurn = $derived(this.#board.game.toPlay[0] === this.me);
	isOver = $derived(this.#board.game.winners !== null);
	/** What came of "Play again" */
	next = $derived(this.#shown.next);
	/** Whether the player still takes part, whatever the page shows */
	isPlaying = $derived.by(() => {
		const { toPlay, players } = this.#board.game;
		return toPlay.length > 0 && !players[this.me].out;
	});
	/** Nobody thinks ahead before a quick Match begins */
	isWaiting = $derived.by(
		() =>
			isQuick(this.settings) && !this.#board.steps && !this.clock.hasBegun && this.current !== null
	);
	/** How many Steps there were */
	steps = $derived(this.#moment.steps);
	/** What the last move did */
	last = $derived(this.#moment.last);
	/** Its number, or null when it was on the screen before */
	news = $derived.by(() => {
		const { steps } = this.#moment;
		const { at, from } = this.film;
		const before = at === null ? this.#opened : (from ?? at);
		return steps > before ? steps : null;
	});

	/** Whether the page shows how the Match stands, and somebody is looking */
	isNow = $derived.by(() => this.isKnown && this.#left === null && this.film.at === null);
	/** How many still take part */
	stillIn = $derived(this.now.players.filter(({ out }) => !out).length);
	tips = new Tips(this);

	/** For an effect. What a player did on another device is here when they come back to this one. */
	open = (): (() => void) => {
		const comeOrGo = () => (document.hidden ? this.#go() : this.#visit());
		comeOrGo();
		const stop = on(document, 'visibilitychange', comeOrGo);
		return () => {
			stop();
			this.#save();
			this.film.stop();
		};
	};

	/** Nobody sees what happens now, so it is for the Recap. */
	#go = (): void => {
		const { film } = this;
		this.#left = film.isPlaying ? film.moment! : this.#newest;
		if (film.isPlaying) film.stop();
		this.#save();
	};

	#save = (): void => {
		this.#saveMarks();
		this.#saveSeen();
	};

	#visit = async (): Promise<void> => {
		let from: number;
		// This runs in an effect, which must not start again with every Turn
		this.#noticed = untrack(() => this.#toNotice);
		try {
			const { seen, marks, history } = await this.match.visit();
			if (document.hidden) return;
			this.#secret = marks ?? this.now.cells.map(() => []);
			// Nothing is newer than what the player has just written here
			for (const { cell, numbers } of this.#unsaved)
				this.#secret = this.#secret.with(cell, numbers);
			this.#saved = seen;
			from = Math.max(seen, this.#seen);
			if (history) this.film.fill(this.now, history);
			this.#isCounted = this.isOver && seen === this.#board.steps;
		} catch (error) {
			console.error(error);
			from = Infinity;
		}
		this.#left = null;
		this.isKnown = true;
		this.#seen = Math.min(from, this.#board.steps);
		if (from < this.film.end && this.film.at === null) this.#recap(from);
	};

	/** For an effect. Goes on with what has just happened, or shows what the player has missed. */
	keepUp = (): void => {
		const { film, isKnown } = this;
		const { at } = film;
		const board = this.#board;
		const isAway = this.#left !== null;
		untrack(() => {
			// The own Turn is more important than what went wrong before it
			if (this.isMyTurn) this.match.problem = null;
			if (film.end >= 0 && board.steps > film.end) {
				if (board.steps === film.end + 1) film.add(board);
				else this.#load();
			}
			if (!isKnown || isAway) return;
			if (at !== null) this.#seen = Math.max(this.#seen, at);
			else if (board.steps > this.#seen + 1) {
				// The connection was gone for a while
				this.#left = this.#newest;
				this.#visit();
			} else {
				this.#seen = board.steps;
				this.#newest = board;
				if (!board.game.winners || this.#saved === board.steps) return;
				this.isNewEnd = true;
				this.selected = this.highlighted = null;
				this.#saveSeen();
			}
		});
	};

	/** The Match counts for the player once they have seen its end. */
	#saveSeen = async (): Promise<void> => {
		if (this.#seen <= this.#saved) return;
		this.#saved = this.#seen;
		const isEnd = this.isOver && this.#seen === this.#board.steps;
		try {
			await this.match.watched(this.#seen);
			if (isEnd) this.#isCounted = true;
		} catch (error) {
			console.error(error);
		}
	};

	/** Whether the owner has opened the Head-to-Head */
	hasExtras = $derived.by(() => this.#shown.hasExtras);
	/** Whether the end shows it without a tap on a player */
	isDuel = $derived.by(() => this.hasExtras && this.players.length === 2);
	/** Null when there is none, or it is not known. After the end, this Match has to be in it. */
	headToHead = (player: number): HeadToHead | null => {
		const known = this.#headToHeads;
		return known?.isCounted === this.isOver ? known.all[player] : null;
	};
	/** For an effect. Asks for the Head-to-Head once it has a place on the screen, and again after the end. */
	compare = (): void => {
		const isCounted = this.#isCounted;
		const isShown = (this.person ?? this.me) !== this.me || (this.isDuel && this.isOver);
		if (!isShown || !this.hasExtras || isCounted !== this.isOver) return;
		if (!this.match.isReachable || this.#asked === isCounted) return;
		this.#asked = isCounted;
		untrack(() => this.match.headToHeads()).then((all) => {
			if (this.#asked !== isCounted) return;
			if (all) this.#headToHeads = { isCounted, all };
			else this.#asked = null;
		});
	};

	/** The own Turn, that it ends soon, the end, and that somebody wants to play again */
	#toNotice = $derived.by(() => {
		const { game, until } = this.#board;
		const { now } = this.clock;
		// A second later, so that it counts for the message as well
		const isLate = until !== null && now !== null && now > until - REMINDER + 1000;
		return [
			this.isMyTurn && game.turn,
			this.isMyTurn && !isQuick(this.settings) && isLate,
			this.isOver && 'over',
			this.next?.isOpen && this.next.isAsked && this.next.code
		]
			.filter(Boolean)
			.join();
	});

	/** For an effect. Says so when it happens in front of the player, who then needs no message. */
	keepLooking = (): void => {
		const news = this.#toNotice;
		const { isNotified } = this.match.account;
		untrack(() => {
			if (!isNotified || news === this.#noticed) return;
			this.#noticed = news;
			if (news) this.match.sayLooking();
		});
	};

	/** For an effect */
	keepTime = () => this.clock.run(this.#visit);

	/** Returns whether every moment is known now. */
	#load = async (): Promise<boolean> => {
		if (this.film.end >= this.#board.steps) return true;
		const history = await this.match.history();
		if (history) this.film.fill(this.now, history);
		return !!history;
	};

	#recap(from: number): void {
		this.#recapFrom = from;
		this.#isFresh = true;
		this.#play(from, isQuick(this.settings) ? LONGEST_QUICK_RECAP : LONGEST_RECAP);
	}

	#play(from: number, longest: number): void {
		this.#opened = this.#board.steps;
		this.person = null;
		this.isPickingSecond = false;
		this.film.play(from, longest);
	}

	/** Ends a film that is playing. */
	skip = (): void => {
		if (!this.film.isPlaying) return;
		this.film.stop();
		this.#seen = this.#board.steps;
	};

	/** Whether the film is the Recap. Otherwise the player asked for it. */
	isRecap = $derived.by(() => this.film.isPlaying && this.film.from === this.#recapFrom);
	canShowAgain = $derived.by(() => this.film.at === null && this.#recapFrom !== null);
	showAgain = (): void => this.#recap(this.#recapFrom!);

	watchAll = async (): Promise<void> => {
		if (await this.#load()) this.playFrom(0);
	};
	playFrom = (at: number): void => {
		this.#recapFrom = null;
		this.#play(at, LONGEST_FILM);
	};
	lookBack = async (): Promise<void> => {
		if (!(await this.#load())) return;
		this.person = null;
		this.film.show(this.film.end);
	};

	/** The cell that the player wants to know about, until the next move */
	asked = $derived(this.#tap?.steps === this.#moment.steps ? this.#tap!.cell : null);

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
	/** The cell that the player picked for the second number of their next Extra Move */
	second = $derived.by(() => {
		if (this.#second === null || !hasExtraMove(this.mine)) return null;
		return this.#isEmpty(this.#second) ? this.#second : null;
	});
	/** Whether the player has to fill `now.second` */
	#owesSecond = $derived(this.isMyTurn && this.now.second !== null);
	canMark = $derived(
		this.isPlaying && (!this.now.hasOpenMarks || (!this.mine.owesNumber && !this.#owesSecond))
	);
	isMarking = $derived(this.#isMarking && this.canMark);
	/** Null when Enter is possible */
	missing: Missing | null = $derived.by(() => {
		const { selected } = this;
		if (!this.match.isReachable) return 'connection';
		if (this.#shown.isPaused) return 'break';
		if (this.mine.out) return 'out';
		if (this.isPickingSecond) return 'cell for later';
		if (selected === null || !this.#isEmpty(selected)) return 'cell';
		if (this.isMarking && !this.marks) return 'marks';
		if (!this.isMarking && !this.number) return 'number';
		if (!this.isMyTurn || this.isWaiting) return 'turn';
		if (this.#owesSecond) return selected === this.now.second ? null : 'second cell';
		return selected === this.second ? 'another cell' : null;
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
		if (this.isWaiting || !this.isKnown || this.film.at !== null) return;
		this.match.problem = this.person = null;
		this.#isFresh = false;
		if (this.isPickingSecond) {
			if (!this.#isEmpty(cell)) return;
			this.isPickingSecond = false;
			this.#second = cell;
			// A number that is ready for another cell stays
			if (cell === this.selected || !this.number) this.selected = null;
			return;
		}
		if (cell !== this.selected) this.#number = this.#marks = null;
		this.selected = cell;
		this.#tap = { cell, steps: this.#moment.steps };
		this.highlighted = this.now.cells[cell] || this.highlighted;
		// The news says in which Turn it was
		if (this.now.filledBy[cell] !== null) this.#load();
	};

	/** With the arrow keys */
	move = (x: number, y: number): void => {
		const at = this.isPickingSecond ? this.#pointer : this.selected;
		const from = this.cells[at ?? this.second ?? 0];
		const to = this.cells.find((cell) => cell.x === from.x + x && cell.y === from.y + y);
		if (!to) return;
		if (this.isPickingSecond) this.#pointer = to.index;
		else this.pick(to.index);
	};

	/** The Enter key picks a second cell too, because the arrow keys only move to it. */
	confirm = (): void => {
		if (!this.isPickingSecond) this.enter();
		else if (this.#pointer !== null) this.pick(this.#pointer);
	};

	/** 0 erases. The same number again takes it back. */
	press = (number: number): void => {
		const cell = this.selected;
		this.match.problem = this.person = null;
		if (!this.isPlaying || cell === null || !this.#isEmpty(cell)) return;
		if (number && !this.#canBe(number)) return;
		this.highlighted = number || null;
		if (!this.isMarking) this.#number = number === this.#number ? null : number;
		else if (this.now.hasOpenMarks) this.#marks = toggled(this.#openMarks(cell), number);
		else if (this.#secret) {
			const numbers = [...toggled(this.#secretMarks(cell), number)];
			this.#secret = this.#secret.with(cell, numbers);
			const others = this.#unsaved.filter((other) => other.cell !== cell);
			this.#unsaved = [...others, { cell, numbers }];
			this.#saving ??= setTimeout(this.#saveMarks, SAVE_MARKS);
		}
	};

	toggleMarks = (): void => {
		if (!this.canMark) return;
		this.#isMarking = !this.isMarking;
		this.#number = this.#marks = null;
	};

	/** Asks for the cell of the second number, or takes it back */
	toggleExtraMove = (): void => {
		if (!hasExtraMove(this.mine) || !this.isPlaying) return;
		this.isPickingSecond = !this.isPickingSecond && this.second === null;
		this.#pointer = this.isPickingSecond ? this.selected : null;
		this.#second = null;
	};

	enter = async (): Promise<void> => {
		const { selected, number, marks, now, isMarking } = this;
		const { steps } = this.#moment;
		const ready = { number: this.#number, marks: this.#marks, second: this.#second };
		if (this.missing || selected === null) return;
		const isDone = await this.match.play(
			now.turn,
			isMarking
				? { type: 'marks', cell: selected, numbers: marks! }
				: {
						type: 'number',
						cell: selected,
						number: number!,
						...(now.second === null && this.second !== null && { second: this.second })
					}
		);
		if (!isDone) return;
		if (!isMarking && this.#board.game.cells[selected] === number) this.onPlaced(number);
		// The backend knows that they have seen everything before it
		if (this.isPlaying) this.#saved = Math.max(this.#saved, steps + 1);
		this.#recapFrom = null;
		if (this.#second === ready.second) this.#second = null;
		// The player can have picked something else meanwhile
		if (this.selected === selected) {
			if (this.#number === ready.number) this.#number = null;
			if (this.#marks === ready.marks) this.#marks = null;
			// The second number of an Extra Move comes next
			if (this.#owesSecond) this.selected = this.now.second;
		}
		if (!this.canMark) this.#isMarking = false;
	};

	#saveMarks = async (): Promise<void> => {
		clearTimeout(this.#saving);
		this.#saving = undefined;
		const changed = this.#unsaved;
		if (!changed.length || this.isOver) return;
		try {
			await this.match.saveMarks(changed);
			this.#unsaved = this.#unsaved.filter((one) => !changed.includes(one));
		} catch (error) {
			console.error(error);
		}
	};

	/** Without those that are not possible any more */
	#secretMarks = (cell: number): number[] =>
		this.#secret?.[cell].filter((number) => canBe(this.now, cell, number)) ?? [];
	/** With what the player is changing */
	#openMarks = (cell: number): Iterable<number> =>
		cell === this.selected && this.#marks && this.film.at === null
			? this.#marks
			: this.now.marks[cell].map(({ number }) => number);

	/** For an effect. Only the own Turn has Hints, because nobody is stuck while others play. */
	keepHinting = (): (() => void) | undefined => {
		const canPlay = this.match.isReachable && !this.#shown.isPaused && !this.isWaiting;
		if (!this.settings.hasHints || !this.isNow || !this.isMyTurn || !canPlay) return;
		return watchStuck((isStuck) => (this.#isStuck = isStuck));
	};
	/** The cell that blinks: the first where only one number fits, and that the player can fill now */
	hint = $derived.by(() => {
		if (!this.#isStuck) return null;
		const { now, second } = this;
		const isNext = (cell: number) => (now.second === null ? cell !== second : cell === now.second);
		return this.cells.find(({ index }) => isNext(index) && isCertain(now, index)) ?? null;
	});

	// What the board shows

	colorOf = (player: number) => `var(--player-${this.players[player].colour})`;
	nameOf = (player: number) => (player === this.me ? 'You' : nameOf(this.players[player]));

	readonly cells: Cell[];
	selectedCell = $derived.by(() => {
		const cell = this.isPickingSecond ? this.#pointer : this.selected;
		return cell === null || this.film.at !== null ? null : this.cells[cell];
	});
	/** The cells of a Combo open one after the other. */
	glow = $derived.by(() => {
		if (this.last?.type !== 'number' || !this.last.isCorrect) return null;
		const { cell, opened } = this.last;
		return glowAfter(
			[cell, ...opened.map(({ cell }) => cell)].map((i) => ({
				cell: this.cells[i],
				finished: []
			})),
			this.film.at === null ? undefined : FILM_COMBO
		);
	});

	/** Whether somebody else filled this cell in the Recap that has just ended */
	#isNew(cell: number): boolean {
		if (!this.#isFresh || this.film.at !== null || this.#recapFrom === null) return false;
		const { filledBy } = this.now;
		const before = this.film.moments[this.#recapFrom];
		return !before?.game.cells[cell] && filledBy[cell] !== null && filledBy[cell] !== this.me;
	}

	look(cell: number): Omit<ShownCell, 'x' | 'y'> {
		const { now, person, last } = this;
		const player = now.filledBy[cell];
		const isPrepared = cell === this.selected && !!this.number && this.film.at === null;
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
				isNew: person === null && this.#isNew(cell),
				isTheirs: person === null ? null : player === person
			}
		};
	}

	#frameOf(cell: number): MatchLook['frame'] {
		if (this.#isEmpty(cell)) {
			const own = this.colorOf(this.me);
			if (cell === this.now.second) return { kind: 'second', color: this.colorOf(this.current!) };
			if (this.isPickingSecond) return { kind: 'choice', color: own };
			if (cell === this.second && this.film.at === null) return { kind: 'second', color: own };
		}
		const { last } = this;
		if (this.person !== null || (last?.type !== 'number' && last?.type !== 'marks')) return null;
		const color = this.colorOf(last.player);
		if (cell === last.cell) return { kind: 'entered', color };
		const isOpened = last.type === 'number' && last.opened.some((opened) => opened.cell === cell);
		return isOpened ? { kind: 'opened', color } : null;
	}
}
