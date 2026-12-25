import { untrack } from 'svelte';
import { on } from 'svelte/events';
import { hasExtraMove } from '#lib/rules/match.ts';
import type { MatchGame } from './matchGame.svelte.ts';

export type TipName =
	'turn' | 'extra' | 'open' | 'secret' | 'hints' | 'combo' | 'mistake' | 'symbols' | 'order';

/** The part of the screen that a tip is about */
type TipTarget = 'board' | 'extra move' | 'marks' | 'numbers' | 'players';

const FRAME = 'rounded-md outline-3 outline-blue-600 dark:outline-blue-400';

/** The tips that this device does not show again. Nothing about them goes to the account. */
const READ = 'match-tips';
/** How long a tip stays while others play, in milliseconds */
const TIME = 7000;
/** One that had to go earlier than this comes again. */
const SHORTEST = 2500;

const readBefore = (): TipName[] => JSON.parse(localStorage.getItem(READ) ?? '[]');

/** These stay until the player has played, and only then they count as read. */
const isAboutTurn = (name: TipName | null) => name === 'turn' || name === 'extra';

/**
 * Explains each rule of a Match the first time it matters, once per device. There is never more than
 * one tip, and nobody has to tap it away.
 */
export class Tips {
	#read = $state.raw(readBefore());
	/** What has happened in front of the player, with the newest first */
	#met: TipName[] = [];
	/** The tip about what others do or what has happened */
	#passing: TipName | null = $state(null);
	/** How many Steps there were when it came. The next one waits for a new Step. */
	#steps = -1;

	/** The tip at the last look, how long the player could read it before that, and since when now */
	#before: TipName | null = null;
	#time = 0;
	#since: number | null = null;
	#timer: ReturnType<typeof setTimeout> | undefined;
	/** The own Turn in which the player saw a tip about it */
	#turn: { name: TipName; turn: number } | null = null;

	constructor(private game: MatchGame) {}

	/** Something else is more important now, or the player does not take part. */
	#isQuiet = $derived.by(() => {
		const { game } = this;
		const { mine, missing } = game;
		if (!game.isNow || !game.isPlaying || game.isWaiting) return true;
		if (missing === 'connection' || missing === 'break') return true;
		return mine.missedLast || (game.isMyTurn && mine.owesNumber);
	});

	/** What the player can do now, with the most important first */
	#own = $derived.by(() => {
		const { isMyTurn, isMarking, mine, now, hints } = this.game;
		const tips: TipName[] = [];
		if (isMarking) tips.push(now.hasOpenMarks ? 'open' : 'secret');
		if (isMyTurn) tips.push('turn');
		if (isMyTurn && (hasExtraMove(mine) || now.second !== null)) tips.push('extra');
		if (hints.length) tips.push('hints');
		return tips.find(this.#isNew) ?? null;
	});
	#isNew = (name: TipName) => !this.#read.includes(name);

	#tip = $derived.by(() => {
		if (this.#isQuiet) return null;
		return this.#own ?? (this.game.isMyTurn ? null : this.#passing);
	});
	/** What the player has just asked for with a tap comes first. */
	#isAsked = $derived.by(() => {
		const { person, asked, now } = this.game;
		if (person !== null) return true;
		return asked !== null && (now.filledBy[asked] !== null || now.marks[asked].length > 0);
	});
	#hasPlace = $derived.by(() => !this.#isAsked && !this.game.match.problem);
	/** The tip on the screen */
	shown = $derived(this.#hasPlace ? this.#tip : null);

	/** For an effect. A window can cover the tip, and then nobody reads it. */
	keepUp = (isCovered: boolean): void => {
		const { game } = this;
		const { isNow, isMyTurn, isOver, steps, last, news, now, mine } = game;
		const name = this.#tip;
		const canRead = this.#hasPlace && !isCovered;
		const isFree = canRead && !name && !this.#isQuiet && !isMyTurn;
		untrack(() => {
			if (news !== null && last?.type === 'number') {
				if (!last.isCorrect) this.#meet('mistake');
				else if (last.opened.length) this.#meet('combo');
			}
			this.#watch(name, canRead, !isMyTurn);

			if (this.#turn && isNow && (now.turn !== this.#turn.turn || isOver)) {
				const hasPlayed = isOver ? last?.player === game.me : !mine.missedLast;
				if (hasPlayed) this.#remember(this.#turn.name);
				this.#turn = null;
			}
			if (name && canRead && isAboutTurn(name)) this.#turn = { name, turn: now.turn };

			if (!isFree || steps === this.#steps) return;
			const others = [...this.#met, ...(game.settings.symbols ? ['symbols' as const] : [])];
			this.#passing = [...others, 'order' as const].find(this.#isNew) ?? null;
			if (this.#passing) this.#steps = steps;
		});
	};

	#meet(name: TipName): void {
		this.#met = [name, ...this.#met.filter((other) => other !== name)];
	}

	/** Counts how long the player could read the tip, and lets it go by itself while others play. */
	#watch(name: TipName | null, canRead: boolean, isPassing: boolean): void {
		clearTimeout(this.#timer);
		if (this.#since !== null) this.#time += performance.now() - this.#since;
		if (name !== this.#before) {
			const before = this.#before;
			if (before && !isAboutTurn(before) && this.#time >= SHORTEST) this.#remember(before);
			if (before === this.#passing) this.#passing = null;
			this.#time = 0;
			this.#before = name;
		}
		this.#since = name && canRead ? performance.now() : null;
		if (this.#since !== null && isPassing && !isAboutTurn(name))
			this.#timer = setTimeout(() => this.#remember(name!), TIME - this.#time);
	}

	#remember(name: TipName): void {
		// Another tab can have shown others
		this.#read = [...readBefore().filter((read) => read !== name), name];
		localStorage.setItem(READ, JSON.stringify(this.#read));
		if (name === this.#passing) this.#passing = null;
	}

	/** For an effect */
	open = (): (() => void) => {
		const stop = on(window, 'storage', ({ key }) => {
			if (key === READ) this.#read = readBefore();
		});
		return () => {
			stop();
			this.#watch(null, false, false);
		};
	};

	#target: TipTarget | null = $derived.by(() => {
		const { game } = this;
		switch (this.shown) {
			case 'turn':
			case 'hints':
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
	/** The blue frame around what the tip is about. The players are close to its text. */
	frame = (target: TipTarget): string => {
		if (target !== this.#target) return '';
		return `${FRAME} ${target === 'players' ? 'outline-offset-0' : 'outline-offset-2'}`;
	};
}
