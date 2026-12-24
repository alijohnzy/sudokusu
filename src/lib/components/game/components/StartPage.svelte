<!--
@component
Where the game opens: the unfinished game, and a new one for every Size.
-->
<script lang="ts">
	import { navigating } from '$app/state';
	import { hasArrived, isApple, isInstalled, isOldAddress, pasteData } from '#lib/moving.ts';
	import { hasNews } from '#lib/news.ts';
	import { SIZES, type Size } from '#lib/rules/board.ts';
	import { starsFor } from '#lib/rules/stars.ts';
	import { getSudokusuContent } from '../ts';
	import { fetchFromIndexedDB } from '../ts/indexedDB';
	import { formatTime } from '../utils/formatTime';
	import { travel } from '../utils/travel';
	import Dialog from './Dialog.svelte';
	import MovedWindow from './MovedWindow.svelte';
	import Stars from './Stars.svelte';
	import StatisticView from './StatisticView.svelte';
	import WhatsNew from './WhatsNew.svelte';

	const game = getSudokusuContent();
	const isFirstPage = !navigating.type;
	// Read only once, so that this page keeps still while a new game opens
	const unfinished = game.isUnfinished && {
		size: game.size,
		stars: starsFor(game.mistakes.current),
		time: formatTime(game.time.timeElapsed)
	};

	/** The button that the board grows out of, or shrinks back into */
	let shared = $state<Size | 'unfinished' | null>(isFirstPage ? null : 'unfinished');
	let isLeaving = false;

	/** Moving needs a connection, so without one the old game just opens */
	let showMoved = $state(isOldAddress && isInstalled && navigator.onLine);
	/** Players of the old address read this once they have moved */
	let showNews = $state(!isOldAddress && hasNews());
	let showStatistics = $state(false);
	let statisticsOf = $state<Size | null>(null);
	let isNothingToPaste = $state(false);

	async function play(button: Size | 'unfinished') {
		if (isLeaving) return;
		isLeaving = true;
		shared = button;
		await travel('/play', () => {
			if (button !== 'unfinished') game.newGame(button);
		});
	}

	const card = 'rounded-xl border border-gray-300 bg-white dark:border-gray-700 dark:bg-gray-800';
</script>

<main class="mx-auto max-w-xl dark:text-white" class:first={isFirstPage}>
	<h1 class="text-3xl font-bold" aria-label="SudokuSu">
		<span class="text-[#38b6ff]">Su</span><span class="text-[#ff5757]">do</span><span
			class="text-[#22b8c0] dark:text-[#5ce1e6]"
		>
			ku
		</span><span class="text-[#38b6ff]">Su</span>
	</h1>

	{#if hasArrived}
		<p
			class="mt-6 rounded-lg bg-green-100 p-3 text-green-900 dark:bg-green-900 dark:text-green-100"
		>
			Your games from the old address are here.
		</p>
	{/if}

	{#if unfinished}
		<section class="mt-8">
			<h2 class="text-lg font-bold">Continue</h2>
			<button
				class="{card} mt-2 flex w-full items-center justify-between p-4"
				style:view-transition-name={shared === 'unfinished' ? 'game' : null}
				onclick={() => play('unfinished')}
			>
				<span class="font-bold">Your {unfinished.size}×{unfinished.size} game</span>
				<span class="flex items-center gap-3 text-gray-600 dark:text-gray-400">
					<Stars stars={unfinished.stars} />
					<span class="tabular-nums">{unfinished.time}</span>
				</span>
			</button>
		</section>
	{/if}

	<section class="mt-8">
		<h2 class="text-lg font-bold">New game</h2>
		<p class="text-sm text-gray-600 dark:text-gray-400">
			A fresh board, just for you.
			{#if !unfinished && !game.statistics.totalGamesWon}
				New here? Start with 2×2.
			{/if}
		</p>
		<div class="mt-2 grid grid-cols-5 gap-2">
			{#each SIZES as size (size)}
				<button
					class="rounded-lg bg-blue-600 py-3 font-bold text-white hover:bg-blue-700"
					style:view-transition-name={shared === size ? 'game' : null}
					onclick={() => play(size)}
				>
					{size}×{size}
				</button>
			{/each}
		</div>
	</section>

	<button class="{card} mt-8 w-full p-3" onclick={() => (showStatistics = true)}>
		Statistics
	</button>

	{#if isInstalled && isApple && !isOldAddress}
		{#await fetchFromIndexedDB('received') then received}
			{#if !received}
				<div class="mt-8 text-center text-sm text-gray-600 dark:text-gray-400">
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
</main>

{#if showMoved}
	<MovedWindow onLater={() => (showMoved = false)} />
{:else if showNews}
	<WhatsNew onClose={() => (showNews = false)} />
{:else if showStatistics}
	<Dialog label="Statistics">
		<h2 class="mb-6 text-xl font-bold">Statistics</h2>
		<StatisticView bind:currentMode={statisticsOf} />
		<button
			class="mt-6 w-full rounded-lg bg-blue-600 px-6 py-3 text-white hover:bg-blue-700"
			onclick={() => {
				showStatistics = false;
				statisticsOf = null;
			}}
		>
			Close
		</button>
	</Dialog>
{/if}

<style>
	@media (prefers-reduced-motion: no-preference) {
		.first > :global(*) {
			animation: rise 380ms var(--glide) backwards;
		}
		.first > :global(:nth-child(2)) {
			animation-delay: 50ms;
		}
		.first > :global(:nth-child(3)) {
			animation-delay: 100ms;
		}
		.first > :global(:nth-child(n + 4)) {
			animation-delay: 150ms;
		}
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(14px);
		}
	}
</style>
