<!--
PROTOTYPE, never merge. The start page as it is today, with made-up numbers, and Matches in three places:
A in a section of their own, B on a page of their own, C mixed into "Continue" and "New game".
-->
<script lang="ts">
	import Logo from '../components/Logo.svelte';
	import MonthlyRanking from '../components/MonthlyRanking.svelte';
	import Stars from '../components/Stars.svelte';
	import StartA from './StartA.svelte';
	import StartB from './StartB.svelte';
	import StartC from './StartC.svelte';
	import { card, quiet } from './styles';
	import { ME, world } from './world.svelte.ts';

	const today = [
		{ size: 4, stars: 4, line: '0:21.4, 3rd', numbers: [38, 31, '0:12.9', '0:34'] },
		{ size: 6, stars: 0, line: 'Play', numbers: [27, 14, '1:05.2', '2:41'] },
		{ size: 8, stars: 0, line: 'Play', numbers: [16, 6, '3:22.8', '6:10'] },
		{ size: 9, stars: 0, line: 'Continue 2:14', numbers: [21, 5, '4:18.0', '8:55'] }
	];
	const row = (place: number, nickname: string, points: number, games: number) => ({
		place,
		nickname,
		points,
		games,
		wins: Math.floor(games / 4),
		streak: 5
	});
	const mine = $derived(world.nickname && world.hasPlayed ? row(12, ME, 96, 20) : null);
	const ranking = $derived({
		month: '2026-12',
		players: 41,
		mine,
		rows: [row(1, 'Velvet Yak 31', 512, 80), row(2, 'Zoe', 488, 76), row(3, 'Omar', 431, 77)]
	});
	const hint = () => world.say('Nothing new here. This part of the page stays as it is.');
	const mayBeFirst = $derived(world.mine.length > 0 && world.isOnline);
</script>

<main class="mx-auto max-w-xl p-4 dark:text-white">
	<header class="flex items-center justify-between gap-4">
		<h1 class="shrink-0"><Logo /></h1>
		<button
			class="{card} min-w-0 px-4 {world.isSignedIn ? 'py-1' : 'py-2'}"
			onclick={() => (world.isSignedIn ? hint() : world.need(() => {}))}
		>
			{#if world.isSignedIn}
				<span class="block truncate">{world.nickname ?? 'Hidden'}</span>
				<span class="block text-xs {quiet}">{world.isOnline ? 'Synced' : 'Not synced'}</span>
			{:else}
				Sign in
			{/if}
		</button>
	</header>

	{#if world.look.start === 'A'}
		{#if mayBeFirst}<StartA />{/if}
		{@render daily()}
		{@render unfinished()}
		{@render newGame()}
		{#if !mayBeFirst}<StartA />{/if}
	{:else if world.look.start === 'B'}
		<StartB />
		{@render daily()}
		{@render unfinished()}
		{@render newGame()}
	{:else}
		<StartC {daily} {games} {sizes} />
	{/if}

	{#if world.isOnline}
		<section class="mt-8">
			<div class="flex items-baseline justify-between">
				<h2 class="text-lg font-bold">Monthly Ranking</h2>
				<button class="-my-2 p-2 text-sm underline" onclick={hint}>See all</button>
			</div>
			<div class="{card} mt-2 min-h-36 p-2"><MonthlyRanking {ranking} short /></div>
		</section>
	{/if}
	<button class="{card} mt-8 w-full p-3" onclick={hint}>Statistics</button>
	<footer class="mt-8 flex justify-center gap-6 text-sm {quiet}">
		<button class="p-2 underline" onclick={hint}>About</button>
		<button class="p-2 underline" onclick={hint}>Privacy</button>
	</footer>
</main>

{#snippet daily()}
	<section class="mt-8">
		<div class="flex items-baseline justify-between">
			<h2 class="text-lg font-bold">Today's Levels</h2>
			{#if world.isOnline}<p class="text-sm {quiet}">7 h 12 min left</p>{/if}
		</div>
		{#if !world.isOnline}
			<p class="{card} mt-2 p-4 text-sm">
				Today's Levels need a connection. A new game always works.
			</p>
		{:else}
			<p class="text-sm {quiet}">
				{world.hasPlayed
					? '5-day streak. Safe for today. Your longest was 11.'
					: 'The same four boards for everyone. New ones every day.'}
			</p>
			<div class="mt-2 grid grid-cols-2 gap-2">
				{#each today as { size, stars, line, numbers } (size)}
					<button class="{card} p-3 text-left" onclick={hint}>
						<span class="flex items-center justify-between">
							<span class="text-2xl font-bold">{size}×{size}</span>
							{#if stars && world.hasPlayed}<span class="text-sm">
									<Stars {stars} tight />
								</span>{/if}
						</span>
						<span
							class="block text-sm font-bold tabular-nums {stars && world.hasPlayed
								? ''
								: 'text-blue-600 dark:text-blue-400'}"
						>
							{world.hasPlayed ? line : 'Play'}
						</span>
						<span
							class="mt-2 grid min-h-16 grid-cols-[1fr_auto] text-xs leading-4 tabular-nums {quiet}"
						>
							{#each ['Finished', 'Perfect', 'Fastest', 'Average'] as label, i (label)}
								<span>{label}</span><span class="text-right">{numbers[i]}</span>
							{/each}
						</span>
					</button>
				{/each}
			</div>
			<div class="mt-2 grid grid-cols-[auto_repeat(4,minmax(0,1fr))] items-center gap-2 text-xs">
				<h3 class={quiet}>Yesterday</h3>
				{#each [4, 6, 8, 9] as size (size)}
					<button class="{card} px-1 py-2 text-center" onclick={hint}>
						<span class="block font-bold">{size}×{size}</span>{world.hasPlayed && size < 8
							? '4th'
							: 'Results'}
					</button>
				{/each}
			</div>
		{/if}
	</section>
{/snippet}

{#snippet games()}
	{#if world.hasPlayed}
		{#each [['Your 9×9 game', 3, '6:48'], ['6×6 Level', 4, '1:12']] as [title, stars, time] (title)}
			<button class="{card} mt-2 flex w-full items-center justify-between p-4" onclick={hint}>
				<span class="font-bold">{title}</span>
				<span class="flex items-center gap-3 {quiet}">
					<Stars stars={+stars} /><span class="tabular-nums">{time}</span>
				</span>
			</button>
		{/each}
	{/if}
{/snippet}

{#snippet unfinished()}
	{#if world.hasPlayed}
		<section class="mt-8">
			<h2 class="text-lg font-bold">Continue</h2>
			{@render games()}
		</section>
	{/if}
{/snippet}

{#snippet sizes()}
	<div class="mt-2 grid grid-cols-5 gap-2">
		{#each [2, 4, 6, 8, 9] as size (size)}
			<button
				class="rounded-lg bg-blue-600 py-3 font-bold text-white hover:bg-blue-700"
				onclick={hint}
			>
				{size}×{size}
			</button>
		{/each}
	</div>
{/snippet}

{#snippet newGame()}
	<section class="mt-8">
		<h2 class="text-lg font-bold">New game</h2>
		<p class="text-sm {quiet}">
			A fresh board, just for you. {world.hasPlayed
				? 'You can share it at any time.'
				: 'New here? Start with 2×2.'}
		</p>
		{@render sizes()}
	</section>
{/snippet}
