<!--
@component
The snow or the leaves at the bottom of the screen, or on the board. They get higher the fuller the
board is.
-->
<script lang="ts">
	import type { SymbolSet } from '#lib/rules/symbols.ts';
	import type { ShownCell } from '../ts/types';
	import { heightOn, weatherFor } from '../utils/weather';

	let {
		symbols,
		cells,
		isOnBoard = false
	}: { symbols: SymbolSet | null; cells: Pick<ShownCell, 'val'>[]; isOnBoard?: boolean } = $props();

	const id = $props.id();
	const heap = $derived(weatherFor(symbols)?.heap);
	const scale = $derived(isOnBoard ? 0.5 : 1);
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
		<svg width="100%" height="100%" style:transform="translateY({100 - 100 * heightOn(cells)}%)">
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
	@media (prefers-reduced-motion: no-preference) {
		svg {
			transition: transform 2s ease-out;
		}
	}
</style>
