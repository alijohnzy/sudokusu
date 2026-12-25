import { error } from '@sveltejs/kit';
import type { Account } from '#lib/account.svelte.ts';
import { learnMatches } from '#lib/hasMatches.svelte.ts';

/** Until the owner opens Matches, their pages do not exist. */
export async function askForMatches(account: Account): Promise<void> {
	const areOpen = await account
		.ask((client, api) => client.query(api.matches.exist, {}))
		.catch(() => error(408, 'Matches need a connection. Please try again later.'));
	learnMatches(areOpen);
	if (!areOpen) error(404);
}
