<!--
@component
A Match after its start. The board itself comes with the next step.
-->
<script lang="ts">
	import type { FunctionReturnType } from 'convex/server';
	import type { Connection } from '#lib/account.svelte.ts';
	import { isQuick, matchName, type MatchSettings } from '#lib/rules/matchSettings.ts';
	import type { LiveMatch, ShownMatch } from '../ts/match.svelte.ts';
	import { nameOf } from '../utils/matchWords.ts';
	import { travel } from '../utils/travel';
	import Countdown from './Countdown.svelte';
	import Face from './Face.svelte';
	import Logo from './Logo.svelte';

	let {
		match,
		shown,
		settings,
		board
	}: {
		match: LiveMatch;
		shown: ShownMatch;
		settings: MatchSettings;
		board: NonNullable<FunctionReturnType<Connection['api']['turns']['board']>>;
	} = $props();

	const { players, me } = $derived(shown);
	/** Whose Turn it is, or null at the end */
	const current = $derived(board.game.toPlay.at(0) ?? null);

	$effect(() => match.visit());
</script>

{#if isQuick(settings) && current !== null}
	<Countdown until={board.began}>
		{current === me ? 'You start' : `${nameOf(players[current])} starts`}
	</Countdown>
{/if}

<Logo />
<h1 class="mt-6 text-3xl font-bold">{matchName(settings)}</h1>
<ul class="mt-6 flex flex-wrap justify-center gap-2">
	{#each players as player, i (i)}
		<li>
			<Face {player} isMe={i === me} size={40} />
			<span class="sr-only">{nameOf(player)}</span>
		</li>
	{/each}
</ul>
<p class="mt-6 text-lg">
	{#if current === null}
		This Match is over.
	{:else}
		{current === me ? 'It is your Turn.' : `It is the Turn of ${nameOf(players[current])}.`}
	{/if}
</p>
<button
	class="mt-8 w-full rounded-lg border border-gray-300 bg-white px-6 py-3 dark:border-gray-600 dark:bg-gray-800"
	onclick={() => travel('/')}
>
	Home
</button>
