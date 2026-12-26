<!--
@component
Where the game opens: the Levels of today, the Player Level, unfinished games, a new one for every Size,
and the first three of the Monthly Ranking.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { navigating } from '$app/state';
	import { slide } from 'svelte/transition';
	import { account } from '#lib/account.svelte.ts';
	import { hasMatches } from '#lib/hasMatches.svelte.ts';
	import { hasArrived, isApple, isInstalled, isOldAddress, pasteData } from '#lib/moving.ts';
	import { unreadNews } from '#lib/news.ts';
	import { SIZES, type Size } from '#lib/rules/board.ts';
	import { dayOf, readDaily } from '#lib/rules/daily.ts';
	import type { LevelPath } from '#lib/rules/level.ts';
	import { starsFor } from '#lib/rules/stars.ts';
	import { inSymbols, signsOf, SYMBOLS } from '#lib/rules/symbols.ts';
	import { getPlayer } from '../ts';
	import { fetchFromIndexedDB } from '../ts/indexedDB';
	import type { SudokuGame } from '../ts/sudoku.svelte';
	import { chosenSymbols, OFFERED_SETS } from '../utils/chosenSymbols.svelte.ts';
	import { dayName } from '../utils/day.svelte.ts';
	import { effects } from '../utils/effects.svelte.ts';
	import { formatTime } from '../utils/formatTime';
	import { moveTime } from '../utils/motion';
	import { travel, type GamePath, type PagePath } from '../utils/travel';
	import AccountWindow from './AccountWindow.svelte';
	import BottomBar from './BottomBar.svelte';
	import DailyLevels from './DailyLevels.svelte';
	import Dialog from './Dialog.svelte';
	import Logo from './Logo.svelte';
	import MatchesCard from './MatchesCard.svelte';
	import MonthlyRanking from './MonthlyRanking.svelte';
	import MovedWindow from './MovedWindow.svelte';
	import PlayerLevelCard from './PlayerLevelCard.svelte';
	import Sign from './Sign.svelte';
	import Stars from './Stars.svelte';
	import StatisticView from './StatisticView.svelte';
	import SymbolsWindow from './SymbolsWindow.svelte';
	import Tutorial from './Tutorial.svelte';
	import WhatsNew from './WhatsNew.svelte';

	const player = getPlayer();
	const isFirstPage = !navigating.type;
	const now = $derived({
		isNew: !player.totals.totalGamesWon && !player.allTime,
		unfinished: [
			player.normalGame,
			...[...player.startedLevels.values()].sort((a, b) => b.playedAt - a.playedAt)
		]
			.filter((game) => (game.path ? !isToday(game.path) : game.isUnfinished))
			.map((game) => ({
				address: (game.path ?? '/play') as GamePath,
				title: titleOf(game),
				symbols: game.symbols,
				stars: starsFor(game.mistakes.current),
				time: formatTime(game.timeElapsed)
			}))
	});
	/** These have a card of their own, unless today's Levels need a connection */
	function isToday(path: LevelPath) {
		const { today, isReachable } = player.daily;
		const day = today?.day ?? (isReachable && dayOf(Date.now()));
		return !!account && readDaily(path)?.day === day;
	}

	function titleOf({ path, size }: SudokuGame): string {
		const daily = path && readDaily(path);
		if (daily) return `${size}×${size} Daily Level, ${dayName(daily.day, 'short')}`;
		return path ? `${size}×${size} Level` : `Your ${size}×${size} game`;
	}

	const { suggested } = $derived(chosenSymbols);
	const ranking = $derived(player.daily.today?.ranking);

	/** While a game opens, this page keeps still */
	let frozen = $state.raw<typeof now>();
	const shown = $derived(frozen ?? now);

	/** The button that the board grows out of, or shrinks back into */
	let shared = $state<Size | string | undefined>(
		isFirstPage ? undefined : navigating.from?.url.pathname
	);

	/** Moving needs a connection, so without one the old game just opens */
	let showMoved = $state(isOldAddress && isInstalled && navigator.onLine);
	/** Players of the old address read this once they have moved */
	let news = $state.raw(isOldAddress ? [] : unreadNews());
	let showStatistics = $state(false);
	let showSymbols = $state(false);
	let isLearning = $state(false);
	let showAccount = $state(false);
	let statisticsOf = $state<Size | null>(null);
	let isNothingToPaste = $state(false);
	const nickname = $derived(account?.nickname === null ? 'Hidden' : account?.nickname);

	const syncText = $derived.by(() => {
		const { waitingGames, isSynced } = player.sync;
		if (waitingGames) return `${waitingGames} ${waitingGames === 1 ? 'game' : 'games'} waiting`;
		return isSynced ? 'Synced' : 'Not synced';
	});

	async function open(button: Size | PagePath, address: PagePath, prepare?: () => void) {
		if (frozen) return;
		frozen = now;
		shared = button;
		await travel(address, prepare);
	}

	const card = 'rounded-xl border border-gray-300 bg-white dark:border-gray-700 dark:bg-gray-800';
