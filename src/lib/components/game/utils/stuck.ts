import { on } from 'svelte/events';

/** After this long without a tap or key, a player may be stuck, in milliseconds */
export const STUCK = 10_000;

/** For an effect. Says true when the player seems to be stuck, and false with the next tap or key. */
export function watchStuck(say: (isStuck: boolean) => void): () => void {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const goOn = () => {
		clearTimeout(timer);
		say(false);
		timer = setTimeout(() => say(true), STUCK);
	};
	goOn();
	// Not "pointerdown": what goes away with the Hints would be gone before the tap on it counts
	const stops = (['click', 'keydown'] as const).map((type) =>
		on(window, type, goOn, { capture: true })
	);
	return () => {
		for (const stop of stops) stop();
		clearTimeout(timer);
		say(false);
	};
}
