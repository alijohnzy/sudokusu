import { browser } from '$app/env';

/** Remembered, so that the start page looks the same before the backend has answered */
const HAS_MATCHES = 'has-matches';

let isKnown = $state(browser && !!localStorage.getItem(HAS_MATCHES));

/** Whether the owner has opened Matches, as far as this device knows */
export const hasMatches = () => isKnown;

/** From any answer of the backend that says so */
export function learnMatches(areOpen: boolean): void {
	if (areOpen === isKnown) return;
	isKnown = areOpen;
	if (areOpen) localStorage.setItem(HAS_MATCHES, 'yes');
	else localStorage.removeItem(HAS_MATCHES);
}
