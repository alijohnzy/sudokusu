<!--
@component
One number, or the Symbol that stands for it. A Symbol is as wide as the text around it is high, or as
`--sign-size` says. The pictures say nothing to a screen reader, so the name has to be next to it.
-->
<script lang="ts">
	import { nameOf, setOf, type Symbols } from '#lib/rules/symbols.ts';
	import { DRAWINGS } from '../symbols/drawings.ts';
	import type { Shape } from '../symbols/shape.ts';

	let {
		number,
		symbols,
		isPlain = false
	}: {
		number: number;
		symbols: Symbols | null;
		/** In the colour of the text, as letters always are */
		isPlain?: boolean;
	} = $props();

	const holes = $props.id();
	const shapes = $derived(
		symbols && (DRAWINGS[setOf(symbols)] as Record<string, Shape[]>)[nameOf(symbols, number)]
	);
</script>

{#if shapes}
	<svg viewBox="0 0 24 24" aria-hidden="true">
		{#if isPlain}
			<mask id={holes} maskUnits="userSpaceOnUse" x="-1" y="-1" width="26" height="26">
				<path d="M-1-1h26v26h-26z" style:--day="#fff" style:--night="#fff" />
				{@render paint(
					shapes.filter(({ isCut }) => isCut),
					'#000'
				)}
			</mask>
			<g mask="url(#{holes})">
				{@render paint(
					shapes.filter(({ isCut }) => !isCut),
					'currentColor'
				)}
			</g>
		{:else}
			{@render paint(shapes)}
		{/if}
	</svg>
{:else}
	{number}
{/if}

{#snippet paint(shapes: Shape[], color?: string)}
	{#each shapes as { d, width, day, night }, i (i)}
		<path
			{d}
			class:line={width}
			stroke-width={width}
			style:--day={color ?? day}
			style:--night={color ?? night}
		/>
	{/each}
{/snippet}

<style>
	svg {
		width: var(--sign-size, 1em);
		aspect-ratio: 1;
		overflow: visible;
	}
	path {
		--paint: var(--day, currentColor);
		fill: var(--paint);
	}
	:global(.dark) path {
		--paint: var(--night, currentColor);
	}
	.line {
		fill: none;
		stroke: var(--paint);
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
