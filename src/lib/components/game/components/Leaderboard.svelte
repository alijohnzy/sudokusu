<!--
@component
The Leaderboard of a Level, live for as long as it is on the screen. Somebody who is on no public list
sees their own row anyway, marked as only theirs.
-->
<script lang="ts">
	import { flip } from 'svelte/animate';
	import { cubicOut } from 'svelte/easing';
	import type { ConnectionState } from 'convex/browser';
	import type { FunctionReturnType } from 'convex/server';
	import { isUp, type Account, type Connection } from '#lib/account.svelte.ts';
	import { readDaily } from '#lib/rules/daily.ts';
	import type { LevelPath } from '#lib/rules/level.ts';
	import { starsFor } from '#lib/rules/stars.ts';
	import { getPlayer } from '../ts';
	import { formatTime } from '../utils/formatTime';
	import { timeLeft } from '../utils/day.svelte.ts';
	import { moveTime, rise } from '../utils/motion';
	import { ordinal } from '../utils/ordinal';
	import AccountWindow from './AccountWindow.svelte';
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
	let showAccount = $state(false);

	/** How long a Result still counts. Always, except on a Daily Level. */
	const left = $derived.by(() => {
		const daily = readDaily(path);
		return daily ? timeLeft(daily.day) : undefined;
	});

	/** What this device knows, for as long as the account can still get it */
	const onDevice = $derived.by(() => {
		const { time, mistakes, note } = player.results.get(path) ?? {};
		if (time === undefined || mistakes === undefined || left === null) return undefined;
		return note && note !== 'KNOWN' && note !== 'SAVED_PLACE' ? undefined : { time, mistakes };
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
	const rows = $derived.by(() => {
		const others = (list?.rows ?? [])
			.filter(({ nickname }) => nickname !== mine?.nickname)
			.map((row) => ({ ...row, key: row.nickname, isMine: false }));
		if (!mine || !hasArrived) return others.slice(0, top);
		const above = others.filter(({ place }) => place < mine.place);
		return [
			...above.slice(0, top),
			{ ...mine, key: '', isMine: true },
			...others.slice(above.length, Math.max(above.length, top - 1))
		];
	});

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

	const button = 'mt-2 rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700';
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

	{#if rows.length}
		<ol
			class="mt-2 grid grid-cols-[auto_minmax(0,1fr)_auto_auto] gap-x-2 text-sm tabular-nums sm:gap-x-3"
		>
			{#each rows as { key, isMine, place, nickname, time, mistakes }, i (key)}
				{@const isHidden = nickname === null}
				<li
					animate:flip={{ duration: moveTime(420), easing: cubicOut }}
					in:rise
					aria-current={isMine || undefined}
					class={[
						'col-span-full grid grid-cols-subgrid items-center rounded-md px-2 py-1.5',
						isMine && 'relative z-10 font-bold',
						isMine && !isHidden && 'bg-blue-100 dark:bg-blue-900',
						isHidden && 'bg-white outline-1 outline-blue-400 outline-dashed dark:bg-gray-800',
						// Somebody is missing between this row and the one above
						isMine &&
							place > i + 1 &&
							"mt-5 before:absolute before:-top-5 before:left-3 before:content-['⋯']"
					]}
				>
					<span class="text-right">{isHidden ? `(${place})` : place}</span>
					<span class={{ truncate: !isHidden }}>
						{nickname ?? 'You'}
						{#if isHidden}
							<span class="block text-xs font-normal">Only visible to you</span>
						{/if}
					</span>
					<span class="text-xs"><Stars stars={starsFor(mistakes)} tight /></span>
					<span class="text-right">{formatTime(time, { tenths: true })}</span>
				</li>
			{/each}
		</ol>
	{/if}

	{#if mine?.nickname === null && account.isSignedOut}
		<p class="mt-3 px-2 text-center text-sm">
			Sign in {left ? `within ${left} ` : ''}to take your place.
			<button class="block w-full {button}" onclick={() => (showAccount = true)}>Sign in</button>
		</p>
	{:else if mine?.nickname === null && account.nickname === null}
		<p class="mt-3 px-2 text-center text-sm">
			You are hidden, so nobody else sees your Result.
			<button class="block w-full {button}" onclick={() => (showAccount = true)}>
				Pick a Nickname
			</button>
		</p>
	{/if}
</section>

{#if showAccount || account.isNew || account.problem}
	<AccountWindow
		{account}
		onlyNickname={account.nickname === null}
		onClose={() => (showAccount = false)}
	/>
{/if}
