import type { Size } from '#lib/rules/board.ts';
import { localDayOf } from '#lib/rules/daily.ts';
import { seasonOn } from '#lib/rules/holidays.ts';
import { isSymbolSet, type SymbolSet } from '#lib/rules/symbols.ts';
import { watchTime } from './day.svelte.ts';

const KEY = 'symbols';
/** The last season in which the player picked the Symbols of its holiday */
const TRIED = 'symbols-tried';

class ChosenSymbols {
	/** What new games show, until the player picks something else. Null for numbers. */
	current: SymbolSet | null = $state(null);
	#tried: string | null = $state(localStorage.getItem(TRIED));
	#season = $derived.by(() => {
		watchTime();
		return seasonOn(localDayOf(Date.now()));
	});
	/** The Symbols of a holiday that is near. Null when the player has them or tried them this season. */
	suggested = $derived.by(() => {
		if (!this.#season || this.#season.name === this.#tried) return null;
		return this.#season.symbols === this.current ? null : this.#season.symbols;
	});

	constructor() {
		const saved = localStorage.getItem(KEY);
		if (isSymbolSet(saved)) this.current = saved;
	}

	choose(symbols: SymbolSet | null) {
		this.current = symbols;
		if (symbols) localStorage.setItem(KEY, symbols);
		else localStorage.removeItem(KEY);
		if (!symbols || symbols !== this.#season?.symbols) return;
		this.#tried = this.#season.name;
		localStorage.setItem(TRIED, this.#tried);
	}

	/** The smallest board is there to learn the game, so it always has numbers. */
	for(size: Size): SymbolSet | null {
		return size === 2 ? null : this.current;
	}
}

export const chosenSymbols = new ChosenSymbols();
