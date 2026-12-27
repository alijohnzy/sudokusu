import { account } from '#lib/account.svelte.ts';
import type { Size } from '#lib/rules/board.ts';
import { localDayOf } from '#lib/rules/daily.ts';
import { seasonOn } from '#lib/rules/holidays.ts';
import {
	isSymbolSet,
	playerLevelFor,
	SYMBOL_SETS,
	unlockedBetween,
	type SymbolSet
} from '#lib/rules/symbols.ts';
import { playerLevel } from '#lib/rules/xp.ts';
import { watchTime } from './day.svelte.ts';

const KEY = 'symbols';
/** The last season in which the player picked the Symbols of its holiday */
const TRIED = 'symbols-tried';
/** The highest Player Level whose pictures the player has picked */
const TRIED_LEVEL = 'pictures-tried';
/** Whether the player last took numbers on a Daily Level */
const DAILY = 'daily-numbers';

/** What the game offers. Without a backend there are no Player Levels, so nobody could unlock the others. */
export const OFFERED_SETS = SYMBOL_SETS.filter((set) => account || !playerLevelFor(set));

class ChosenSymbols {
	#chosen: SymbolSet | null = $state(null);
	#tried: string | null = $state(localStorage.getItem(TRIED));
	#triedLevel = $state(Number(localStorage.getItem(TRIED_LEVEL)));
	/** Nobody has one while signed out */
	#level = $derived(account?.xp === undefined ? 0 : playerLevel(account.xp).level);
	#season = $derived.by(() => {
		watchTime();
		return seasonOn(localDayOf(Date.now()));
	});

	/** Whether the player can begin games with these. Boards that others have made open anyway. */
	isUnlocked = (set: SymbolSet): boolean => (playerLevelFor(set) ?? 0) <= this.#level;
	/** What new games show, until the player picks something else. Null for numbers. */
	current = $derived(this.#chosen && this.isUnlocked(this.#chosen) ? this.#chosen : null);

	/**
	 * What the start page offers to try: the Symbols of a holiday that is near, or else the newest pictures
	 * that the player has unlocked. Null when they have tried them.
	 */
	suggested = $derived.by(() => {
		const suggested =
			this.#season && this.#season.name !== this.#tried
				? this.#season.symbols
				: unlockedBetween(this.#triedLevel, this.#level).at(-1);
		return suggested && suggested !== this.current ? suggested : null;
	});

	/** Whether Daily Levels start with numbers in place of their Symbols, for less XP */
	wantsNumbers = $state(localStorage.getItem(DAILY) === 'true');

	constructor() {
		const saved = localStorage.getItem(KEY);
		if (isSymbolSet(saved)) this.#chosen = saved;
	}

	choose(symbols: SymbolSet | null) {
		this.#chosen = symbols;
		if (symbols) localStorage.setItem(KEY, symbols);
		else localStorage.removeItem(KEY);
		if (!symbols) return;

		const needed = playerLevelFor(symbols) ?? 0;
		if (needed > this.#triedLevel) {
			this.#triedLevel = needed;
			localStorage.setItem(TRIED_LEVEL, String(needed));
		}
		if (symbols !== this.#season?.symbols) return;
		this.#tried = this.#season.name;
		localStorage.setItem(TRIED, this.#tried);
	}

	chooseForDaily(wantsNumbers: boolean) {
		this.wantsNumbers = wantsNumbers;
		if (wantsNumbers) localStorage.setItem(DAILY, 'true');
		else localStorage.removeItem(DAILY);
	}

	/** The smallest board is there to learn the game, so it always has numbers. */
	for(size: Size): SymbolSet | null {
		return size === 2 ? null : this.current;
	}
}

export const chosenSymbols = new ChosenSymbols();
