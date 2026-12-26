import { cubicOut } from 'svelte/easing';
import { prefersReducedMotion } from 'svelte/motion';
import type { TransitionConfig } from 'svelte/transition';

type Transition = (node: Element) => TransitionConfig;

// Devices set to reduce motion get quick fades and nothing that moves.
// The styles do the same with @media (prefers-reduced-motion: no-preference).

/** How long a fade takes, in milliseconds. */
export const fadeTime = (ms: number) => (prefersReducedMotion.current ? Math.min(ms, 100) : ms);

/** How long to wait for something that moves, in milliseconds. */
export const moveTime = (ms: number) => (prefersReducedMotion.current ? 0 : ms);

/** Rises into place, and sinks away again. */
export const rise: Transition = () => {
	const calm = prefersReducedMotion.current;
	return {
		duration: fadeTime(280),
		easing: cubicOut,
		css: (t, u) =>
			calm
				? `opacity: ${t}`
				: `opacity: ${Math.min(1, t * 1.6)}; transform: translateY(${u * 48}px) scale(${1 - u * 0.06})`
	};
};

/** Comes down from the edge of the screen, and goes back up. */
export const drop: Transition = () => {
	const calm = prefersReducedMotion.current;
	return {
		duration: fadeTime(280),
		easing: cubicOut,
		css: (t, u) => (calm ? `opacity: ${t}` : `opacity: ${t}; transform: translateY(${u * -24}px)`)
	};
};

/** Swells up and is gone. */
export const burst: Transition = () => {
	const calm = prefersReducedMotion.current;
	return {
		duration: fadeTime(450),
		easing: cubicOut,
		css: (t, u) =>
			calm ? `opacity: ${t}` : `opacity: ${t}; transform: scale(${1 + u}) rotate(${u * -20}deg)`
	};
};
