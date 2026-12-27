<!--
@component
The Player Level: how far it is to the next one, and what gives XP.
-->
<script lang="ts">
	import type { Account } from '#lib/account.svelte.ts';
	import { currentDays, dayOf } from '#lib/rules/daily.ts';
	import { LEVEL_SIZES } from '#lib/rules/level.ts';
	import { playerLevel, streakXp, xpFor } from '#lib/rules/xp.ts';
	import { getPlayer } from '../ts';
	import { travel } from '../utils/travel';
	import BottomBar from './BottomBar.svelte';
	import JoinList from './JoinList.svelte';
	import Logo from './Logo.svelte';
	import MenuWeather from './MenuWeather.svelte';
	import PlayerBadge, { BADGE_COLOURS } from './PlayerBadge.svelte';
	import ProgressBar from './ProgressBar.svelte';
	import QuestList from './QuestList.svelte';
	import UnlockList from './UnlockList.svelte';

	/** More Mistakes than this make no difference */
	const MANY_MISTAKES = 99;
	const WEEK = 7;

	let { account }: { account: Account } = $props();

	const { daily } = getPlayer();
	const xp = $derived(account.xp ?? 0);
	const now = $derived(playerLevel(xp));

	const today = $derived(daily.today?.day ?? dayOf(Date.now()));
	const days = $derived(currentDays(account.streak ?? null, today));
	const isDone = $derived(account.streak?.last === today);
	const streak = $derived.by(() => {
		const next = `+${streakXp(days + 1)} XP`;
		if (!account.isSignedIn) return 'Your first Daily Level of a day gives extra XP.';
		return isDone
			? `Today gave you +${streakXp(days)} XP extra. Tomorrow gives ${next}.`
			: `Your first Daily Level today gives ${next} extra.`;
	});

	const card =
		'rounded-lg border border-gray-300 bg-white text-left dark:border-gray-700 dark:bg-gray-800';
	const quiet = 'text-sm text-gray-600 dark:text-gray-400';
</script>

<div
	class="isolate flex min-h-dvh flex-col bg-yellow-50 p-4 dark:bg-gray-900 dark:text-white"
	style:view-transition-name="game"
>
	<MenuWeather />
	<main class="mx-auto w-full max-w-xl text-center">
		<Logo />
		<h1 class="mt-8 text-3xl font-bold">Player Level</h1>

		<section class="{card} mt-6 p-4" aria-label="Your Player Level">
			<div class="flex items-center gap-3">
				<PlayerBadge level={now.level} isBig />
				<div class="min-w-0 flex-1">
					<p class="flex justify-between gap-2">
						<b>Player Level {now.level}</b>
						<span class={quiet}>{xp} XP in all</span>
					</p>
					<ProgressBar count={now.xp} goal={now.needed} unit="XP" />
				</div>
			</div>
			<JoinList
				{account}
				isHidden={false}
				invitation="Sign in to earn XP with Daily Levels and quests."
			/>
		</section>

		<section class="{card} mt-2 p-4" aria-labelledby="quests"><QuestList {account} /></section>

		<section class="{card} mt-2 p-4" aria-labelledby="pictures"><UnlockList /></section>

		<section class="{card} mt-2 p-4" aria-labelledby="streak">
			<h2 id="streak" class="font-bold">{days ? `${days}-day streak` : 'Streak'}</h2>
			<p class={quiet}>{streak}</p>
			<ol class="mt-3 grid grid-cols-7 gap-1 text-center">
				{#each { length: WEEK }, i (i)}
					{@const isEarned = i < days}
					{@const isNext = !isDone && i === Math.min(days, WEEK - 1)}
					<li
						class={[
							'rounded-md border py-1',
							isEarned && !isNext
								? 'border-blue-600 bg-blue-600 text-white'
								: isNext
									? 'border-blue-600 dark:border-blue-400'
									: 'border-gray-300 dark:border-gray-600'
						]}
					>
						<span class="block text-xs">Day {i + 1}{i === WEEK - 1 ? '+' : ''}</span>
						<b class="text-sm">+{streakXp(i + 1)}</b>
					</li>
				{/each}
			</ol>
		</section>

		<section class="{card} mt-2 p-4" aria-labelledby="daily">
			<h2 id="daily" class="font-bold">Daily Levels</h2>
			<p class={quiet}>
				Fewer Mistakes give more XP. With numbers in place of the Symbols of the day, you get half.
			</p>
			<dl class="mt-3 grid grid-cols-4 gap-1 text-center">
				{#each LEVEL_SIZES as size (size)}
					<div class="rounded-md border border-gray-300 py-1 dark:border-gray-600">
						<dt class="text-xs">{size}×{size}</dt>
						<dd class="text-sm font-bold">{xpFor(size, MANY_MISTAKES)} to {xpFor(size, 0)}</dd>
					</div>
				{/each}
			</dl>
		</section>

		<section class="{card} mt-2 p-4" aria-labelledby="badge">
			<h2 id="badge" class="font-bold">Your badge</h2>
			<p class={quiet}>
				{account.nickname === null
					? 'You are hidden, so nobody else sees it. With a Nickname, everyone does.'
					: 'Everyone sees it next to your Nickname. It gets a new colour every 10 Player Levels.'}
			</p>
			<p class="mt-3 flex flex-wrap justify-between gap-1">
				{#each BADGE_COLOURS as [level] (level)}<PlayerBadge {level} />{/each}
			</p>
		</section>

		<p class="mt-4 text-left {quiet}">
			XP never goes away. Your own games only count for quests, because everyone gets the same Daily
			Levels.
		</p>
	</main>
	<BottomBar>
		<button class="{card} w-full px-6 py-3 !text-center" onclick={() => travel('/')}>Home</button>
	</BottomBar>
</div>
