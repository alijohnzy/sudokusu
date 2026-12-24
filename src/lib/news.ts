// Which "What's new" a player has read. The text is in WhatsNew.svelte.

const KEY = 'whats-new';
/** Raise this together with a new text */
const RELEASE = '1';

/** True after an update, until the player has read what changed. For someone new nothing changed. */
export function hasNews(): boolean {
	// Every version leaves this behind on the first visit
	const isNewPlayer = !localStorage.getItem('gamemode-size');
	if (isNewPlayer) markNewsRead();
	return localStorage.getItem(KEY) !== RELEASE;
}

export function markNewsRead() {
	localStorage.setItem(KEY, RELEASE);
}

export function markNewsUnread() {
	localStorage.removeItem(KEY);
}
