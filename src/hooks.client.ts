import type { ClientInit } from '@sveltejs/kit/hooks';
import { leaveOldAddress, receiveData, watchOtherTabs } from '#lib/moving.ts';

// Runs before the game starts
export const init: ClientInit = async () => {
	try {
		await receiveData();
		await leaveOldAddress();
		watchOtherTabs();
	} catch (error) {
		// Whatever happens here, the game has to open
		console.error(error);
	}
};
