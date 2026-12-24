import { tick } from 'svelte';
import { prefersReducedMotion } from 'svelte/motion';
import { goto, preloadCode } from '$app/navigation';
import { resolve } from '$app/paths';

/**
 * Opens another page of the game. The element with the name "game" on one page grows or shrinks into
 * the one on the other. `prepare` runs when the old page can no longer be seen changing.
 */
export async function travel(to: '/' | '/play', prepare?: () => void): Promise<void> {
	const open = async () => {
		prepare?.();
		await goto(resolve(to));
	};
	// Loaded first, because the old page stands still while the new one opens
	await preloadCode(to);
	await tick();
	if (prefersReducedMotion.current || !document.startViewTransition) return open();

	const transition = document.startViewTransition(open);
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
