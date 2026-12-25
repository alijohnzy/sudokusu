import { localDayOf } from '#lib/rules/daily.ts';
import { isSnowTime } from '#lib/rules/holidays.ts';
import { watchTime } from './day.svelte.ts';

const KEY = 'effects';

/** The snow and the leaves. Everything else that moves says something about the game. */
class Effects {
	isOn = $state(localStorage.getItem(KEY) !== 'off');
	/** Whether it snows behind the menus */
	isSnowTime = $derived.by(() => {
		watchTime();
		return isSnowTime(localDayOf(Date.now()));
	});

	toggle() {
		this.isOn = !this.isOn;
		if (this.isOn) localStorage.removeItem(KEY);
		else localStorage.setItem(KEY, 'off');
	}
}

export const effects = new Effects();
