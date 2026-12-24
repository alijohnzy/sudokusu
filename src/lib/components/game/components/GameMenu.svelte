<script lang="ts">
	import { getSudokusuContent } from '../ts';
	import { hasArrived, isApple, isInstalled, isOldAddress, pasteData } from '#lib/moving.ts';
	import type { Size } from '#lib/rules/board.ts';
	import { formatTime } from '../utils/formatTime';
	import StatisticsView from './StatisticView.svelte';
	import Dialog from './Dialog.svelte';
	import { fetchFromIndexedDB } from '../ts/indexedDB';

	let {
		onNewGame,
		onContinue
	}: {
		onNewGame: (size: Size) => void;
		onContinue: () => void;
	} = $props();

	const game = getSudokusuContent();

	let showStats = $state(false);
	let currentMode: Size | null = $state(null);
	let isNothingToPaste = $state(false);
	const difficulties: { size: Size; label: string }[] = [
		{ size: 2, label: '2×2 - Tutorial' },
		{ size: 4, label: '4×4 - Easy' },
		{ size: 6, label: '6×6 - Medium' },
		{ size: 8, label: '8×8 - Hard' },
		{ size: 9, label: '9×9 - Expert' }
	];
</script>

<Dialog label="Menu">
	{#if !showStats}
		<h1 class="mb-6 text-3xl font-bold">
			<span class="text-[#38b6ff]">Su</span><span class="text-[#ff5757]">do</span><span
				class="text-[#5ce1e6]"
			>
				ku
			</span><span class="text-[#38b6ff]">Su</span>
		</h1>

		{#if hasArrived}
			<p
				class="mb-6 rounded-lg bg-green-100 p-3 text-green-900 dark:bg-green-900 dark:text-green-100"
			>
				Your games from the old address are here.
			</p>
		{/if}

		{#if game.sudoku.size > 0 && game.time.totalTime > 0 && !game.isPuzzleComplete()}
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
							class="w-full rounded-lg bg-yellow-300 px-4 py-2 hover:bg-yellow-500 dark:bg-gray-700 dark:hover:bg-gray-600"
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

		{#if isInstalled && isApple && !isOldAddress}
			{#await fetchFromIndexedDB('received') then received}
				{#if !received}
					<div class="mt-6 text-sm text-gray-600 dark:text-gray-400">
						Did you play the old SudokuSu?
						<button
							class="p-1 font-bold underline"
							onclick={async () => (isNothingToPaste = !(await pasteData()))}
						>
							Paste my data
						</button>
						{#if isNothingToPaste}
							<p role="alert">Tap "Copy my data" in the old game first.</p>
						{/if}
					</div>
				{/if}
			{/await}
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
</Dialog>
