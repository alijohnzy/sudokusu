import { error } from '@sveltejs/kit';
import { account } from '#lib/account.svelte.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = () => {
	if (!account) error(404);
	return { account };
};
