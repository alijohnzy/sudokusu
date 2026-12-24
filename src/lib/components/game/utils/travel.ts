import { tick } from 'svelte';
import { prefersReducedMotion } from 'svelte/motion';
import { goto, preloadCode } from '$app/navigation';
import { resolve } from '$app/paths';
import type { LevelPath } from '#lib/rules/level.ts';

export type GamePath = '/play' | LevelPath;

const LEVEL = '/classic/[size]/[board]';

/**
 * Opens another page of the game. The element with the name "game" on one page grows or shrinks into
 * the one on the other. `prepare` runs when the old page can no longer be seen changing.
 */
export async function travel(to: '/' | GamePath, prepare?: () => void): Promise<void> {
	// Loaded first, because the old page stands still while the new one opens
	await preloadCode(to === '/' || to === '/play' ? to : LEVEL);
	await change(async () => {
		prepare?.();
		await open(to);
	});
}

export function open(path: '/' | GamePath, options?: { replaceState: boolean }): Promise<void> {
	if (path === '/' || path === '/play') return goto(resolve(path), options);
	const [, , size, board] = path.split('/');
	return goto(resolve(LEVEL, { size, board }), options);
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
