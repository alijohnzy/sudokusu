import { MediaQuery } from 'svelte/reactivity';
import { browser } from '$app/env';

// src/app.html reads this too, before the first paint
const KEY = 'theme';

/** The colours of the page. The first two are also in src/app.html, for the first paint. */
const COLOURS = {
	playing: { light: '#fefce8', dark: '#101828' },
	marking: { light: '#f0fdf4', dark: '#08130b' }
};

const device = new MediaQuery('(prefers-color-scheme: dark)');

class Theme {
	/** What the player picked, or null to follow the device */
	#choice: string | null = $state(browser ? localStorage.getItem(KEY) : null);

	isDark = $derived(this.#choice ? this.#choice === 'dark' : device.current);

	#isMarking = $state(false);

	/** What the page looks like now, so that the phone can give its own bar the same colour */
	colour = $derived(
		COLOURS[this.#isMarking ? 'marking' : 'playing'][this.isDark ? 'dark' : 'light']
	);

	/** For an effect of a page that is green while the player makes Pencil Marks */
	showMarking(isMarking: boolean) {
		this.#isMarking = isMarking;
		return () => (this.#isMarking = false);
	}

	toggle() {
		const isDark = !this.isDark;
		// Back to what the device shows means following it again
		this.#choice = isDark === device.current ? null : isDark ? 'dark' : 'light';
		if (this.#choice) localStorage.setItem(KEY, this.#choice);
		else localStorage.removeItem(KEY);
	}
}

export const theme = new Theme();
