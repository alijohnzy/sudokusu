<!--
@component
One number, or the Symbol that stands for it on this board. As large as the text around it.
-->
<script lang="ts">
	import { DRAWINGS } from '../symbols/drawings.ts';
	import type { SymbolSet } from '#lib/rules/symbols.ts';

	let {
		number,
		symbols,
		isPlain = false
	}: {
		number: number;
		symbols: SymbolSet | null;
		/** In the colour of the text */ isPlain?: boolean;
	} = $props();
</script>

{#if symbols}
	<svg viewBox="0 0 24 24" class="size-[1.4em]" aria-hidden="true">
		{#each DRAWINGS[symbols][number - 1] as { d, width, color, night, cut }, i (i)}
			{@const paint =
				color && !isPlain
					? `light-dark(${color}, ${night ?? color})`
					: cut
						? 'var(--behind, white)'
						: 'currentColor'}
			<path
				{d}
				style:fill={width ? 'none' : paint}
				style:stroke={width ? paint : 'none'}
				stroke-width={width}
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		{/each}
	</svg>
{:else}
	{number}
{/if}
