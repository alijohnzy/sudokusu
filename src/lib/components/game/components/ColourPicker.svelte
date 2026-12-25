<!--
@component
The 8 colours of a Match. The taken ones show who has them.
-->
<script lang="ts">
	import { COLOURS } from '#lib/rules/matchSettings.ts';
	import type { MatchPlayer } from '../ts/match.svelte.ts';
	import { nameOf } from '../utils/matchWords.ts';
	import Face from './Face.svelte';

	let {
		players,
		me,
		onPick
	}: {
		players: MatchPlayer[];
		me: number;
		onPick: (colour: number) => void;
	} = $props();

	const ownerOf = (colour: number) => players.find((player) => player.colour === colour);
</script>

<div class="grid grid-cols-8 gap-1">
	{#each { length: COLOURS }, colour (colour)}
		{@const owner = ownerOf(colour)}
		{@const isMine = owner === players[me]}
		<button
			class="grid aspect-square max-h-12 place-items-center rounded-lg border-2 {isMine
				? 'border-current'
				: 'border-transparent'}"
			style:color="var(--player-{colour})"
			aria-label="Colour {colour + 1}{owner ? `, ${isMine ? 'yours' : nameOf(owner)}` : ''}"
			aria-pressed={isMine}
			disabled={!!owner && !isMine}
			onclick={() => onPick(colour)}
		>
			{#if owner && !isMine}
				<span class="grid opacity-35"><Face player={owner} size={28} /></span>
			{:else}
				<span class="size-7 rounded-lg bg-current"></span>
			{/if}
		</button>
	{/each}
</div>
