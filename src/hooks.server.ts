import type { Handle } from '@sveltejs/kit/hooks';
import { LEVEL_SIZES } from '#lib/rules/level.ts';
import { SYMBOLS } from '#lib/rules/symbols.ts';

/**
 * Adds what a chat shows for the link of a Level. The game itself runs only in the browser, and chats
 * do not run it. The board is never part of this, because players see it only after Start.
 */
export const handle: Handle = ({ event, resolve }) => {
	const isLevel = event.route.id === '/classic/[size]/[[symbols=symbols]]/[board]';
	const size = LEVEL_SIZES.find((size) => isLevel && event.params.size === `${size}x${size}`);
	if (!size) return resolve(event);

	const { symbols } = event.params;
	const title = `SudokuSu: a ${size}×${size} Level${symbols ? ` with ${SYMBOLS[symbols as keyof typeof SYMBOLS].name} Symbols` : ''}`;
	const text = 'Same board for everyone. Can you beat it?';
	const card = `
		<meta property="og:type" content="website" />
		<meta property="og:site_name" content="SudokuSu" />
		<meta property="og:title" content="${title}" />
		<meta property="og:description" content="${text}" />
		<meta property="og:image" content="${event.url.origin}/preview/${size}x${size}.png" />
		<meta property="og:image:width" content="1200" />
		<meta property="og:image:height" content="630" />
		<meta name="twitter:card" content="summary_large_image" />
	`;
	return resolve(event, {
		transformPageChunk: ({ html }) => html.replace('</head>', `${card}</head>`)
	});
};
