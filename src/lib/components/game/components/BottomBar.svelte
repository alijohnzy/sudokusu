<!--
@component
Buttons that stay at the bottom of the screen while the rest scrolls behind them. Goes last into a
Dialog, or into the element with the background of a page, which needs `flex flex-col` and `p-4`.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fallen } from '../utils/fallen.svelte.ts';
	import { weatherFor } from '../utils/weather';
	import Heap from './Heap.svelte';

	let {
		isInWindow = false,
		endsWithText = false,
		children
	}: {
		isInWindow?: boolean;
		/** Then the snow stays below it, because small letters are hard to read on snow */
		endsWithText?: boolean;
		children: Snippet;
	} = $props();

	const isSnowing = $derived(!!weatherFor(null));
</script>

<div
	class="sticky bottom-0 z-20 mt-auto bg-linear-to-t pt-8 {isInWindow
		? '-mx-6 -mb-6 from-yellow-50 from-70% px-6 pb-6 dark:from-gray-800'
		: `-mx-4 -mb-4 from-yellow-50 from-80% px-4 dark:from-gray-900 ${endsWithText && isSnowing ? 'pb-9' : 'pb-4'}`}"
>
	{#if !isInWindow}
		<!-- The same snow as behind the page, which this would hide -->
		{#key fallen.round}<Heap symbols={null} />{/key}
	{/if}
	<div class="relative mx-auto max-w-xl text-center">{@render children()}</div>
</div>
