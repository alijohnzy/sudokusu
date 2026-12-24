<script lang="ts">
	import { fade, fly } from 'svelte/transition';
	import { starsFor } from '#lib/rules/stars.ts';
	import { getSudokusuContent } from '../ts';
	import type { Size } from '#lib/rules/board.ts';
	import { formatTime } from '../utils/formatTime';

	let {
		size = $bindable(),
		onReset,
		onNextDifficulty,
		onShowMenu
	}: {
		size: Size;
		onReset: () => void;
		onNextDifficulty: (size: Size) => void;
		onShowMenu: () => void;
	} = $props();

	const game = getSudokusuContent();

	const stars = starsFor(game.mistakes.current);
	const modeStats = game.statistics.modes[size];
	const isNewRecord = modeStats.fastestWin === game.time.timeElapsed;

	// Calculate improvement over average time
	const previousWins = modeStats.gamesWon - 1; // Excluding current win
	const averageTime =
		previousWins > 0 ? (modeStats.totalPlayTime - game.time.timeElapsed) / previousWins : null;
	const timeImprovement = averageTime ? averageTime - game.time.timeElapsed : null;
</script>

<div
	transition:fade={{ duration: 200 }}
	class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/70"
>
	<div
		in:fly|global={{ y: 300 }}
		out:fly|global={{ y: -300 }}
		class="mx-4 w-full max-w-md rounded-lg bg-white p-8 text-center dark:bg-gray-800 dark:text-white"
	>
		<h2 class="mb-4 text-2xl font-bold">Congratulations!</h2>

		<!-- Stars Display -->
		<div class="mb-4 flex justify-center gap-1 text-3xl">
			{#each { length: stars }, i (i)}
				<span
					class="transform text-yellow-400 dark:text-yellow-500"
					style="animation: bounce 0.5s {i * 0.1}s"
				>
					★
				</span>
			{/each}
			{#each { length: 4 - stars }, i (i)}
				<span class="text-gray-300 dark:text-gray-600">★</span>
			{/each}
		</div>

		<div class="mb-6 space-y-4">
			<p class="text-lg">
				{size}×{size} puzzle completed!
			</p>

			<!-- Time Stats -->
			<div
				class="rounded-lg border border-gray-200 bg-gray-100 p-4 dark:border-gray-700 dark:bg-gray-800/50"
			>
				<div class="grid grid-cols-2 gap-4">
					<div>
						<p class="text-sm text-gray-600 dark:text-gray-400">Your Time</p>
						<p class="text-lg font-bold {isNewRecord ? 'text-green-500 dark:text-green-400' : ''}">
							{formatTime(game.time.timeElapsed, { tenths: true })}
							{#if isNewRecord}
								<span class="ml-1 text-xs">New Record!</span>
							{/if}
						</p>
						{#if timeImprovement && timeImprovement > 0}
							<p class="text-xs text-green-500 dark:text-green-400">
								{formatTime(timeImprovement, { tenths: true })} faster than your average!
							</p>
						{/if}
					</div>
					<div>
						<p class="text-sm text-gray-600 dark:text-gray-400">Mistakes</p>
						<p
							class="text-lg font-bold {game.mistakes.current === 0
								? 'text-green-500 dark:text-green-400'
								: 'text-red-500 dark:text-red-400'}"
						>
							{game.mistakes.current}
						</p>
					</div>
				</div>
			</div>

			<!-- Mode Progress -->
			<div
				class="rounded-lg border border-gray-200 bg-gray-100 p-4 dark:border-gray-700 dark:bg-gray-800/50"
			>
				<h3 class="mb-2 text-sm font-bold text-gray-600 dark:text-gray-400">Mode Progress</h3>
				<div class="grid grid-cols-2 gap-4 text-sm">
					<div>
						<p class="text-gray-600 dark:text-gray-400">Games Won</p>
						<p class="font-bold">{modeStats.gamesWon}</p>
					</div>
					<div>
						<p class="text-gray-600 dark:text-gray-400">Perfect Games</p>
						<p class="font-bold text-yellow-500">{modeStats.perfectGames}</p>
					</div>
				</div>
			</div>
		</div>

		<div class="flex flex-col gap-3">
			<button
				class="rounded bg-blue-500 px-4 py-2 text-white transition-colors hover:bg-blue-600"
				onclick={onReset}
			>
				Play Again
			</button>

			{#if size < 9}
				{@const sizes = [2, 4, 6, 8, 9] as Size[]}
				{@const nextSize = sizes[sizes.indexOf(size) + 1]}
				<button
					class="rounded bg-green-500 px-4 py-2 text-white transition-colors hover:bg-green-600"
					onclick={() => onNextDifficulty(nextSize)}
				>
					Try {nextSize}×{nextSize}
				</button>
			{/if}

			<button
				class="rounded bg-gray-500 px-4 py-2 text-white transition-colors hover:bg-gray-600"
				onclick={onShowMenu}
			>
				Main Menu
			</button>
		</div>
	</div>
</div>

<style>
	@keyframes bounce {
		0%,
		100% {
			transform: translateY(0);
		}
		50% {
			transform: translateY(-10px);
		}
	}
</style>
