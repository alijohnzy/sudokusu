<!--
@component
Every set of Symbols with nine of its signs. Picking one changes new games only. Those that the player has
not unlocked lead to the page of the Player Level.
-->
<script lang="ts">
	import { playerLevelFor, SYMBOLS } from '#lib/rules/symbols.ts';
	import { chosenSymbols, OFFERED_SETS } from '../utils/chosenSymbols.svelte.ts';
	import { travel } from '../utils/travel';
	import BottomBar from './BottomBar.svelte';
	import Dialog from './Dialog.svelte';
	import Sign from './Sign.svelte';

	let { onClose }: { onClose: () => void } = $props();

	const locked = $derived(OFFERED_SETS.filter((set) => !chosenSymbols.isUnlocked(set)));
</script>

<Dialog label="Symbols">
	<h2 class="text-xl font-bold">Symbols</h2>
	<p class="mt-2 text-sm text-gray-600 dark:text-gray-400">
		They take the place of 1 to 9. Every game picks others, and the keys say how to read a letter.
		Smaller boards use fewer, and 2×2 always has numbers.
	</p>
	<div class="mt-4 grid gap-2">
		{#each [null, ...OFFERED_SETS.filter(chosenSymbols.isUnlocked)] as symbols (symbols)}
			{@const isChosen = symbols === chosenSymbols.current}
			<button
				class="rounded-xl border bg-white px-3 py-1.5 text-left dark:bg-gray-900 {isChosen
					? 'border-blue-600 ring-2 ring-blue-600 dark:border-blue-400 dark:ring-blue-400'
					: 'border-gray-300 dark:border-gray-700'}"
				aria-label={symbols ? SYMBOLS[symbols].name : 'Numbers'}
				aria-pressed={isChosen}
				onclick={() => chosenSymbols.choose(symbols)}
			>
				<span class="text-sm">{symbols ? SYMBOLS[symbols].name : 'Numbers'}</span>
				<span
					class="mt-0.5 grid grid-cols-9 place-items-center text-xl leading-7 font-bold [--sign-size:1.5rem]"
				>
					{#each { length: 9 }, i (i)}<span><Sign number={i + 1} {symbols} /></span>{/each}
				</span>
			</button>
		{/each}
		{#each locked as set (set)}
			<button
				class="flex justify-between gap-2 rounded-xl border border-dashed border-gray-400 px-3 py-2.5 text-sm dark:border-gray-600"
				onclick={() => travel('/player-level')}
			>
				<span>{SYMBOLS[set].name}</span>
				<span class="text-gray-600 dark:text-gray-400">
					at Player Level {playerLevelFor(set)} <span aria-hidden="true">›</span>
				</span>
			</button>
		{/each}
	</div>
	<BottomBar isInWindow>
		<button
			class="w-full rounded-lg bg-blue-600 px-6 py-3 text-white hover:bg-blue-700"
			onclick={onClose}
		>
			Done
		</button>
	</BottomBar>
</Dialog>
