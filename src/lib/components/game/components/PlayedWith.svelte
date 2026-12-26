<!--
@component
Everyone the player has finished a Match with, and the Head-to-Head with each of them. Only the player
sees it.
-->
<script lang="ts">
	import type { FunctionReturnType } from 'convex/server';
	import type { Account, Connection } from '#lib/account.svelte.ts';
	import { countName, dateName, headToHeadName, nameOf } from '../utils/matchWords.ts';
	import LookUpPage from './LookUpPage.svelte';
	import PlayerBadge from './PlayerBadge.svelte';

	/** How many it asks for at once */
	const PART = 50;

	let { account }: { account: Account } = $props();

	type Answer = NonNullable<FunctionReturnType<Connection['api']['finishedMatches']['playedWith']>>;

	let totals = $state.raw({ played: 0, won: 0 });

	const ask = async (cursor: string | null) => {
		const answer = await account.ask((client, api) =>
			client.query(api.finishedMatches.playedWith, { paginationOpts: { numItems: PART, cursor } })
		);
		if (answer) totals = answer;
		return answer;
	};

	const quiet = 'text-sm text-gray-600 dark:text-gray-400';
	const column = 'w-12 flex-none text-center tabular-nums';
</script>

<LookUpPage
	{account}
	title="Played with"
	empty="Nobody so far. Everyone you finish a Match with is going to be here."
	{ask}
>
	{#snippet top()}
		{#if totals.played}
			<p class="mt-2 text-lg">
				{countName(totals.played, 'Match', 'Matches')}, {totals.won} won
			</p>
			<div class="mt-4 flex items-end px-3 {quiet}" aria-hidden="true">
				<span class="flex-1">Finished ahead</span>
				<span class={column}>You</span>
				<span class={column}>They</span>
			</div>
		{/if}
	{/snippet}
	{#snippet row(player: Answer['page'][number])}
		{@const { ahead, behind, last } = player}
		<div
			class="mt-2 flex items-center rounded-xl border border-gray-300 bg-white p-3 dark:border-gray-700 dark:bg-gray-800"
		>
			<span class="min-w-0 flex-1">
				<span class="flex items-center gap-1.5">
					<b class="min-w-0 wrap-anywhere">{nameOf(player)}</b>
					<PlayerBadge level={player.playerLevel} />
				</span>
				<span class={quiet}>Last Match {dateName(last)}</span>
			</span>
			<span class="sr-only">{headToHeadName(player, 'they')}</span>
			<span class="{column} text-lg {ahead > behind ? 'font-bold' : ''}" aria-hidden="true">
				{ahead}
			</span>
			<span class="{column} text-lg {behind > ahead ? 'font-bold' : ''}" aria-hidden="true">
				{behind}
			</span>
		</div>
	{/snippet}
</LookUpPage>
