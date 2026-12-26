<!--
@component
The Monthly Ranking of this month, and the final one of last month.
-->
<script lang="ts">
	import type { FunctionReturnType } from 'convex/server';
	import type { Account, Connection } from '#lib/account.svelte.ts';
	import { LEVEL_SIZES } from '#lib/rules/level.ts';
	import { lastDayOf, pointsPerStar } from '#lib/rules/points.ts';
	import { getPlayer } from '../ts';
	import { monthName, timeLeft } from '../utils/day.svelte.ts';
	import { keepAsking } from '../utils/keepAsking.svelte.ts';
	import { travel } from '../utils/travel';
	import BottomBar from './BottomBar.svelte';
	import JoinList from './JoinList.svelte';
	import Logo from './Logo.svelte';
	import MenuWeather from './MenuWeather.svelte';
	import MonthlyRanking from './MonthlyRanking.svelte';

	let { account }: { account: Account } = $props();

	type Answer = FunctionReturnType<Connection['api']['monthlyRanking']['list']>;

	const player = getPlayer();
	let answer = $state.raw<Answer>(null);
	let isReachable = $state(true);
	let isLast = $state(false);
	// The start page knows the first three already
	const ranking = $derived(
		isLast ? answer?.lastMonth : (answer?.thisMonth ?? player.daily.today?.ranking)
	);
	const left = $derived(ranking && timeLeft(lastDayOf(ranking.month)));

	let questions = 0;
	async function ask() {
		const question = ++questions;
		const news = await account
			.ask((client, api) => client.query(api.monthlyRanking.list, {}))
			.catch(() => null);
		if (question !== questions) return;
		isReachable = news !== null;
		answer = news ?? answer;
	}
	keepAsking(
		() => account,
		() => !isReachable,
		ask
	);

	const quiet = 'text-sm text-gray-600 dark:text-gray-400';
	const card = 'rounded-lg border border-gray-300 bg-white dark:border-gray-700 dark:bg-gray-800';
	const perStar = LEVEL_SIZES.map((size) => `${pointsPerStar(size)} on ${size}×${size}`);
</script>

<div
	class="isolate flex min-h-dvh flex-col bg-yellow-50 p-4 dark:bg-gray-900 dark:text-white"
	style:view-transition-name="game"
>
	<MenuWeather />
	<main class="mx-auto w-full max-w-xl text-center">
		<Logo />
		<h1 class="mt-8 text-3xl font-bold">Monthly Ranking</h1>

		<div class="mt-6 grid grid-cols-2 gap-2">
			{#each ['This month', 'Last month'] as name, i (name)}
				{@const isChosen = isLast === !!i}
				<button
					class={[
						'rounded-lg px-4 py-2',
						isChosen ? 'bg-blue-600 font-bold text-white' : `${card} hover:border-blue-400`
					]}
					aria-pressed={isChosen}
					onclick={() => (isLast = !!i)}
				>
					{name}
				</button>
			{/each}
		</div>

		<section class="{card} mt-2 p-2 text-left sm:p-3" aria-labelledby="month">
			<div class="flex flex-wrap items-baseline justify-between gap-x-4 px-2">
				<h2 id="month" class="font-bold">
					{ranking ? monthName(ranking.month) : isReachable ? 'Loading…' : 'No connection'}
				</h2>
				{#if ranking}
					<p class={quiet}>{left && !isLast ? `Ends in ${left}` : 'This one is final'}</p>
				{/if}
			</div>
			{#if !isReachable}
				<p class="mt-1 px-2 text-sm" role="note">
					{ranking
						? 'There is no connection, so this may be out of date.'
						: 'The Monthly Ranking cannot be reached right now. It appears as soon as there is a connection.'}
				</p>
			{/if}
			{#if ranking}
				<MonthlyRanking {ranking} />
			{/if}
			<JoinList
				{account}
				isHidden={ranking?.mine?.nickname === null}
				invitation={isLast ? null : 'Sign in to earn Points with Daily Levels.'}
			/>
		</section>

		<p class="mt-4 text-left {quiet}">
			Every Star on a Daily Level earns Points: {perStar.slice(0, -1).join(', ')} and {perStar.at(
				-1
			)}. A game with three or four Stars is won. With equal Points, less playing time is better.
		</p>
	</main>
	<BottomBar>
		<button class="{card} w-full px-6 py-3" onclick={() => travel('/')}>Home</button>
	</BottomBar>
</div>
