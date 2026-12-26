<!--
@component
A Level before its Attempt and after its Result. The board stays hidden until Start, and a Level that
was started before opens on its paused board.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { account } from '#lib/account.svelte.ts';
	import { readDaily } from '#lib/rules/daily.ts';
	import type { Level } from '#lib/rules/level.ts';
	import { pointsPerStar } from '#lib/rules/points.ts';
	import { starsFor } from '#lib/rules/stars.ts';
	import { setOf, SYMBOLS } from '#lib/rules/symbols.ts';
	import { getPlayer, setSudokusuContent } from '../ts';
	import Sudoku from '../Sudoku.svelte';
	import { dayName, timeLeft } from '../utils/day.svelte.ts';
	import { formatTime } from '../utils/formatTime';
	import { change, travel } from '../utils/travel';
	import Leaderboard from './Leaderboard.svelte';
	import Logo from './Logo.svelte';
	import MenuWeather from './MenuWeather.svelte';
	import ResultNote from './ResultNote.svelte';
	import ShareButton from './ShareButton.svelte';
	import Sign from './Sign.svelte';
	import Stars from './Stars.svelte';

	let { level }: { level: Level } = $props();

	const player = getPlayer();
	// Another Level gets a page of its own
	const { path, size, symbols } = untrack(() => level);
	const game = setSudokusuContent(player.levelGame(path, size));
	const daily = readDaily(path);
	const left = $derived(daily && timeLeft(daily.day));
	// Somebody who came by a link gets to know the other ones too
	if (daily && account && !player.daily.today) player.daily.update(account);
	const perStar = pointsPerStar(size);
	const isOver = $derived(daily !== null && !left);
	const result = $derived(player.results.get(path));
	let isBoardOpen = $state(player.startedLevels.has(path));

	// What the player does on another device arrives here too
	$effect(() => {
		if (player.startedLevels.has(path)) isBoardOpen = true;
		else if (result && !game.isReplay && !game.isPuzzleComplete()) isBoardOpen = false;
	});

	function start() {
		if (isBoardOpen) return;
		change(() => {
			game.startLevel(level);
			isBoardOpen = true;
			game.resume();
		});
	}

	const wide = 'w-full rounded-lg py-3';
	const outlined = `${wide} border border-gray-300 bg-white dark:border-gray-700 dark:bg-gray-800`;
</script>

{#if isBoardOpen}
	<Sudoku {level} />
{:else}
	<div
		class="isolate min-h-screen bg-yellow-50 p-4 dark:bg-gray-900 dark:text-white"
		style:view-transition-name="game"
	>
		<MenuWeather />
		<main class="mx-auto flex min-h-[calc(100svh-2rem)] max-w-xl flex-col text-center">
			<Logo />
			<h1 class="mt-8 text-3xl font-bold">{size}×{size} {daily ? 'Daily Level' : 'Level'}</h1>
			<p class="mt-2 text-gray-600 dark:text-gray-400">
				{#if !daily}
					Everyone who opens this link gets the same board.
				{:else if left}
					Everyone gets this board today. It counts for another {left}, and each Star earns
					{perStar === 1 ? '1 Point' : `${perStar} Points`}.
				{:else}
					{dayName(daily.day)}. This day has ended, and its Leaderboard is final.
				{/if}
			</p>
			{#if symbols}
				<p class="mt-4">It has {SYMBOLS[setOf(symbols)].text} in place of numbers.</p>
				<div class="mt-2 flex justify-center gap-3 [--sign-size:1.75rem]">
					{#each { length: size }, i (i)}<Sign number={i + 1} {symbols} />{/each}
				</div>
			{/if}

			{#if result}
				<section
					aria-label="Your Result"
					class="{outlined} mt-8 flex items-center justify-between px-6 text-left"
				>
					<div>
						<h2 class="font-bold">Your Result</h2>
						<p class="text-sm text-gray-600 dark:text-gray-400">
							{result.mistakes}
							{result.mistakes === 1 ? 'Mistake' : 'Mistakes'}
						</p>
					</div>
					<div class="text-right">
						<Stars stars={starsFor(result.mistakes)} />
						<p class="font-bold tabular-nums">{formatTime(result.time, { tenths: true })}</p>
					</div>
				</section>
			{/if}

			<!-- All buttons stay in the same place, because a tap on something that moves away gets lost. So
			what the backend answers comes below these two. -->
			<div class="{result ? 'mt-3' : 'mt-8'} grid auto-cols-fr grid-flow-col items-start gap-3">
				<ShareButton class="{outlined} px-1" />
				<button class="{outlined} px-1" onclick={() => travel('/')}>Home</button>
			</div>
			{#if result}<ResultNote {path} />{/if}
			{#if account}
				<div class="mt-4"><Leaderboard {path} {account} /></div>
			{/if}

			<div
				class="sticky bottom-0 z-20 -mx-4 mt-auto -mb-4 bg-linear-to-t from-yellow-50 from-80% p-4 pt-8 dark:from-gray-900"
			>
				<button
					class="{wide} bg-blue-600 text-lg font-bold text-white hover:bg-blue-700"
					onclick={start}
				>
					{result ? 'Replay' : isOver ? 'Play for fun' : 'Start'}
				</button>
				<p class="mt-2 text-sm text-gray-600 dark:text-gray-400">
					{result || isOver
						? 'Just for fun. The Leaderboard and your statistics stay as they are.'
						: 'Your first finish is the one that counts. You can pause, but not start over.'}
				</p>
			</div>
		</main>
	</div>
{/if}
