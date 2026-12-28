<script lang="ts">
	import { nameOf } from '#lib/rules/symbols.ts';
	import { getSudokusuContent } from '../ts';
	import Sign from './Sign.svelte';

	let {
		highlightedNumber
	}: {
		highlightedNumber: number | null;
	} = $props();

	const game = getSudokusuContent();
</script>

<div class="mb-4 flex justify-center {game.symbols ? 'gap-2 sm:gap-4' : 'gap-4'} beside:gap-2">
	{#if game.remainingNumbers}
		{#each game.remainingNumbers as [number, count] (number)}
			<div class="flex flex-col items-center">
				<span
					class="grid h-7 place-items-center text-lg font-bold [--sign-size:1.25em] {highlightedNumber ===
					number
						? 'bg-yellow-300 dark:bg-yellow-800'
						: ''}"
					class:text-green-500={count === 0}
					class:dark:text-green-400={count === 0}
					class:dark:text-white={count !== 0}
				>
					<Sign {number} symbols={game.symbols} />
					{#if game.symbols}<span class="sr-only">{nameOf(game.symbols, number)}</span>{/if}
				</span>
				{#key count}
					<span
						class="count text-sm dark:text-gray-300"
						class:text-green-500={count === 0}
						class:dark:text-green-400={count === 0}
					>
						{count}
					</span>
				{/key}
			</div>
		{/each}
	{/if}
</div>

<style>
	@media (prefers-reduced-motion: no-preference) {
		.count {
			animation: tick 220ms var(--pop);
		}
	}
	@keyframes tick {
		from {
			opacity: 0;
			transform: translateY(-40%);
		}
	}
</style>
