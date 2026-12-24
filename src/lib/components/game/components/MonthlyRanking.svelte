<!--
@component
Who has the most Points in a month. `short` leaves out what they come from.
-->
<script lang="ts">
	import type { Month } from '../ts/daily.svelte';
	import { monthName } from '../utils/day.svelte.ts';
	import { ordinal } from '../utils/ordinal';
	import RankedList from './RankedList.svelte';

	let { ranking, short = false }: { ranking: Month; short?: boolean } = $props();

	type Row = Month['rows'][number];

	const summary = $derived.by(() => {
		const { mine, players, month } = ranking;
		if (!mine && !players) return `Nobody has Points in ${monthName(month)}.`;
		const all = players === 1 ? '1 player' : `${players} players`;
		if (!mine) return all;
		return mine.nickname
			? `You are ${ordinal(mine.place)} of ${all}.`
			: `You would be ${ordinal(mine.place)}.`;
	});

	const detailsOf = ({ games, wins, streak }: Row) =>
		[
			games === 1 ? '1 game' : `${games} games`,
			`${Math.round((100 * wins) / games)}% won`,
			streak && `${streak}-day streak`
		]
			.filter(Boolean)
			.join(', ');
</script>

<p class="px-2 text-sm text-gray-600 dark:text-gray-400">{summary}</p>
<RankedList
	rows={ranking.rows}
	mine={ranking.mine}
	top={ranking.rows.length}
	columns={1}
	details={short ? undefined : details}
>
	{#snippet numbers({ points }: Row)}
		<span class="text-right">{points} {points === 1 ? 'Point' : 'Points'}</span>
	{/snippet}
</RankedList>

{#snippet details(row: Row)}
	<span class="text-xs font-normal text-gray-600 dark:text-gray-400">{detailsOf(row)}</span>
{/snippet}
