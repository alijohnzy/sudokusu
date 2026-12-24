<!--
@component
The Leaderboard of a Level, live for as long as it is on the screen. Somebody who is on no public list
sees their own row anyway, marked as only theirs.
-->
<script lang="ts">
	import type { ConnectionState } from 'convex/browser';
	import type { FunctionReturnType } from 'convex/server';
	import { isUp, type Account, type Connection } from '#lib/account.svelte.ts';
	import { readDaily } from '#lib/rules/daily.ts';
	import type { LevelPath } from '#lib/rules/level.ts';
	import { starsFor } from '#lib/rules/stars.ts';
	import { getPlayer } from '../ts';
	import { isRefused } from '../ts/types';
	import { formatTime } from '../utils/formatTime';
	import { timeLeft } from '../utils/day.svelte.ts';
	import { moveTime } from '../utils/motion';
	import { ordinal } from '../utils/ordinal';
	import JoinList from './JoinList.svelte';
	import RankedList from './RankedList.svelte';
	import Stars from './Stars.svelte';

	let {
		path,
		account,
		top = 50,
		arrives = false
	}: {
		path: LevelPath;
		account: Account;
		/** How many rows there are above the player's own */
		top?: number;
		/** The player's own row comes a moment later, and the others make room */
		arrives?: boolean;
	} = $props();

	type List = FunctionReturnType<Connection['api']['leaderboards']['list']>;

	const player = getPlayer();
	let list: List | undefined = $state.raw();
	let isReachable = $state(true);
	let hasArrived = $derived(!arrives);

	/** How long a Result still counts. Always, except on a Daily Level. */
	const left = $derived.by(() => {
		const daily = readDaily(path);
		return daily ? timeLeft(daily.day) : undefined;
	});

	/** What this device knows, for as long as the account can still get it */
	const onDevice = $derived.by(() => {
		const { time, mistakes, note } = player.results.get(path) ?? {};
		if (time === undefined || mistakes === undefined || left === null) return undefined;
		return isRefused(note) ? undefined : { time, mistakes };
	});

	$effect(() => {
		const question = { level: path, mine: onDevice };
		const fail = () => (isReachable = false);
		return account.follow(({ client, api }) => {
			const look = (state: ConnectionState) => (isReachable = isUp(state));
			look(client.connectionState());
			const stops = [
				client.onUpdate(
					api.leaderboards.list,
					question,
					(news) => {
						list = news;
						isReachable = true;
					},
					fail
				),
				client.subscribeToConnectionState(look)
			];
			return () => stops.forEach((stop) => stop());
		}, fail);
	});

	$effect(() => {
		if (!list || hasArrived) return;
		const timer = setTimeout(() => (hasArrived = true), moveTime(1100));
		return () => clearTimeout(timer);
	});

	const mine = $derived(list?.mine);
	type Row = List['rows'][number] | NonNullable<List['mine']>;

	const summary = $derived.by(() => {
		if (!list) return isReachable ? 'Loading…' : '';
		const { players } = list;
		if (!mine && !players)
			return left === null ? 'Nobody finished in time.' : 'Nobody is here yet. Be the first!';
		const all = players === 1 ? '1 player' : `${players} players`;
		if (!mine) return `${all} finished this Level.`;
		const place = ordinal(mine.place);
		return mine.nickname ? `You are ${place} of ${all}.` : `You would be ${place}.`;
	});
</script>

<section
	aria-label="Leaderboard"
	class="rounded-lg border border-gray-300 bg-white p-2 text-left sm:p-3 dark:border-gray-700 dark:bg-gray-800"
>
	<div class="flex flex-wrap items-baseline justify-between gap-x-4 px-2">
		<h2 class="font-bold">Leaderboard</h2>
		<p class="text-sm text-gray-600 dark:text-gray-400">{summary}</p>
	</div>

	{#if !isReachable}
		<p class="mt-1 px-2 text-sm" role="note">
			{list
				? 'There is no connection, so this may be out of date.'
				: 'The Leaderboard cannot be reached right now. It appears as soon as there is a connection.'}
		</p>
	{/if}

	<RankedList rows={list?.rows ?? []} {mine} {top} isComplete={hasArrived} columns={2}>
		{#snippet numbers({ time, mistakes }: Row)}
			<span class="text-xs"><Stars stars={starsFor(mistakes)} tight /></span>
			<span class="text-right">{formatTime(time, { tenths: true })}</span>
		{/snippet}
	</RankedList>

	<JoinList
		{account}
		isHidden={mine?.nickname === null}
		invitation={mine?.nickname === null
			? `Sign in ${left ? `within ${left} ` : ''}to take your place.`
			: null}
	/>
</section>
