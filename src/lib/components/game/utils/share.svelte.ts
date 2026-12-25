import { readDaily } from '#lib/rules/daily.ts';
import type { LevelPath } from '#lib/rules/level.ts';
import { inSymbols, isSymbolSet } from '#lib/rules/symbols.ts';
import { dayName } from './day.svelte.ts';

/** How long "Link copied" stays, in milliseconds */
const NOTICE = 4000;

// Not in the button, because the game can move to the address of its Level while it is shared
let last = $state.raw<{ path: LevelPath; isCopied: boolean } | null>(null);

/** Whether the link was just copied, or null when there is nothing to tell. */
export const wasCopied = (path: LevelPath) => (last?.path === path ? last.isCopied : null);

/** Opens the share menu of a phone. A computer copies the link. */
export async function shareLink(path: LevelPath): Promise<void> {
	last = null;
	const url = location.origin + path;
	const daily = readDaily(path);
	const [, , size, symbols] = path.split('/');
	const text = daily
		? `SudokuSu: the ${daily.size}×${daily.size} Level of ${dayName(daily.day)}. Can you beat me?`
		: `SudokuSu: a ${size.replace('x', '×')} Level${inSymbols(isSymbolSet(symbols) ? symbols : null)}. Same board for everyone. Can you beat it?`;

	if (navigator.share && matchMedia('(pointer: coarse)').matches) {
		try {
			return await navigator.share({ text, url });
		} catch (error) {
			if ((error as DOMException).name === 'AbortError') return; // The player closed the menu
		}
	}
	const isCopied = await navigator.clipboard.writeText(url).then(
		() => true,
		() => false
	);
	const notice = (last = { path, isCopied });
	if (isCopied) setTimeout(() => last === notice && (last = null), NOTICE);
}
