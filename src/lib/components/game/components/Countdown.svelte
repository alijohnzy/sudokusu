<!--
@component
3, 2, 1 before the first Turn of a quick Match, over the hidden board. Nothing at 0.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		number,
		children
	}: {
		number: number;
		/** Who has the first Turn */
		children: Snippet;
	} = $props();
</script>

{#if number > 0}
	<div class="absolute inset-0 z-20 grid place-content-center gap-4 text-center" role="timer">
		{#key number}
			<p class="number text-9xl font-extrabold tabular-nums">{number}</p>
		{/key}
		<p class="rounded-lg bg-yellow-50 px-4 py-2 text-xl font-bold dark:bg-gray-900">
			{@render children()}
		</p>
	</div>
{/if}

<style>
	@media (prefers-reduced-motion: no-preference) {
		.number {
			animation: land 400ms var(--pop);
		}
	}
	@keyframes land {
		from {
			opacity: 0;
			transform: scale(1.8);
		}
	}
</style>
