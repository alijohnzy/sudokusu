<script lang="ts">
	import { getSudokusuContent } from '../ts';
	import type { Size } from '#lib/rules/board.ts';
	import { theme } from '#lib/theme.svelte.ts';
	import { formatTime } from '../utils/formatTime';
	import Dialog from './Dialog.svelte';
	import StatisticsView from './StatisticView.svelte';

	let {
		onResume,
		onReset,
		onNewGame,
		onEnableTutorial
	}: {
		onResume: () => void;
		onReset: () => void;
		onNewGame: () => void;
		onEnableTutorial: () => void;
	} = $props();

	const game = getSudokusuContent();

	let showStats = $state(false);
	let currentMode: Size | null = $state(null);
	let autoPauseEnabled = $derived(game.autoPause > 0);
	function handleReset() {
		onReset();
		onResume();
	}

	$effect(() => {
		if (!showStats) {
			currentMode = null;
		}
		game.saveGame();
	});
</script>

<Dialog label="Game Paused">
	{#if !showStats}
		<h2 class="mb-4 text-xl font-bold dark:text-white">Game Paused</h2>
		<div class="mb-4 text-sm dark:text-gray-300">
			<p>Current Game: {formatTime(game.time.timeElapsed)}</p>
			<p>Total Playtime: {formatTime(game.time.totalTime)}</p>
			<p class="mt-2">Current Mistakes: {game.mistakes.current}</p>
		</div>

		<!-- Auto Pause Controls -->
		<div class="mb-6 flex flex-col items-center gap-2">
			<label class="flex items-center gap-2 text-sm dark:text-gray-300">
				{autoPauseEnabled ? 'Disable' : 'Enable'} Auto-Pause
				<input
					type="checkbox"
					class="h-4 w-4 rounded accent-blue-500"
					checked={autoPauseEnabled}
					onclick={() => (game.autoPause = game.autoPause === 0 ? 30 : 0)}
				/>
				{#if autoPauseEnabled}
					<input
						disabled={!autoPauseEnabled}
						type="range"
						min="30"
						step="5"
						max="300"
						class="w-24 rounded border px-2 text-sm dark:border-gray-600 dark:bg-gray-700 dark:text-white"
						bind:value={game.autoPause}
					/>
					<div class="flex items-center gap-2">
						<span class="px-2 text-sm dark:text-gray-300">{game.autoPause} seconds</span>
					</div>
				{/if}
			</label>
		</div>
		<!-- Dark Mode Toggle -->
		<div class="mb-6 flex items-center justify-center gap-2">
			<button
				class="rounded-full px-3 py-1 text-sm
                        {theme.isDark ? 'bg-indigo-500 text-white' : 'bg-yellow-500 text-white'}"
				onclick={() => theme.toggle()}
			>
				{theme.isDark ? '🌙 Dark' : '☀️ Light'}
			</button>
			<button
				class="rounded-full bg-purple-600 px-3 py-1 text-sm text-white hover:bg-purple-700"
				onclick={() => {
					onEnableTutorial();
					onResume();
				}}
			>
				Show Tutorial
			</button>
		</div>

		<div class="flex flex-col gap-3">
			{@render menuButton(onResume, 'Resume')}
			{@render menuButton(
				() => (showStats = true),
				'Statistics',
				'rounded bg-green-600 px-4 py-2 text-white hover:bg-green-700'
			)}
			{@render menuButton(
				onNewGame,
				'New Game',
				'rounded bg-yellow-600 px-4 py-2 text-white hover:bg-yellow-700'
			)}
			{@render menuButton(
				handleReset,
				'Reset Game',
				'rounded bg-red-600 px-4 py-2 text-white hover:bg-red-700'
			)}
		</div>
	{:else}
		<div class="mb-6 flex items-center justify-between">
			<h2 class="text-xl font-bold dark:text-white">Statistics</h2>
			<button
				class="flex h-8 w-8 items-center
                           justify-center rounded-full text-gray-600 hover:bg-gray-200 hover:text-gray-800
                           dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
				onclick={() => (showStats = false)}
			>
				✕
			</button>
		</div>

		<StatisticsView bind:currentMode />

		<button
			class="mt-6 px-4 py-2 text-sm text-gray-600 hover:text-gray-800
                       dark:text-gray-400 dark:hover:text-gray-200"
			onclick={() => (showStats = false)}
		>
			Back to Game
		</button>
	{/if}
</Dialog>

{#snippet menuButton(
	onclick: () => void,
	text: string,
	btnclass = 'rounded bg-sky-600 px-4 py-2 text-white hover:bg-sky-700'
)}
	<button class={btnclass} {onclick}>
		{text}
	</button>
{/snippet}
