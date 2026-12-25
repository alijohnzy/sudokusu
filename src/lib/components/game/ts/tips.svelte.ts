import { untrack } from 'svelte';
import { hasExtraMove } from '#lib/rules/match.ts';
import type { MatchGame } from './matchGame.svelte.ts';

export type TipName =
	'turn' | 'extra' | 'open' | 'secret' | 'combo' | 'mistake' | 'symbols' | 'order';

/** The part of the screen that a tip is about */
type TipTarget = 'board' | 'extra move' | 'marks' | 'numbers' | 'players';

const FRAME = 'rounded-md outline-3 outline-offset-2 outline-blue-600 dark:outline-blue-400';

/** The tips that this device has shown. Nothing about them goes to the account. */
const SEEN = 'match-tips';
/** How long a tip stays while others play, in milliseconds */
const TIME = 7000;
/** One that had to go earlier than this comes again. */
const SHORTEST = 2500;

const seenBefore = (): TipName[] => JSON.parse(localStorage.getItem(SEEN) ?? '[]');

/**
 * Explains each rule of a Match the first time it matters, once per device. There is never more than
 * one tip, and nobody has to tap it away: on the player's own Turn it stays until they have played.
 */
export class Tips {
	#name: TipName | null = $state(null);
	/** Also those that did not stay long enough to count, while they are on the screen */
	#known = seenBefore();
	/** The own Turn in which the tip came, or null while others play */
	#turn: number | null = null;
	#since = 0;
	/** How many Steps there were at the last tip about others. The next one waits for a new Step. */
	#steps = -1;
	#timer: ReturnType<typeof setTimeout> | undefined;

	constructor(private game: MatchGame) {}

	/** The own Turn, or null */
	#ownTurn = $derived.by(() => (this.game.isMyTurn ? this.game.now.turn : null));
	/** Something else is more important now, or the player does not take part. */
	#isQuiet = $derived.by(() => {
		const { game } = this;
		const { mine, film, missing } = game;
		if (!game.isKnown || game.isAway || !game.isPlaying || game.isWaiting) return true;
		if (film.at !== null || missing === 'connection' || missing === 'break') return true;
		return game.isMyTurn && (mine.missedLast || mine.owesNumber);
	});
	#marksTip: TipName = $derived.by(() => (this.game.now.hasOpenMarks ? 'open' : 'secret'));

	/** What the player can do now, with the most important first */
	#own = $derived.by(() => {
		const { isMyTurn, isMarking, mine } = this.game;
		const tips: TipName[] = [];
		if (isMyTurn) tips.push('turn');
		if (isMyTurn && hasExtraMove(mine)) tips.push('extra');
		if (isMarking) tips.push(this.#marksTip);
		return tips;
	});
	/** What others do, and what has just happened */
	#others = $derived.by(() => {
		const { last, news, settings } = this.game;
		const tips: TipName[] = [];
		if (news && last?.type === 'number') {
			if (!last.isCorrect) tips.push('mistake');
			else if (last.opened.length) tips.push('combo');
		}
		if (settings.symbols) tips.push('symbols');
		return [...tips, 'order' as const];
	});

	/** For an effect */
	keepUp = (): void => {
		const isQuiet = this.#isQuiet;
		const turn = this.#ownTurn;
		const { steps, isMarking } = this.game;
		const [own, others] = [this.#own, this.#others];
		untrack(() => {
			const isAboutMarks = this.#name === this.#marksTip;
			if (isQuiet || turn !== this.#turn || (isAboutMarks && !isMarking)) this.#end();
			if (isQuiet) return;
			const isNew = (name: TipName) => !this.#known.includes(name);
			const next = own.find(isNew);
			if (next) return this.#start(next);
			if (this.#name || turn !== null || steps === this.#steps) return;
			const other = others.find(isNew);
			if (!other) return;
			this.#steps = steps;
			this.#start(other);
		});
	};

	/** For an effect */
	open = () => () => this.#end();

	#start(name: TipName): void {
		// Something better to know came, and this one has been there
		if (this.#name) this.#remember(this.#name);
		clearTimeout(this.#timer);
		this.#name = name;
		this.#known = [...this.#known, name];
		this.#turn = this.game.isMyTurn ? this.game.now.turn : null;
		this.#since = performance.now();
		if (this.#turn === null) this.#timer = setTimeout(() => this.#end(), TIME);
	}

	#end(): void {
		const name = this.#name;
		if (!name) return;
		clearTimeout(this.#timer);
		this.#name = null;
		const hasPlayed = this.#turn !== null && this.game.now.turn !== this.#turn;
		const waitsForTurn = name === 'turn' || name === 'extra';
		const wasThere = !waitsForTurn && performance.now() - this.#since >= SHORTEST;
		if (hasPlayed || wasThere) this.#remember(name);
		else this.#known = this.#known.filter((known) => known !== name);
	}

	/** Another tab can have shown others. */
	#remember(name: TipName): void {
		const others = seenBefore().filter((seen) => seen !== name);
		localStorage.setItem(SEEN, JSON.stringify([...others, name]));
	}

	/** The tip on the screen. What the player has just asked for with a tap comes first. */
	shown = $derived.by(() => {
		const { match, person, asked, now } = this.game;
		const isAsked = person !== null || (asked !== null && now.filledBy[asked] !== null);
		return isAsked || match.problem ? null : this.#name;
	});

	#target: TipTarget | null = $derived.by(() => {
		const { game } = this;
		switch (this.shown) {
			case 'turn':
				return 'board';
			case 'extra':
				return game.isPickingSecond || game.second !== null || game.now.second !== null
					? 'board'
					: 'extra move';
			case 'open':
			case 'secret':
				return 'marks';
			case 'symbols':
				return 'numbers';
			case 'order':
				return 'players';
			default:
				return null;
		}
	});
	/** The blue frame around what the tip is about */
	frame = (target: TipTarget): string => (target === this.#target ? FRAME : '');
}
