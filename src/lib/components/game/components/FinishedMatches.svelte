<!--
@component
The Matches of the last 30 days, to watch them again. One whose end the player has not seen only says so.
-->
<script lang="ts">
	import type { Account } from '#lib/account.svelte.ts';
	import { matchPath } from '#lib/rules/matchSettings.ts';
	import type { FinishedMatch } from '../ts/matches.svelte.ts';
	import { dateName, endName, nameOf } from '../utils/matchWords.ts';
	import { travel } from '../utils/travel';
	import LookUpPage from './LookUpPage.svelte';
	import MatchRow from './MatchRow.svelte';

	/** How many it asks for at once */
	const PART = 20;

	let { account }: { account: Account } = $props();

	const ask = (cursor: string | null) =>
		account.ask((client, api) =>
			client.query(api.finishedMatches.list, { paginationOpts: { numItems: PART, cursor } })
		);

	const quiet = 'text-sm text-gray-600 dark:text-gray-400';
	const nameIn = ({ players, me }: FinishedMatch, i: number) =>
		i === me ? 'You' : nameOf(players[i]);
</script>

<LookUpPage
	{account}
	title="Finished Matches"
	empty="There are none so far. Once a Match is over, you can watch it here again."
	{ask}
>
	{#snippet top()}
		<p class="mt-2 {quiet}">You can watch each one again for 30 days.</p>
	{/snippet}
	{#snippet row(match: FinishedMatch)}
		<div
			class="mt-2 rounded-xl border border-gray-300 bg-white dark:border-gray-700 dark:bg-gray-800"
		>
			<MatchRow {match} onOpen={() => travel(matchPath(match.code))}>
				{#snippet corner()}
					<span class="flex-none {quiet}">{dateName(match.ended)}</span>
				{/snippet}
				{#if match.winners}
					<span class="ml-auto text-sm font-bold wrap-anywhere">
						{endName(match.winners.map((i) => nameIn(match, i)))}
					</span>
				{:else}
					<b class="ml-auto text-sm text-blue-600 dark:text-blue-400">See the end</b>
				{/if}
			</MatchRow>
		</div>
	{/snippet}
</LookUpPage>
