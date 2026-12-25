import { error } from '@sveltejs/kit';
import { readLevel } from '#lib/rules/level.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = ({ params }) => {
	const level = readLevel(params.size, params.board, params.symbols);
	if (level === 'broken') error(400, 'This link is damaged. Copy it again, or ask for a new one.');
	if (level === 'unfair') error(400, 'This board is not fair to compete on, so it does not open.');
	return { level };
};
