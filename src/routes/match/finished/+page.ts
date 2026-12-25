import { error } from '@sveltejs/kit';
import { account } from '#lib/account.svelte.ts';
import { hasMatches } from '#lib/hasMatches.svelte.ts';
import { askForMatches } from '../askForMatches.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = async () => {
	if (!account) error(404);
	if (!hasMatches()) await askForMatches(account);
	return { account };
};
