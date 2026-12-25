<!--
@component
A Match in a list: who plays, and its settings. What goes in the corner and at the end depends on the
list.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { areSettings, matchName } from '#lib/rules/matchSettings.ts';
	import { inSymbols } from '#lib/rules/symbols.ts';
	import type { ListedMatch } from '../ts/matches.svelte.ts';
	import { othersIn } from '../ts/matches.svelte.ts';
	import { listOf, nameOf, timeName } from '../utils/matchWords.ts';
	import Face from './Face.svelte';

	let {
		match,
		current = null,
		onOpen,
		corner,
		children,
		below
	}: {
		match: Pick<ListedMatch, 'settings' | 'players' | 'me'>;
		/** Whose Turn it is */
		current?: number | null;
		onOpen: () => void;
		corner?: Snippet;
		/** Next to the players */
		children: Snippet;
		below?: Snippet;
	} = $props();

	const { settings, players, me } = $derived(match);
	const title = $derived(listOf(othersIn(match).map(nameOf), 3) || 'Nobody has joined yet');
</script>

<button class="block w-full p-3 text-left" onclick={onOpen}>
	<span class="flex items-baseline justify-between gap-2">
		<b class="line-clamp-2 wrap-anywhere">{title}</b>
		{@render corner?.()}
	</span>
	<span class="block text-sm text-gray-600 dark:text-gray-400">
		{#if areSettings(settings)}
			{matchName(settings)}{inSymbols(settings.symbols)}, {timeName(settings.seconds)} per Turn
		{:else}
			Needs the new version of SudokuSu
		{/if}
	</span>
	<span class="mt-2 flex flex-wrap items-center gap-x-0.5 gap-y-1">
		{#each players as player, i (i)}
			<span
				class="p-0.5 {i === me ? 'rounded-[32%]' : 'rounded-full'} {i === current ? 'ring-2' : ''}"
				style:--tw-ring-color="var(--player-{player.colour})"
			>
				<span class="flex"><Face {player} isMe={i === me} size={26} /></span>
			</span>
		{/each}
		{@render children()}
	</span>
	{@render below?.()}
</button>
