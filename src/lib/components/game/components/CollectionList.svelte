<!--
@component
The letters or pictures of one set, in the order of how often the player has placed them. Those that are new
since they last looked come out of the fog one after the other.
-->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { flip } from 'svelte/animate';
	import { fade } from 'svelte/transition';
	import { LEARNED, nameOf, readingOf, signsOf, type SymbolSet } from '#lib/rules/symbols.ts';
	import { fadeTime, moveTime } from '../utils/motion';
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
<ul class="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3" class:fog={hasFog} aria-label="Collection">
	{#each hasFog ? [...found, ...unknown] : found as sign (sign)}
		{@const times = collection[sign]}
		<li class="grid h-16 text-left" animate:flip={{ duration: moveTime(350) }}>
			{#if times !== undefined && (isOpen || !news.includes(sign))}
				<div
					class="flex items-center gap-3 rounded-lg border border-gray-300 bg-white px-3 [--sign-size:2.25rem] dark:border-gray-700 dark:bg-gray-800"
					in:fade={{ duration: fadeTime(900), delay: moveTime(300 + 120 * news.indexOf(sign)) }}
				>
					<span class="flex-none"><Sign number={1} symbols={sign} /></span>
					<div class="min-w-0 grow">
						<div class="flex items-baseline justify-between gap-1 text-sm">
							<span class="truncate">
								{isLetters ? `(${readingOf(sign, 1)})` : nameOf(sign, 1)}
							</span>
							<b class="tabular-nums">{times}×</b>
						</div>
						<div class="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
							<div
								class="h-full rounded-full {times >= LEARNED ? 'bg-green-500' : 'bg-blue-500'}"
								style:width="{Math.min(100, (100 * times) / LEARNED)}%"
							></div>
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

<style>
	/* One bank of fog behind all of them, which gets thin at its edges */
	.fog {
		position: relative;
		isolation: isolate;
	}
	.fog::before {
		content: '';
		position: absolute;
		inset: -0.75rem;
		z-index: -1;
		/* So small a picture is enough, because fog has no details */
		background: url('../symbols/fog.webp') 0 0 / 22rem #c3c9d1;
		mask:
			linear-gradient(to right, transparent, #000 1.5rem calc(100% - 1.5rem), transparent),
			linear-gradient(transparent, #000 1.5rem calc(100% - 1.5rem), transparent);
		mask-composite: intersect;
	}
	:global(.dark) .fog::before {
		background:
			linear-gradient(rgb(29 39 53 / 0.78) 0 0),
			url('../symbols/fog.webp') 0 0 / 22rem #1d2735;
	}
</style>
