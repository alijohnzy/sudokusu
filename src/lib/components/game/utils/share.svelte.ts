import { readDaily } from '#lib/rules/daily.ts';
import type { LevelPath } from '#lib/rules/level.ts';
import { matchName, type MatchPath, type MatchSettings } from '#lib/rules/matchSettings.ts';
import { inSymbols, isSymbolSet } from '#lib/rules/symbols.ts';
import { dayName } from './day.svelte.ts';

/** How long "Link copied" stays, in milliseconds */
const NOTICE = 4000;

// Not in the button, because the game can move to the address of its Level while it is shared
let last = $state.raw<{ text: string; isCopied: boolean } | null>(null);

export const linkTo = (path: LevelPath | MatchPath) => location.origin + path;

/** Whether this text was just copied, or null when there is nothing to tell. */
export const wasCopied = (text: string) => (last?.text === text ? last.isCopied : null);

export async function copy(text: string): Promise<void> {
	last = null;
	const isCopied = await navigator.clipboard.writeText(text).then(
		() => true,
		() => false
	);
	const notice = (last = { text, isCopied });
	if (isCopied) setTimeout(() => last === notice && (last = null), NOTICE);
}

export function shareLevel(path: LevelPath): Promise<void> {
	const daily = readDaily(path);
	const [, , size, symbols] = path.split('/');
	const text = daily
		? `SudokuSu: the ${daily.size}×${daily.size} Level of ${dayName(daily.day)}. Can you beat me?`
		: `SudokuSu: a ${size.replace('x', '×')} Level${inSymbols(isSymbolSet(symbols) ? symbols : null)}. Same board for everyone. Can you beat it?`;
	return share(path, text);
}

export const shareMatch = (path: MatchPath, settings: MatchSettings) =>
	share(path, `Join my ${matchName(settings)} on SudokuSu${inSymbols(settings.symbols)}`);

/** Opens the share menu of a phone. A computer copies the link. */
async function share(path: LevelPath | MatchPath, text: string): Promise<void> {
	last = null;
	const url = linkTo(path);
	if (navigator.share && matchMedia('(pointer: coarse)').matches) {
		try {
			return await navigator.share({ text, url });
		} catch (error) {
			if ((error as DOMException).name === 'AbortError') return; // The player closed the menu
		}
	}
	await copy(url);
}
