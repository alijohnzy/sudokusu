import { localDayOf } from '#lib/rules/daily.ts';
import { fallingOn } from '#lib/rules/holidays.ts';
import { watchTime } from './day.svelte.ts';

const KEY = 'effects';

/** The snow, the leaves and the petals. Everything else that moves says something about the game. */
class Effects {
	isOn = $state(localStorage.getItem(KEY) !== 'off');
	/** What falls everywhere now, by the pictures that it belongs to */
	everywhere = $derived.by(() => {
		watchTime();
		return fallingOn(localDayOf(Date.now()));
	});

	toggle() {
		this.isOn = !this.isOn;
		if (this.isOn) localStorage.removeItem(KEY);
		else localStorage.setItem(KEY, 'off');
	}
}

export const effects = new Effects();
