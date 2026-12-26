import { tick } from 'svelte';
import { prefersReducedMotion } from 'svelte/motion';
import { goto, preloadData } from '$app/navigation';
import { resolve } from '$app/paths';
import type { LevelPath } from '#lib/rules/level.ts';
import type { MatchPath } from '#lib/rules/matchSettings.ts';
import type { Symbols } from '#lib/rules/symbols.ts';

export type GamePath = '/play' | LevelPath;
export type PagePath =
	'/' | '/ranking' | '/collection' | '/player-level' | '/match' | GamePath | MatchPath;

/**
 * Opens another page. The element with the name "game" on one page grows or shrinks into
 * the one on the other. `prepare` runs when the old page can no longer be seen changing.
 */
export async function travel(to: PagePath, prepare?: () => void): Promise<void> {
	// Loaded first, because the old page stands still while the new one opens
	await preloadData(address(to));
	await change(async () => {
		prepare?.();
		await open(to);
	});
}

export const open = (path: PagePath, options?: { replaceState: boolean }): Promise<void> =>
	// eslint-disable-next-line svelte/no-navigation-without-resolve -- address() does that
	goto(address(path), options);

function address(path: PagePath) {
	if (path === '/' || path === '/play' || path === '/ranking' || path === '/match')
		return resolve(path);
	if (path === '/collection' || path === '/player-level') return resolve(path);
	const [, mode, first, ...rest] = path.split('/');
	if (path === '/match/new' || path === '/match/finished' || path === '/match/players')
		return resolve(path);
	if (mode === 'match') return resolve('/match/[code]', { code: first });
	if (mode === 'daily') return resolve('/daily/[day]/[size]', { day: first, size: rest[0] });
	const symbols = rest.length > 1 ? (rest[0] as Symbols) : undefined;
	return resolve('/classic/[size]/[[symbols=symbols]]/[board]', {
		size: first,
		symbols,
		board: rest.at(-1)!
	});
}

/** Turns the page smoothly into what it looks like after `update`. */
export async function change(update: () => void | Promise<void>): Promise<void> {
	await tick();
	if (prefersReducedMotion.current || !document.startViewTransition) return update();

	const transition = document.startViewTransition(async () => {
		await update();
		await tick();
	});
	transition.ready.catch(() => {}); // Skipped by a tap, or because the page is hidden
	skipOnTap(transition);
	await transition.updateCallbackDone;
}

/**
 * While a page changes, the browser shows pictures of both and ignores taps on them. Here a tap skips
 * the rest and still reaches what is under the finger.
 */
function skipOnTap(transition: ViewTransition) {
	const onPointerDown = () => {
		transition.skipTransition();
		addEventListener('click', passOn, { once: true, capture: true });
	};
	const passOn = ({ target, clientX, clientY }: MouseEvent) => {
		if (target !== document.documentElement && target !== document.body) return;
		requestAnimationFrame(() => {
			document.elementFromPoint(clientX, clientY)?.closest('button')?.click();
		});
	};
	addEventListener('pointerdown', onPointerDown, { once: true });
	transition.finished.finally(() => removeEventListener('pointerdown', onPointerDown));
}
