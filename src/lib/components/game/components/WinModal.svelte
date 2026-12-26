<script lang="ts">
	import { account } from '#lib/account.svelte.ts';
	import { pointsFor } from '#lib/rules/points.ts';
	import { starsFor } from '#lib/rules/stars.ts';
	import { getPlayer, getSudokusuContent } from '../ts';
	import type { Size } from '#lib/rules/board.ts';
	import { readDaily } from '#lib/rules/daily.ts';
	import { isRefused } from '../ts/types';
	import { timeLeft } from '../utils/day.svelte.ts';
	import { formatTime } from '../utils/formatTime';
	import { travel } from '../utils/travel';
	import Dialog from './Dialog.svelte';
	import EarnedXp from './EarnedXp.svelte';
	import Leaderboard from './Leaderboard.svelte';
	import ProgressNews from './ProgressNews.svelte';
	import ResultNote from './ResultNote.svelte';
	import ShareButton from './ShareButton.svelte';
	import Stars from './Stars.svelte';

	let {
		size,
		nextSize,
		onNewGame,
		onReplay,
		onHome
	}: {
		size: Size;
		/** Undefined after the largest one */
		nextSize?: Size;
		onNewGame: (size: Size) => void;
		/** Only on a Level, where it takes the place of a new game */
		onReplay?: () => void;
		onHome: () => void;
	} = $props();

	const player = getPlayer();
	const game = getSudokusuContent();

	// Everything here belongs to the finished board, so it stays the same while the window closes
	const stars = starsFor(game.mistakes.current);
	const { isReplay } = game;
	const result = isReplay && player.results.get(game.path!);
	const daily = game.path && readDaily(game.path);
	const next = daily && player.nextDaily;
	const saved = $derived(player.results.get(game.path!));
	const points = $derived.by(() => {
		if (!daily || isReplay || !saved || !account?.isSignedIn || isRefused(saved.note)) return 0;
		return saved.isSent || timeLeft(daily.day) ? pointsFor(daily.size, saved.mistakes) : 0;
	});
	const modeStats = player.totalsOf(game.size as Size, game.symbols);
	const isNewRecord = !isReplay && modeStats.fastestWin === game.timeElapsed;

	// Calculate improvement over average time
	const previousWins = modeStats.gamesWon - 1; // Excluding current win
	const averageTime =
		previousWins > 0 && !isReplay
			? (modeStats.totalPlayTime - game.timeElapsed) / previousWins
			: null;
	const timeImprovement = averageTime ? averageTime - game.timeElapsed : null;
</script>

<Dialog label="Congratulations!" growsDown={!!account && !!game.path}>
	<h2 class="mb-4 text-2xl font-bold">Congratulations!</h2>

	<!-- Stars Display -->
	<div class="mb-4 text-3xl"><Stars {stars} land /></div>

	<div class="mb-6 space-y-4">
		<p class="text-lg">
			{#if isReplay}{result ? 'Replay, just' : 'Just'} for fun{:else}{size}×{size}
				{game.path ? (daily ? 'Daily Level' : 'Level') : 'puzzle'} completed!{/if}
			{#if points}
				<span class="block text-sm">
					{points === 1 ? '1 Point' : `${points} Points`} for the Monthly Ranking
				</span>
			{/if}
		</p>

		<!-- Time Stats -->
		<div
			class="rounded-lg border border-gray-200 bg-gray-100 p-4 dark:border-gray-700 dark:bg-gray-800/50"
		>
			<div class="grid grid-cols-2 gap-4">
				<div>
					<p class="text-sm text-gray-600 dark:text-gray-400">Your Time</p>
					<p class="text-lg font-bold {isNewRecord ? 'text-green-500 dark:text-green-400' : ''}">
						{formatTime(game.timeElapsed, { tenths: true })}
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

		{#if account && saved && points && (saved.earned || !saved.isSent)}
			<EarnedXp {account} result={saved} />
		{/if}

		{#if result}
			<p>
				Your Result stays <strong>{formatTime(result.time, { tenths: true })}</strong>
				<Stars stars={starsFor(result.mistakes)} />
			</p>
		{:else if !account || !game.path}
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
		{/if}
	</div>

	<div class="flex flex-col gap-3">
		{#if next}
			<button
				class="rounded bg-green-600 px-4 py-2 text-white hover:bg-green-700"
				onclick={() => travel(next)}
			>
				Next: today's {readDaily(next)?.size}×{readDaily(next)?.size}
			</button>
		{/if}
		<button
			class="rounded bg-blue-500 px-4 py-2 text-white hover:bg-blue-600"
			onclick={onReplay ?? (() => onNewGame(size))}
		>
			{onReplay ? 'Replay' : 'Play Again'}
		</button>

		<ShareButton class="rounded bg-violet-600 px-4 py-2 text-white hover:bg-violet-700" />

		{#if nextSize && !onReplay}
			<button
				class="rounded bg-green-500 px-4 py-2 text-white hover:bg-green-600"
				onclick={() => onNewGame(nextSize)}
			>
				Try {nextSize}×{nextSize}
			</button>
		{/if}

		<button class="rounded bg-gray-500 px-4 py-2 text-white hover:bg-gray-600" onclick={onHome}>
			Home
		</button>
	</div>

	<!-- Below the buttons, because these arrive when the player may already be tapping one -->
	{#if game.path}
		{#if !isReplay}<ResultNote path={game.path} />{/if}
		{#if account}
			<div class="mt-6">
				<Leaderboard path={game.path} {account} top={5} arrives={!isReplay} />
			</div>
		{/if}
	{/if}
</Dialog>
<ProgressNews />
