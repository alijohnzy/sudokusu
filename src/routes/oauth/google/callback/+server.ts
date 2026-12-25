import { error, redirect } from '@sveltejs/kit';
import { PUBLIC_CONVEX_SITE_URL } from '$app/env/private';

/**
 * Google sends players here, and they go on to the backend, which sends them back to the game. So
 * Google shows them the address of the game, and it stays the same when the backend moves.
 */
export function GET({ url }) {
	if (!PUBLIC_CONVEX_SITE_URL) error(404);
	redirect(302, PUBLIC_CONVEX_SITE_URL + url.pathname + url.search, {
		external: [new URL(PUBLIC_CONVEX_SITE_URL).origin]
	});
}
