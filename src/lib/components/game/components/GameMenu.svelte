<script lang="ts">
	import { getSudokusuContent } from '../ts';
	import type { GameMode } from '../ts/types';
	import { formatTime } from '../utils/formatTime';
	import StatisticsView from '../components/StatisticView.svelte';
	import { fly } from 'svelte/transition';

	let {
		isWon = false,
		onNewGame,
		onContinue
	}: {
		isWon: boolean;
		onNewGame: (size: GameMode) => void;
		onContinue: () => void;
	} = $props();

	const game = getSudokusuContent();

	let showStats = $state(false);
	let currentMode: GameMode | null = $state(null);
	const difficulties: { size: GameMode; label: string }[] = [
		{ size: 2, label: '2×2 - Tutorial' },
		{ size: 4, label: '4×4 - Easy' },
		{ size: 6, label: '6×6 - Medium' },
		{ size: 8, label: '8×8 - Hard' },
		{ size: 9, label: '9×9 - Expert' }
	];
</script>

<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/70">
	<div
		in:fly|global={{ x: -200 }}
		out:fly|global={{ x: 200 }}
		class="mx-4 w-full max-w-md rounded-lg bg-yellow-50 p-8 text-center dark:bg-gray-800 dark:text-white"
	>
		{#if !showStats}
			<h1 class="mb-6 text-3xl font-bold">
				<span class="text-[#38b6ff]">Su</span><span class="text-[#ff5757]">do</span><span
					class="text-[#5ce1e6]"
				>
					ku
				</span><span class="text-[#38b6ff]">Su</span>
			</h1>

			{#if game.sudoku.size > 0 && game.time.totalTime > 0 && !isWon}
				<div class="mb-6">
					<h2 class="mb-2 text-xl">Continue Previous Game?</h2>
					<p class="text-sm text-gray-600 dark:text-gray-400">
						{game.size}×{game.size} puzzle
						<br />
						Time: {formatTime(game.time.timeElapsed)}
						<br />
						Mistakes: {game.mistakes.current}
					</p>
				</div>
				<div class="flex flex-col gap-4">
					<button
						class="w-full rounded-lg bg-blue-500 px-6 py-3 text-white hover:bg-blue-600"
						onclick={onContinue}
					>
						{game.time.totalTime > 0 ? 'Continue' : 'Start'}
					</button>
					<button
						class="w-full rounded-lg bg-green-500 px-6 py-3 text-white hover:bg-green-600"
						onclick={() => (showStats = true)}
					>
						Statistics
					</button>
					<h3 class="mt-4 mb-2 text-lg font-bold">New Game</h3>
					<div class="grid grid-cols-1 gap-2">
						{#each difficulties as { size, label } (label)}
							<button
								class="w-full rounded-lg bg-yellow-300 px-4 py-2 transition-colors
                                       hover:bg-yellow-500 dark:bg-gray-700 dark:hover:bg-gray-600"
								onclick={() => onNewGame(size)}
							>
								{label}
							</button>
						{/each}
					</div>
				</div>
			{:else}
				<div class="flex flex-col gap-4">
					<h2 class="mb-2 text-xl">Select Difficulty</h2>
					{#each difficulties as { size, label } (label)}
						<button
							class="w-full rounded-lg bg-blue-500 px-6 py-3 text-white hover:bg-blue-600"
							onclick={() => onNewGame(size)}
						>
							{label}
						</button>
					{/each}
					<button
						class="w-full px-4 py-2 text-gray-600 hover:text-gray-800 dark:text-gray-400
                               dark:hover:text-gray-200"
						onclick={() => (showStats = true)}
					>
						View Statistics
					</button>
				</div>
			{/if}
		{:else}
			<div class="mb-6 flex items-center justify-between">
				<h2 class="text-xl font-bold">Statistics</h2>
				<button
					class="text-gray-600 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
					onclick={() => (showStats = false)}
				>
					Back
				</button>
			</div>
			<StatisticsView bind:currentMode />
		{/if}
	</div>
</div>
