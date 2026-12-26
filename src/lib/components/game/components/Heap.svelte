<!--
@component
The snow or the leaves on a board, or at the bottom of the screen. Nothing lies there at first.
-->
<script lang="ts">
	import type { Symbols } from '#lib/rules/symbols.ts';
	import { untrack } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fallen } from '../utils/fallen.svelte.ts';
	import { weatherFor, type OnBoard } from '../utils/weather';
	import Avalanche, { type Edge } from './Avalanche.svelte';

	let {
		symbols,
		onBoard,
		isStill = false
	}: {
		symbols: Symbols | null;
		/** Missing at the bottom of the screen, where it grows with time */
		onBoard?: OnBoard;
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

	let board = $state<HTMLElement>();
	/** What breaks off at both ends while there is too much on the board */
	let edges = $state.raw<Edge[]>([]);
	let hasFallen = untrack(() => onBoard?.hasFallen);
	// Before the page changes, to see what lies there now
	$effect.pre(() => {
		const now = onBoard?.hasFallen;
		untrack(() => {
			if (now && !hasFallen && board && !prefersReducedMotion.current) edges = breakOff(board);
			hasFallen = now;
		});
	});

	function breakOff(board: HTMLElement): Edge[] {
		const { left, right, bottom: y } = board.getBoundingClientRect();
		const layer = board.firstElementChild!;
		const height = board.clientHeight - new DOMMatrix(getComputedStyle(layer).transform).f;
		// The board itself is a little wider
		const gap = 4;
		// On a phone one block fits beside the board
		const length = (room: number) => (room < 40 ? 24 : 36) * (1 + 0.3 * Math.random());
		const [before, after] = [left - gap, innerWidth - right - gap];
		return [
			{ side: -1, x: left - gap, y, room: before, length: length(before), height, gap },
			{ side: 1, x: right + gap, y, room: after, length: length(after), height, gap }
		];
	}
</script>

{#if heap}
	<div
		class="pointer-events-none absolute overflow-hidden {isOnBoard
			? 'inset-x-1 bottom-full rounded-t-full'
			: 'inset-x-0 bottom-0'}"
		style:height="{heap.height * scale}px"
		aria-hidden="true"
		data-heap={isOnBoard ? 'board' : 'screen'}
		bind:this={board}
	>
		<div
			class={[isOnBoard ? 'grows' : 'gathers', isStill && 'still', edges.length && 'sinks']}
			style:--height={onBoard?.height ?? already}
			style:--time="{TIME}s"
			style:--left="{edges[0]?.length}px"
			style:--right="{edges[1]?.length}px"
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
	{#if weather}
		{#each edges as edge (edge)}
			<Avalanche {weather} {edge} onEnd={() => (edges = edges.filter((other) => other !== edge))} />
		{/each}
	{/if}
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
		/* What is left holds on for a moment, and then sinks and spreads to where the edges were */
		.sinks {
			transition: transform 500ms cubic-bezier(0.5, 0, 0.3, 1) 350ms;
			animation: spread 500ms cubic-bezier(0.5, 0, 0.3, 1) 350ms both;
		}
		/* The graphics chip does this by itself, see Weather.svelte */
		.gathers {
			animation: gather var(--time) linear calc(-1 * var(--height) * var(--time)) both;
		}
		.still {
			animation-play-state: paused;
		}
	}
	@keyframes spread {
		from {
			clip-path: inset(0 var(--right) 0 var(--left) round 5px 5px 0 0);
		}
		to {
			clip-path: inset(0);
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
