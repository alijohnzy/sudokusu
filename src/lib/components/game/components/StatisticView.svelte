<script lang="ts">
	import type { Snippet } from 'svelte';
	import { getPlayer } from '../ts';
	import { SIZES, type Size } from '#lib/rules/board.ts';
	import { SYMBOL_SETS, SYMBOLS, type SymbolSet } from '#lib/rules/symbols.ts';
	import type { ModeStats } from '../ts/types';
	import { formatTime } from '../utils/formatTime';

	let {
		currentMode = $bindable(),
		children
	}: {
		currentMode: Size | null;
		/** Below the numbers */
		children?: Snippet;
	} = $props();

	const player = getPlayer();

	/** The sets that the player has finished a game with */
	const sets = $derived(
		SYMBOL_SETS.filter((symbols) => SIZES.some((size) => player.totalsOf(size, symbols).gamesWon))
	);
	let symbols: SymbolSet | null = $state(null);

	const getStarDistribution = (mode: ModeStats) => [
		{ stars: 4, count: mode.perfectGames },
		{ stars: 3, count: mode.threeStarGames },
		{ stars: 2, count: mode.twoStarGames },
		{ stars: 1, count: mode.oneStarGames }
	];
</script>

<div class="space-y-6 text-gray-900 dark:text-white">
	<!-- Mode Selection -->
	<div class="flex flex-wrap justify-center gap-2">
		{#each SIZES as size (size)}
			{@render choice(`${size}×${size}`, currentMode === size, () => (currentMode = size))}
		{/each}
	</div>
	<!-- The smallest board always has numbers -->
	{#if currentMode && currentMode !== 2 && sets.length}
		<div class="flex flex-wrap justify-center gap-2" role="group" aria-label="Symbols">
			{#each [null, ...sets] as set (set)}
				{@render choice(
					set ? SYMBOLS[set].name : 'Numbers',
					symbols === set,
					() => (symbols = set)
				)}
			{/each}
		</div>
	{/if}

	<svelte:boundary>
		{@const stat = player.totals}
		<!-- Overall Stats -->
		{#if !currentMode}
			<div class="grid grid-cols-2 gap-4">
				{@render stats('Total Games', stat.totalGamesWon)}
				{@render stats(
					'Total Mistakes',
					stat.totalMistakes,
					'text-2xl font-bold text-red-500 dark:text-red-400'
				)}
			</div>
		{:else}
			{@const mode = player.totalsOf(currentMode, currentMode === 2 ? null : symbols)}
			<!-- Mode Stats -->
			<div class="space-y-4">
				<!-- Time Stats -->
				<div class="grid grid-cols-2 gap-4">
					{@render stats(
						'Best Time',
						mode.fastestWin ? formatTime(mode.fastestWin, { tenths: true }) : '--:--',
						'text-xl font-bold text-green-500 dark:text-green-400'
					)}
					{@render stats('Total Time', formatTime(mode.totalPlayTime), 'text-xl font-bold')}
				</div>

				<!-- Games Stats -->
				<div class="grid grid-cols-2 gap-4">
					{@render stats(
						'Games Won',
						mode.gamesWon,
						'text-xl font-bold text-blue-500 dark:text-blue-400'
					)}
					{@render stats(
						'Mistakes',
						mode.mistakes,
						'text-xl font-bold text-red-500 dark:text-red-400'
					)}
				</div>

				<!-- Performance Distribution -->
				<div
					class="rounded-lg border border-gray-200 bg-yellow-300/25 p-4 dark:border-gray-700 dark:bg-gray-800/50"
				>
					<h3 class="mb-3 font-bold">Performance</h3>
					<div class="space-y-2">
						{#each getStarDistribution(mode) as { stars, count } (stars)}
							<div class="flex items-center justify-between">
								<div class="flex gap-1">
									{#each { length: stars }, i (i)}
										<span class="text-yellow-400 dark:text-yellow-500">★</span>
									{/each}
								</div>
								<span class="font-bold">{count}</span>
							</div>
						{/each}
					</div>
				</div>
			</div>
		{/if}
	</svelte:boundary>
	{@render children?.()}
	<div class="mt-4 flex items-center justify-center text-gray-500 dark:text-gray-400">
		<a
			href="https://github.com/gageracer/sudokusu"
			target="_blank"
			rel="noopener noreferrer"
			class="flex items-center gap-2 transition-colors hover:text-gray-700 dark:hover:text-gray-200"
			title="View source on GitHub"
		>
			<svg class="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
				<path
					d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"
				/>
			</svg>
			<span class="text-sm font-medium">View on GitHub</span>
		</a>
	</div>
</div>

{#snippet choice(name: string, isChosen: boolean, onclick: () => void)}
	<button
		class="rounded-full px-3 py-1 text-sm {isChosen
			? 'bg-yellow-500 text-white dark:bg-blue-600'
			: 'bg-yellow-200 hover:bg-yellow-400 dark:bg-gray-700 dark:hover:bg-gray-600'}"
		{onclick}
	>
		{name}
	</button>
{/snippet}

{#snippet stats(
	name: string,
	data: string | number,
	dataclass = 'text-2xl font-bold text-blue-500 dark:text-blue-400',
	nameclass = 'font-bold mb-2'
)}
	<div
		class="rounded-lg border border-gray-200 bg-yellow-300/25 p-4 dark:border-gray-700 dark:bg-gray-800/50"
	>
		<h3 class={nameclass}>{name}</h3>
		<p class={dataclass}>
			{data}
		</p>
	</div>
{/snippet}
