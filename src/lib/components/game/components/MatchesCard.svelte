<!--
@component
The way from the start page to the Matches. It always has the same height, however many there are, and
says when it is the player's Turn.
-->
<script lang="ts">
	import type { Account } from '#lib/account.svelte.ts';
	import { getPlayer } from '../ts';
	import { canStart, othersIn } from '../ts/matches.svelte.ts';
	import { countName, leftName, listOf, nameOf } from '../utils/matchWords.ts';
	import Faces from './Faces.svelte';

	let {
		account,
		isShared,
		onOpen
	}: {
		account: Account;
		/** Whether the Matches page grows out of the card */
		isShared: boolean;
		onOpen: () => void;
	} = $props();

	const { matches, daily } = getPlayer();

	$effect(() => {
		if (account.isSignedIn) return matches.follow(account);
	});

	const isReachable = $derived(account.isSignedIn ? matches.isReachable : daily.isReachable);
	const isKnown = $derived(account.isSignedOut || (account.isSignedIn && !!matches.answer));
	const shown = $derived.by(() => {
		const nothing = { count: 0, turns: 0, news: 0, first: null, players: [] };
		if (!isReachable || !isKnown || account.isSignedOut) return nothing;
		const { count, myTurn, news, invites, others } = matches;
		// Those first who are waiting
		const players = [...myTurn, ...news, ...invites, ...others].flatMap(othersIn);
		return {
			count,
			turns: myTurn.length,
			news: news.length + invites.filter(canStart).length,
			first: myTurn.at(0) ?? null,
			// Everyone once, but nobody knows which hidden players are the same
			players: players.filter(
				({ nickname }, i) => !nickname || i === players.findIndex((p) => p.nickname === nickname)
			)
		};
	});
	const title = $derived.by(() => {
		const { count, turns } = shown;
		if (turns === 1) return 'Your Turn';
		if (turns) return `Your Turn in ${turns} Matches`;
		return count ? countName(count, 'Match', 'Matches') : 'Matches';
	});
	const text = $derived.by(() => {
		if (!isReachable) return 'Matches need a connection.';
		if (!isKnown) return '';
		if (matches.isPaused && account.isSignedIn) return 'Matches are having a short break.';
		if (shown.news) return shown.news === 1 ? 'Something is new' : `${shown.news} have news`;
		return shown.count ? 'Waiting for others' : 'Take turns on one board with 1 to 7 others.';
	});
</script>

<button
	class="mt-6 flex w-full items-center gap-3 rounded-xl border bg-white p-4 text-left dark:bg-gray-800 {shown.turns
		? 'border-blue-600 dark:border-blue-400'
		: 'border-gray-300 dark:border-gray-700'}"
	style:view-transition-name={isShared ? 'game' : null}
	disabled={!isReachable}
	onclick={onOpen}
>
	{#if shown.players.length}<Faces players={shown.players} />{/if}
	<span class="min-w-0 flex-1">
		<b class="block {shown.turns ? 'text-blue-600 dark:text-blue-400' : ''}">{title}</b>
		<span class="flex h-5 text-sm text-gray-600 dark:text-gray-400">
			{#if shown.first && !matches.isPaused}
				{@const names = othersIn(shown.first).map(nameOf)}
				<span class="truncate">{listOf(names, 2)}</span>
				<span class="flex-none whitespace-pre tabular-nums">
					: <span
						class={matches.isLate(shown.first) ? 'font-bold text-red-600 dark:text-red-400' : ''}
					>
						{leftName(matches.left(shown.first))} left
					</span>{shown.news ? `, ${shown.news} new` : ''}
				</span>
			{:else}
				<span class="truncate">{text}</span>
			{/if}
		</span>
	</span>
	{#if isReachable}
		<span class="text-2xl text-gray-600 dark:text-gray-400" aria-hidden="true">›</span>
	{/if}
</button>
