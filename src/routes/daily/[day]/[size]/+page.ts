import { error } from '@sveltejs/kit';
import { account } from '#lib/account.svelte.ts';
import { findLevel } from '#lib/components/game/ts/daily.svelte.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params }) => {
	const level = await findLevel(`/daily/${params.day}/${params.size}`, account).catch(() =>
		error(408, 'This Level needs a connection. Please try again later.')
	);
	if (!level) error(404);
	return { level };
};
