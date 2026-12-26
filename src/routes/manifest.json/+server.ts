import { isHatTime } from '#lib/rules/holidays.ts';
import { json } from '@sveltejs/kit';
import { dayOf } from '#lib/rules/daily.ts';
import type { RequestHandler } from './$types';
import manifest from './manifest.json';

const HATS = [48, 72, 96, 144, 192, 512].map((size) => ({
	src: `/christmas/${size}.png`,
	sizes: `${size}x${size}`,
	type: 'image/png'
}));

/**
 * What a phone or computer needs to install the game. Around Christmas the icon wears a hat.
 *
 * Android looks here again when somebody opens the installed game, and only takes another icon when it
 * has another address. Chrome does that without asking as long as less than a tenth of the picture
 * changes, so keep the hat small.
 */
export const GET: RequestHandler = () =>
	json(isHatTime(dayOf(Date.now())) ? { ...manifest, icons: HATS } : manifest, {
		headers: {
			'content-type': 'application/manifest+json',
			// The season can end while this version is live
			'cache-control': 'public, max-age=0, s-maxage=3600'
		}
	});