</script>

<main class="mx-auto max-w-xl dark:text-white" class:first={isFirstPage}>
	<header class="flex items-center justify-between gap-4">
		<h1 class="shrink-0"><Logo /></h1>
		{#if account}
			<button
				class="{card} min-w-0 px-4 {account.isSignedIn ? 'py-1' : 'py-2'}"
				aria-label={account.isSignedIn
					? `Account: ${nickname ?? 'no Nickname'}, ${syncText}`
					: null}
				disabled={account.isBusy}
				onclick={() => (showAccount = true)}
			>
				{#if account.isSignedIn}
					<span class="block truncate">{nickname ?? 'Account'}</span>
					<span class="block text-xs text-gray-600 dark:text-gray-400">{syncText}</span>
				{:else}
					{account.isBusy ? 'Signing in…' : 'Sign in'}
				{/if}
			</button>
		{/if}
	</header>

	{#if account && hasMatches()}
		<div transition:slide={{ duration: moveTime(200) }}>
			<MatchesCard
				{account}
				isShared={String(shared).startsWith('/match')}
				onOpen={() => open('/match', '/match')}
			/>
		</div>
	{/if}

	{#if hasArrived}{@render good('Your games from the old address are here.')}{/if}
	{#if player.sync.added}
		{@const { games, levels } = player.sync.added}
		{@render good(
			`Added to your account: ${[
				games && `${games} finished ${games === 1 ? 'game' : 'games'}`,
				levels && `${levels} started ${levels === 1 ? 'Level' : 'Levels'}`
			]
				.filter(Boolean)
				.join(' and ')}.`
		)}
	{/if}

	{#if account}
		<DailyLevels {account} {shared} onOpen={(path) => open(path, path)} />
		<PlayerLevelCard
			{account}
			isShared={shared === '/player-level'}
			onOpen={() => open('/player-level', '/player-level')}
		/>
	{/if}

	{#if shown.unfinished.length}
		<section class="mt-8">
			<h2 class="text-lg font-bold">Continue</h2>
			{#each shown.unfinished as { address, title, symbols, stars, time } (address)}
				<button
					class="{card} mt-2 flex w-full items-center justify-between p-4"
					style:view-transition-name={shared === address ? 'game' : null}
					onclick={() => open(address, address)}
				>
					<span class="flex items-center gap-2 text-left font-bold [--sign-size:1.4rem]">
						{title}
						{#if symbols}
							<Sign number={1} {symbols} />
							<span class="sr-only">{inSymbols(symbols)}</span>
						{/if}
					</span>
					<span class="flex items-center gap-3 text-gray-600 dark:text-gray-400">
						<Stars {stars} />
						<span class="tabular-nums">{time}</span>
					</span>
				</button>
			{/each}
		</section>
	{/if}

	<section class="mt-8">
		<h2 class="text-lg font-bold">New game</h2>
		<p class="text-sm text-gray-600 dark:text-gray-400">
			A fresh board, just for you.
			{shown.isNew ? 'New here? Start with 2×2.' : 'You can share it at any time.'}
		</p>
		<div class="mt-2 grid grid-cols-5 gap-2">
			{#each SIZES as size (size)}
				<button
					class="rounded-lg bg-blue-600 py-3 font-bold text-white hover:bg-blue-700"
					style:view-transition-name={shared === size ? 'game' : null}
					onclick={() =>
						open(size, '/play', () => player.normalGame.newGame(size, chosenSymbols.for(size)))}
				>
					{size}×{size}
				</button>
			{/each}
		</div>
		<div class="mt-2 flex flex-wrap gap-2">
			<button
				class="{card} flex grow-99 items-center justify-between gap-1 px-2.5 py-3"
				onclick={() => (showSymbols = true)}
			>
				<span class="flex-none">
					Symbols: <b>{chosenSymbols.current ? SYMBOLS[chosenSymbols.current].name : 'Numbers'}</b>
				</span>
				<span class="flex min-w-0 items-center gap-2 [--sign-size:1.4rem]" aria-hidden="true">
					{#if !suggested && chosenSymbols.current}
						<!-- Those without room go to the next line, where nobody sees them -->
						<span class="flex h-[1.4rem] flex-wrap justify-end gap-2 overflow-hidden">
							{#each { length: 4 }, i (i)}
								<Sign number={i + 1} symbols={chosenSymbols.current} />
							{/each}
						</span>
					{/if}
					›
				</span>
			</button>
			{#if suggested}
				<button
					class="flex grow items-center justify-center gap-1.5 rounded-xl border border-blue-600 bg-white px-2.5 py-3 font-bold text-blue-600 [--sign-size:1.4rem] dark:border-blue-400 dark:bg-gray-800 dark:text-blue-400"
					onclick={() => chosenSymbols.choose(suggested)}
				>
					<Sign number={1} symbols={suggested} />
					Try {SYMBOLS[suggested].name}
				</button>
			{/if}
		</div>
	</section>

	{#if account && (ranking || player.daily.isReachable)}
		<section class="mt-8" aria-labelledby="ranking">
			<div class="flex items-baseline justify-between">
				<h2 id="ranking" class="text-lg font-bold">Monthly Ranking</h2>
				<button class="-my-2 p-2 text-sm underline" onclick={() => open('/ranking', '/ranking')}>
					See all
				</button>
			</div>
			<!-- As high as three players, so that nothing moves down when they arrive -->
			<div
				class="{card} mt-2 min-h-36 p-2"
				style:view-transition-name={shared === '/ranking' ? 'game' : null}
			>
				{#if ranking}<MonthlyRanking {ranking} short />{/if}
			</div>
		</section>
	{/if}

	<button
		class="{card} mt-8 w-full p-3"
		style:view-transition-name={shared === '/collection' ? 'game' : null}
		onclick={() => (showStatistics = true)}
	>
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

	<!-- These pages come without the game, so the browser has to open them itself -->
	<footer
		class="mt-8 flex flex-wrap justify-center gap-x-4 text-sm text-gray-600 dark:text-gray-400"
		data-sveltekit-reload
	>
		<button class="p-2 underline" onclick={() => (isLearning = true)}>How to play</button>
		<a class="p-2 underline" href={resolve('/about')}>About</a>
		<a class="p-2 underline" href={resolve('/privacy')}>Privacy</a>
		{#if effects.everywhere}
			{@const isSnow = effects.everywhere === 'christmas'}
			<button class="p-2 underline" onclick={() => effects.toggle()}>
				{#if effects.isOn}
					Stop the {isSnow ? 'snow' : 'petals'}
				{:else}
					{isSnow ? 'Let it snow' : 'Let petals fall'}
				{/if}
			</button>
		{/if}
	</footer>
</main>

{#snippet good(news: string)}
	<p class="mt-6 rounded-lg bg-green-100 p-3 text-green-900 dark:bg-green-900 dark:text-green-100">
		{news}
	</p>
{/snippet}

{#if showMoved}
	<MovedWindow onLater={() => (showMoved = false)} />
{:else if news.length}
	<WhatsNew {news} onClose={() => (news = [])} />
{:else if account && (showAccount || account.isNew || account.problem)}
	<AccountWindow {account} onClose={() => (showAccount = false)} />
{:else if isLearning}
	<Tutorial onClose={() => (isLearning = false)} />
{:else if showSymbols}
	<SymbolsWindow onClose={() => (showSymbols = false)} />
{:else if showStatistics}
	<Dialog label="Statistics">
		<h2 class="mb-6 text-xl font-bold">Statistics</h2>
		<StatisticView bind:currentMode={statisticsOf}>
			<button
				class="{card} flex w-full items-center justify-between gap-4 px-4 py-3 text-left"
				onclick={() => open('/collection', '/collection')}
			>
				<span>
					<b class="block">Collection</b>
					<span class="text-sm text-gray-600 dark:text-gray-400">
						{Object.keys(player.totals.collection ?? {}).length} of {OFFERED_SETS.flatMap(signsOf)
							.length} letters and pictures found
					</span>
				</span>
				<span aria-hidden="true">›</span>
			</button>
		</StatisticView>
		<BottomBar isInWindow>
			<button
				class="w-full rounded-lg bg-blue-600 px-6 py-3 text-white hover:bg-blue-700"
				onclick={() => {
					showStatistics = false;
					statisticsOf = null;
				}}
			>
				Close
			</button>
		</BottomBar>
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
