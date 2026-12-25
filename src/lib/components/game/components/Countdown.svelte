<!--
@component
3, 2, 1 before the first Turn of a quick Match, for everyone at the same time. Nothing afterwards.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fade } from 'svelte/transition';
	import { COUNTDOWN } from '#lib/rules/matchSettings.ts';
	import { fadeTime } from '../utils/motion';
	import { serverTime } from '../utils/serverTime.svelte.ts';

	let {
		until,
		children
	}: {
		/** By the clock of the server */
		until: number;
		/** Who has the first Turn */
		children: Snippet;
	} = $props();

	const SECOND = 1000;
	let ticks = $state(0);
	/** 0 at the end, and while the time of the server is not known, which takes a moment */
	const number = $derived.by(() => {
		void ticks;
		const now = serverTime() ?? until;
		return Math.min(Math.ceil(Math.max(0, until - now) / SECOND), COUNTDOWN);
	});

	$effect(() => {
		if (!number) return;
		const timer = setInterval(() => ticks++, 50);
		return () => clearInterval(timer);
	});
</script>

{#if number > 0}
	<div
		class="fixed inset-0 z-50 grid place-content-center gap-4 bg-yellow-50 dark:bg-gray-900"
		role="timer"
		out:fade={{ duration: fadeTime(200) }}
	>
		{#key number}
			<p class="number text-9xl font-extrabold tabular-nums">{number}</p>
		{/key}
		<p class="text-xl font-bold">{@render children()}</p>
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
