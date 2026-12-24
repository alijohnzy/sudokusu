import { MediaQuery } from 'svelte/reactivity';
import { browser } from '$app/env';

// src/app.html reads this too, before the first paint
const KEY = 'theme';

const device = new MediaQuery('(prefers-color-scheme: dark)');

class Theme {
	/** What the player picked, or null to follow the device */
	#choice: string | null = $state(browser ? localStorage.getItem(KEY) : null);

	isDark = $derived(this.#choice ? this.#choice === 'dark' : device.current);

	toggle() {
		const isDark = !this.isDark;
		// Back to what the device shows means following it again
		this.#choice = isDark === device.current ? null : isDark ? 'dark' : 'light';
		if (this.#choice) localStorage.setItem(KEY, this.#choice);
		else localStorage.removeItem(KEY);
	}
}

export const theme = new Theme();
