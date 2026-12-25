import { error } from '@sveltejs/kit';
import { account } from '#lib/account.svelte.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = async () => {
	if (!account) error(404);
	const hasMatches = await account
		.ask((client, api) => client.query(api.matches.exist, {}))
		.catch(() => error(408, 'Matches need a connection. Please try again later.'));
	if (!hasMatches) error(404);
	return { account };
};
