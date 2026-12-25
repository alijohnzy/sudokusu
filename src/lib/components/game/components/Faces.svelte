<!--
@component
Some players of a Match, one over the other. Says nothing to a screen reader.
-->
<script lang="ts">
	import type { MatchPlayer } from '../ts/match.svelte.ts';
	import Face from './Face.svelte';

	let {
		players,
		most = 3,
		size = 28
	}: {
		players: MatchPlayer[];
		most?: number;
		/** In pixels */
		size?: number;
	} = $props();

	const shown = $derived(players.length > most ? players.slice(0, most - 1) : players);
	const ring = 'rounded-full ring-2 ring-white not-first:-ml-1 dark:ring-gray-800';
</script>

<span class="flex flex-none" aria-hidden="true">
	{#each shown as player, i (i)}
		<span class="flex {ring}"><Face {player} {size} /></span>
	{/each}
	{#if shown.length < players.length}
		<span
			class="{ring} grid place-items-center bg-gray-200 text-xs font-bold dark:bg-gray-600"
			style:width="{size}px"
			style:height="{size}px"
		>
			+{players.length - shown.length}
		</span>
	{/if}
</span>
