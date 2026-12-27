<!--
@component
The four Levels of today and how everyone did, with the way to the Leaderboards of yesterday.
-->
<script lang="ts">
	import type { Account } from '#lib/account.svelte.ts';
	import { currentDays } from '#lib/rules/daily.ts';
	import { LEVEL_SIZES, type LevelPath } from '#lib/rules/level.ts';
	import { starsFor } from '#lib/rules/stars.ts';
	import { inSymbols } from '#lib/rules/symbols.ts';
	import { getPlayer } from '../ts';
	import { timeLeft } from '../utils/day.svelte.ts';
	import { formatTime } from '../utils/formatTime';
	import { keepAsking } from '../utils/keepAsking.svelte.ts';
	import { ordinal } from '../utils/ordinal';
	import Sign from './Sign.svelte';
	import Stars from './Stars.svelte';

	let {
		account,
		shared,
		onOpen
	}: {
		account: Account;
		/** The card that the page of its Level grows out of */
		shared?: unknown;
		onOpen: (path: LevelPath) => void;
	} = $props();

	const player = getPlayer();
	const { daily } = player;
	const today = $derived(daily.today);
	const left = $derived(today && timeLeft(today.day));
	keepAsking(
		() => account,
		() => daily.isOver || !daily.isReachable,
		() => daily.update(account)
	);

	const streak = $derived.by(() => {
		const { streak } = account;
		if (streak === undefined || !today)
			return 'The same four boards for everyone. New ones every day.';
		const days = currentDays(streak, today.day);
		const longest = streak && streak.longest > days ? ` Your longest was ${streak.longest}.` : '';
		if (!days) return `Finish any one to start a streak.${longest}`;
		return `${days}-day streak. ${streak!.last === today.day ? 'Safe for today.' : 'Finish any one to keep it.'}${longest}`;
	});

	const card =
		'rounded-xl border border-gray-300 bg-white enabled:hover:border-blue-400 dark:border-gray-700 dark:bg-gray-800';
	const quiet = 'text-gray-600 dark:text-gray-400';
</script>

<section class="mt-8" aria-labelledby="todays-levels">
	<div class="flex items-baseline justify-between">
		<h2 id="todays-levels" class="text-lg font-bold">Today's Levels</h2>
		{#if today && left}<p class="text-sm {quiet}">{left} left</p>{/if}
	</div>

	{#if !today && !daily.isReachable}
		<p class="{card} mt-2 p-4 text-sm" role="note">
			Today's Levels need a connection. A new game always works.
		</p>
	{:else}
		<p class="text-sm {quiet}">{streak}</p>
		<div class="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
			{#each LEVEL_SIZES as size, i (size)}
				{@const { level, symbols, numbers } = today?.levels[i] ?? {}}
				{@const result = level && player.results.get(level)}
				{@const started = level && player.startedLevels.get(level)}
				<button
					class="{card} p-3 text-left"
					style:view-transition-name={shared !== undefined && shared === level ? 'game' : null}
					disabled={!level}
					onclick={() => onOpen(level!)}
				>
					<span class="flex items-center gap-1.5 text-2xl font-bold">
						{size}×{size}
						<!-- The ones without room are on a line that nobody sees -->
						<span class="flex h-6 flex-1 flex-wrap gap-x-1.5 overflow-hidden">
							{#if symbols}
								{#each { length: 3 }, i (i)}<Sign number={i + 1} {symbols} />{/each}
								<span class="sr-only">{inSymbols(symbols)}</span>
							{/if}
						</span>
						{#if result}
							<span class="text-sm"><Stars stars={starsFor(result.mistakes)} tight /></span>
						{/if}
					</span>
					{#if result}
						<span class="block text-sm font-bold tabular-nums">
							{formatTime(result.time, { tenths: true })}{numbers?.place
								? `, ${ordinal(numbers.place)}`
								: ''}
						</span>
					{:else}
						<span class="block text-sm font-bold text-blue-600 tabular-nums dark:text-blue-400">
							{started ? `Continue ${formatTime(started.timeElapsed)}` : 'Play'}
						</span>
					{/if}
					<!-- As high as the numbers, so that nothing moves down when they arrive -->
					<span
						class="mt-2 grid min-h-16 grid-cols-[1fr_auto] text-xs leading-4 tabular-nums {quiet}"
					>
						{#if numbers?.players}
							<span>Finished</span><span class="text-right">{numbers.players}</span>
							<span>Perfect</span><span class="text-right">{numbers.perfect}</span>
							<span>Fastest</span><span class="text-right">
								{formatTime(numbers.fastest!, { tenths: true })}
							</span>
							<span>Average</span><span class="text-right">{formatTime(numbers.average!)}</span>
						{:else if numbers}
							{result ? 'Nobody else yet' : 'Be the first'}
						{/if}
					</span>
				</button>
			{/each}
		</div>

		<!-- There was no yesterday on the very first day -->
		{#if !today || today.yesterday.length}
			<div class="mt-2 grid grid-cols-[auto_repeat(4,minmax(0,1fr))] items-center gap-2 text-xs">
				<h3 class={quiet}>Yesterday</h3>
				{#each LEVEL_SIZES as size, i (size)}
					{@const { level, place } = today?.yesterday[i] ?? {}}
					<button
						class="{card} px-1 py-2 text-center"
						style:view-transition-name={shared !== undefined && shared === level ? 'game' : null}
						disabled={!level}
						onclick={() => onOpen(level!)}
					>
						<span class="block font-bold">{size}×{size}</span>
						{place ? ordinal(place) : 'Results'}
					</button>
				{/each}
			</div>
		{/if}
	{/if}
</section>
