<!--
@component
The letters or pictures of one set, in the order of how often the player has placed them. Those that are new
since they last looked come out of the fog one after the other.
-->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { flip } from 'svelte/animate';
	import { fade } from 'svelte/transition';
	import {
		LEARNED,
		meaningOf,
		nameOf,
		readingOf,
		signsOf,
		type SymbolSet
	} from '#lib/rules/symbols.ts';
	import { fadeTime, moveTime } from '../utils/motion';
	import Fog from './Fog.svelte';
	import Sign from './Sign.svelte';

	/** Where the device remembers which ones the player has seen here */
	const SHOWN = 'collection-shown';
	/** Where it remembers how they like the list */
	const VIEW = 'collection-view';

	let { set, collection }: { set: SymbolSet; collection: Record<string, number> } = $props();

	const signs = $derived(signsOf(set));
	const isLetters = $derived(readingOf(set, 1) !== null);
	const isFound = (sign: string) => collection[sign] !== undefined;
	const learned = $derived(signs.filter((sign) => collection[sign] >= LEARNED).length);

	let view = $state({
		isLeastFirst: false,
		hidesUnknown: false,
		...JSON.parse(localStorage.getItem(VIEW) ?? '{}')
	});
	function change(to: Partial<typeof view>) {
		Object.assign(view, to);
		localStorage.setItem(VIEW, JSON.stringify(view));
	}
	/** Without the ones that the player has not found */
	const found = $derived(
		signs
			.filter((sign) => isFound(sign))
			.sort((a, b) => (collection[b] - collection[a]) * (view.isLeastFirst ? -1 : 1))
	);
	const unknown = $derived(signs.filter((sign) => !isFound(sign)));
	const hasFog = $derived(unknown.length > 0 && !view.hidesUnknown);

	const before: string[] = JSON.parse(localStorage.getItem(SHOWN) ?? '[]');
	const news = untrack(() => found.filter((sign) => !before.includes(sign)));
	let isOpen = $state(false);
	onMount(() => {
		isOpen = true;
		if (news.length) localStorage.setItem(SHOWN, JSON.stringify([...before, ...news]));
	});
</script>

<p class="mt-6 text-left text-sm">
	{#if isLetters && learned}<b>{learned} learned.</b>{/if}
	A bar is full after {LEARNED} times{isLetters ? ', and then you know the letter' : ''}.
</p>
<div class="mt-3 flex items-center justify-between gap-2 text-sm">
	<div class="flex gap-1" role="group" aria-label="Order">
		{#each ['Most first', 'Least first'] as name, i (name)}
			{@const isChosen = view.isLeastFirst === !!i}
			<button
				class="rounded-lg border px-2.5 py-2 {isChosen
					? 'border-blue-600 bg-blue-600 text-white'
					: 'border-gray-300 bg-white hover:border-blue-400 dark:border-gray-700 dark:bg-gray-800'}"
				aria-pressed={isChosen}
				onclick={() => change({ isLeastFirst: !!i })}
			>
				{name}
			</button>
		{/each}
	</div>
	{#if unknown.length}
		<button
			class="-mr-1 px-1 py-2 underline"
			onclick={() => change({ hidesUnknown: !view.hidesUnknown })}
		>
			{view.hidesUnknown ? 'Show' : 'Hide'} unknown
		</button>
	{/if}
</div>
{#if !found.length && !hasFog}
	<p class="mt-6 text-gray-600 dark:text-gray-400">You have not found any of these yet.</p>
{/if}
<div class="mt-4">
	<Fog isGone={!hasFog}>
		<ul class="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Collection">
			{#each hasFog ? [...found, ...unknown] : found as sign (sign)}
				{@const times = collection[sign]}
				<li class="grid h-16 text-left" animate:flip={{ duration: moveTime(350) }}>
					{#if times !== undefined && (isOpen || !news.includes(sign))}
						<div
							class="flex min-w-0 items-center gap-2 rounded-lg border border-gray-300 bg-white px-2 [--sign-size:2.25rem] min-[360px]:gap-3 min-[360px]:px-3 dark:border-gray-700 dark:bg-gray-800"
							in:fade={{ duration: fadeTime(900), delay: moveTime(300 + 120 * news.indexOf(sign)) }}
						>
							<span class="flex-none"><Sign number={1} symbols={sign} /></span>
							<div class="min-w-0 grow text-sm">
								<p class="truncate">
									{isLetters
										? [`(${readingOf(sign, 1)})`, meaningOf(sign, 1)].join(' ')
										: nameOf(sign, 1)}
								</p>
								<div class="flex items-center gap-2">
									<div class="h-1.5 grow overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
										<div
											class="h-full rounded-full {times >= LEARNED
												? 'bg-green-500'
												: 'bg-blue-500'}"
											style:width="{Math.min(100, (100 * times) / LEARNED)}%"
										></div>
									</div>
									<b class="min-w-9 text-right tabular-nums">{times}×</b>
								</div>
							</div>
						</div>
					{:else}
						<span class="place-self-center text-xl font-bold text-gray-500 dark:text-gray-400">
							<span aria-hidden="true">?</span><span class="sr-only">Not found yet</span>
						</span>
					{/if}
				</li>
			{/each}
		</ul>
	</Fog>
</div>
