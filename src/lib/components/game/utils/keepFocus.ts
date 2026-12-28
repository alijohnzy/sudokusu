import { on } from 'svelte/events';

/** For an element with keys: after a click on one of them, the keyboard goes on where it was. */
export const keepFocus = (node: HTMLElement) =>
	on(node, 'mousedown', (event) => event.preventDefault());
