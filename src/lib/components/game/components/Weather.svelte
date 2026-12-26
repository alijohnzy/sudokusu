<!--
@component
What falls behind a page, such as snow in winter, and gathers at the bottom of the screen. Goes into the element with the background of the page, which needs `isolate`.

A phone has to do almost nothing for it, because its graphics chip moves these few small things by
itself. That only works for one animation of `transform`, and not on an `<svg>`. A canvas, or a layer
as large as the screen, takes five times as much work.
-->
<script lang="ts">
	import type { Symbols } from '#lib/rules/symbols.ts';
	import { fallen } from '../utils/fallen.svelte.ts';
	import { weatherFor } from '../utils/weather';
	import Heap from './Heap.svelte';

	let {
		symbols,
		isStill = false
	}: {
		symbols: Symbols | null;
		/** Like the clock */
		isStill?: boolean;
	} = $props();

	const weather = $derived(weatherFor(symbols));
	$effect(() => fallen.go(weather, !isStill));

	const between = (from: number, to: number) => from + Math.random() * (to - from);
	const pieces = Array.from({ length: 16 }, (_, i) => ({
		left: ((i + Math.random()) / 16) * 100,
		// The small ones look further away, so they are slower
		size: between(0.6, 1) * (i % 4 ? 0.75 : 1),
		start: Math.random(),
		// To the left first, or to the right
		side: i % 2 ? 1 : -1
	}));
</script>

<svelte:document onvisibilitychange={() => document.hidden || fallen.clear()} />

{#if weather}
	<div
		class="pointer-events-none fixed inset-0 -z-10 overflow-hidden contain-strict"
		aria-hidden="true"
		data-weather
	>
		{#each pieces as { left, size, start, side }, i (i)}
			{@const time = 16 / size}
			<span
				class:still={isStill}
				style:left="{left}%"
				style:width="{size * weather.width}px"
				style:animation-duration="{time}s"
				style:animation-delay="{-start * time}s"
				style:--aside="{side * 0.6}rem"
				style:--turn="{side * weather.turn}deg"
			>
				<svg viewBox="0 0 24 24" style={weather.colours[i % weather.colours.length]}>
					<path d={weather.piece} />
				</svg>
			</span>
		{/each}
		{#key fallen.round}<Heap {symbols} {isStill} />{/key}
	</div>
{/if}

<style>
	span {
		position: absolute;
		top: -3vh;
		display: none;
	}
	path {
		fill: var(--day);
	}
	:global(.dark) path {
		fill: var(--night);
	}
	@media (prefers-reduced-motion: no-preference) {
		span {
			display: block;
			animation: fall linear infinite;
		}
		.still {
			animation-play-state: paused;
		}
	}
	/* From side to side on the way down */
	@keyframes fall {
		12.5% {
			transform: translate(calc(0.7 * var(--aside)), 13vh) rotate(calc(0.7 * var(--turn)));
		}
		25% {
			transform: translate(calc(1 * var(--aside)), 26vh) rotate(calc(1 * var(--turn)));
		}
		37.5% {
			transform: translate(calc(0.7 * var(--aside)), 39vh) rotate(calc(0.7 * var(--turn)));
		}
		50% {
			transform: translate(calc(0 * var(--aside)), 52vh) rotate(calc(0 * var(--turn)));
		}
		62.5% {
			transform: translate(calc(-0.7 * var(--aside)), 65vh) rotate(calc(-0.7 * var(--turn)));
		}
		75% {
			transform: translate(calc(-1 * var(--aside)), 78vh) rotate(calc(-1 * var(--turn)));
		}
		87.5% {
			transform: translate(calc(-0.7 * var(--aside)), 91vh) rotate(calc(-0.7 * var(--turn)));
		}
		to {
			transform: translate(0, 104vh) rotate(0deg);
		}
	}
</style>
