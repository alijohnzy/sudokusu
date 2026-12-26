<!--
@component
Every letter and picture that a board can show, with how often the player has placed it. Those that they
have never seen are under the fog, and nothing here says which ones they are.
-->
<script lang="ts">
	import { signsOf, SYMBOL_SETS, SYMBOLS, type SymbolSet } from '#lib/rules/symbols.ts';
	import { getPlayer } from '../ts';
	import { chosenSymbols } from '../utils/chosenSymbols.svelte.ts';
	import { travel } from '../utils/travel';
	import CollectionList from './CollectionList.svelte';
	import Logo from './Logo.svelte';
	import MenuWeather from './MenuWeather.svelte';

	const player = getPlayer();
	const collection = $derived(player.totals.collection ?? {});
	const foundIn = (set: SymbolSet) =>
		signsOf(set).filter((sign) => collection[sign] !== undefined).length;

	let chosen: SymbolSet = $state(
		chosenSymbols.current ?? SYMBOL_SETS.find((set) => foundIn(set)) ?? SYMBOL_SETS[0]
	);

	const card = 'border border-gray-300 bg-white dark:border-gray-700 dark:bg-gray-800';
	const quiet = 'text-sm text-gray-600 dark:text-gray-400';
</script>

<div
	class="isolate min-h-screen bg-yellow-50 p-4 dark:bg-gray-900 dark:text-white"
	style:view-transition-name="game"
>
	<MenuWeather />
	<main class="mx-auto max-w-xl text-center">
		<Logo />
		<h1 class="mt-8 text-3xl font-bold">Collection</h1>
		<p class="mt-2 {quiet}">
			Play with Symbols to lift the fog. The bars show how often you have placed each one.
		</p>

		<div class="mt-6 grid grid-cols-3 gap-2">
			{#each SYMBOL_SETS as set (set)}
				{@const isChosen = set === chosen}
				<button
					class={[
						'rounded-lg py-1.5',
						isChosen
							? 'border border-blue-600 bg-blue-600 text-white'
							: `${card} hover:border-blue-400`
					]}
					aria-pressed={isChosen}
					onclick={() => (chosen = set)}
				>
					<span class="block font-bold">{SYMBOLS[set].name}</span>
					<span
						class="block text-xs tabular-nums {isChosen ? '' : 'text-gray-600 dark:text-gray-400'}"
					>
						{foundIn(set)} of {signsOf(set).length}
					</span>
				</button>
			{/each}
		</div>

		{#key chosen}
			<CollectionList set={chosen} {collection} />
		{/key}

		<button class="{card} mt-6 w-full rounded-lg px-6 py-3" onclick={() => travel('/')}>
			Home
		</button>
	</main>
</div>
