import { untrack } from 'svelte';
import { on } from 'svelte/events';
import type { Account } from '#lib/account.svelte.ts';
import { getPlayer } from '../ts';
import { watchTime } from './day.svelte.ts';

/**
 * Asks the backend for something that is not live, whenever the answer can be another one: at first,
 * when the account or its Results change, and when the player comes back to the page. While `isWaiting`,
 * it asks every now and then. For the start of a component.
 */
export function keepAsking(
	account: () => Account,
	isWaiting: () => boolean,
	ask: () => void
): void {
	const player = getPlayer();
	const askIfVisible = () => {
		if (!document.hidden) ask();
	};
	$effect(() => {
		const { connection, nickname, isReachable } = account();
		void [connection, nickname, isReachable, player.sync.waitingGames];
		if (isWaiting()) watchTime();
		untrack(askIfVisible);
	});
	$effect(() => on(document, 'visibilitychange', askIfVisible));
}
