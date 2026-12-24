import type { ClientInit } from '@sveltejs/kit/hooks';
import { account } from '#lib/account.svelte.ts';
import { leaveOldAddress, receiveData, watchOtherTabs } from '#lib/moving.ts';

// Runs before the game starts
export const init: ClientInit = async () => {
	try {
		await receiveData();
		await leaveOldAddress();
		watchOtherTabs();
		account?.open(); // The game does not wait for it
	} catch (error) {
		// Whatever happens here, the game has to open
		console.error(error);
	}
};
