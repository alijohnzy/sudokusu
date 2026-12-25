import { error } from '@sveltejs/kit';
import { account } from '#lib/account.svelte.ts';
import { readCode } from '#lib/rules/matchSettings.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = ({ params }) => {
	const code = readCode(params.code);
	if (!account || !code) error(404);
	return { account, code };
};
