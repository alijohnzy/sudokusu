<!--
@component
The snow or the leaves on a board, or at the bottom of the screen. Nothing lies there at first.
-->
<script lang="ts">
	import type { Symbols } from '#lib/rules/symbols.ts';
	import { fallen } from '../utils/fallen.svelte.ts';
	import { weatherFor } from '../utils/weather';

	let {
		symbols,
		onBoard,
		isStill = false
	}: {
		symbols: Symbols | null;
		/** How much lies on the board, from 0 to 1. Missing at the bottom of the screen, where it grows with time. */
		onBoard?: number;
		isStill?: boolean;
	} = $props();

	/** How long it takes at the bottom of the screen until everything lies there, in seconds */
	const TIME = 120;

	const id = $props.id();
	const isOnBoard = $derived(onBoard !== undefined);
	const weather = $derived(weatherFor(symbols));
	const heap = $derived(weather?.heap);
	const scale = $derived(isOnBoard ? 0.5 : 1);
	/** What lies there from the pages before */
	const already = $derived(Math.min(1, fallen.timeOf(weather) / TIME));
</script>

{#if heap}
	<div
		class="pointer-events-none absolute overflow-hidden {isOnBoard
			? 'inset-x-1 bottom-full rounded-t-full'
			: 'inset-x-0 bottom-0'}"
		style:height="{heap.height * scale}px"
		aria-hidden="true"
		data-heap={isOnBoard ? 'board' : 'screen'}
	>
		<div
			class={[isOnBoard ? 'grows' : 'gathers', isStill && 'still']}
			style:--height={onBoard ?? already}
			style:--time="{TIME}s"
		>
			<svg width="100%" height="100%">
				<pattern
					{id}
					patternUnits="userSpaceOnUse"
					width={heap.width}
					height={heap.height}
					patternTransform="scale({scale})"
				>
					{#each heap.parts as { d, colour }, i (i)}
						<path {d} style={colour} />
					{/each}
				</pattern>
				<rect width="100%" height="100%" fill="url(#{id})" />
			</svg>
		</div>
	</div>
{/if}

<style>
	svg {
		display: block;
	}
	path {
		fill: var(--day);
	}
	:global(.dark) path {
		fill: var(--night);
	}
	.grows,
	.gathers {
		height: 100%;
		transform: translateY(calc(100% * (1 - var(--height))));
	}
	@media (prefers-reduced-motion: no-preference) {
		.grows {
			transition: transform 2s ease-out;
			@starting-style {
				transform: translateY(100%);
			}
		}
		/* The graphics chip does this by itself, see Weather.svelte */
		.gathers {
			animation: gather var(--time) linear calc(-1 * var(--height) * var(--time)) both;
		}
		.still {
			animation-play-state: paused;
		}
	}
	@keyframes gather {
		from {
			transform: translateY(100%);
		}
		to {
			transform: none;
		}
	}
</style>
