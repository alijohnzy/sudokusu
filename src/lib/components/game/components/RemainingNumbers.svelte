<script lang="ts">
	import { getSudokusuContent } from '../ts';
	import Sign from './Sign.svelte';

	let {
		highlightedNumber
	}: {
		highlightedNumber: number | null;
	} = $props();

	const game = getSudokusuContent();
</script>

<div class="mb-4 flex justify-center gap-4">
	{#if game.remainingNumbers}
		{#each game.remainingNumbers as [number, count] (number)}
			<div class="flex flex-col items-center">
				<span
					class="text-lg font-bold {highlightedNumber === number
						? 'bg-yellow-300 dark:bg-yellow-800'
						: ''}"
					class:text-green-500={count === 0}
					class:dark:text-green-400={count === 0}
					class:dark:text-white={count !== 0}
				>
					<Sign {number} symbols={game.symbols} />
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
