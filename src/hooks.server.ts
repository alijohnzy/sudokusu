import type { RequestEvent } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { PUBLIC_CONVEX_URL } from '$app/env/public';
import { dayOf } from '#lib/rules/daily.ts';
import { isHatTime } from '#lib/rules/holidays.ts';
import { LEVEL_SIZES } from '#lib/rules/level.ts';
import { inSymbols } from '#lib/rules/symbols.ts';

export const handle: Handle = ({ event, resolve }) => {
	const card = cardOf(event);
	const hasHat = isHatTime(dayOf(Date.now()));
	return resolve(event, {
		transformPageChunk: ({ html }) =>
			(hasHat ? html.replace('/ios/64.png', '/christmas/64.png') : html).replace(
				'</head>',
				`${card}</head>`
			)
	});
};

/**
 * What a chat shows for the link of a Level or a Match. The game itself runs only in the browser, and
 * chats do not run it.
 */
function cardOf(event: RequestEvent): string {
	const preview = previewOf(event);
	if (!preview) return '';

	const { title, text, picture } = preview;
	return `
		<meta property="og:type" content="website" />
		<meta property="og:site_name" content="SudokuSu" />
		<meta property="og:title" content="${title}" />
		<meta property="og:description" content="${text}" />
		<meta property="og:image" content="${event.url.origin}/preview/${picture}.png" />
		<meta property="og:image:width" content="1200" />
		<meta property="og:image:height" content="630" />
		<meta name="twitter:card" content="summary_large_image" />
	`;
}

function previewOf({ route, params }: RequestEvent) {
	// The same for every Match, because chats keep old previews, and anyone in there sees them
	if (route.id === '/match/[code]' && PUBLIC_CONVEX_URL)
		return {
			title: 'SudokuSu: a Match',
			text: 'Take turns on one board. Are you in?',
			picture: 'match'
		};

	const isLevel = route.id === '/classic/[size]/[[symbols=symbols]]/[board]';
	const size = LEVEL_SIZES.find((size) => isLevel && params.size === `${size}x${size}`);
	if (!size) return null;
	// Never the board, because players see it only after Start
	return {
		title: `SudokuSu: a ${size}×${size} Level${inSymbols(params.symbols ?? null)}`,
		text: 'Same board for everyone. Can you beat it?',
		picture: `${size}x${size}`
	};
}
