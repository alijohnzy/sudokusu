<!--
@component
The pictures that come with a Player Level. Those that the player does not have yet are in the fog.
-->
<script lang="ts">
	import { playerLevelFor, SYMBOL_SETS, SYMBOLS } from '#lib/rules/symbols.ts';
	import { chosenSymbols } from '../utils/chosenSymbols.svelte.ts';
	import Fog from './Fog.svelte';
	import Sign from './Sign.svelte';

	const sets = SYMBOL_SETS.filter(playerLevelFor);
	/** As many as fit in one line on a small phone */
	const SHOWN = 7;
</script>

<h2 id="pictures" class="font-bold">Pictures to unlock</h2>
<p class="text-sm text-gray-600 dark:text-gray-400">
	Begin games with them in place of the numbers. When a friend sends you a board, it opens at any
	Player Level.
</p>
<ul class="mt-3 space-y-3">
	{#each sets as set (set)}
		{@const isUnlocked = chosenSymbols.isUnlocked(set)}
		<li>
			<p class="flex justify-between gap-2 text-sm">
				<b>{SYMBOLS[set].name}</b>
				{#if isUnlocked}
					<b class="text-green-700 dark:text-green-400">✓ Unlocked</b>
				{:else}
					<span>Player Level {playerLevelFor(set)}</span>
				{/if}
			</p>
			<Fog isGone={isUnlocked}>
				<p
					class="mt-2 grid h-8 grid-cols-7 place-items-center font-bold text-gray-500 [--sign-size:1.75rem] dark:text-gray-400"
					aria-hidden="true"
				>
					{#each { length: SHOWN }, i (i)}
						{#if isUnlocked}<Sign number={i + 1} symbols={set} />{:else}<span>?</span>{/if}
					{/each}
				</p>
			</Fog>
		</li>
	{/each}
</ul>
