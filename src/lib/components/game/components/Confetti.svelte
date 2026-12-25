<!--
@component
Falls over the page once, in these colours. Devices set to reduce motion show nothing.
-->
<script lang="ts">
	import { untrack } from 'svelte';

	let { colours, isBig = false }: { colours: string[]; isBig?: boolean } = $props();

	const between = (from: number, to: number) => from + Math.random() * (to - from);
	const pieces = untrack(() =>
		Array.from({ length: isBig ? 90 : 35 }, (_, i) => ({
			colour: colours[i % colours.length],
			left: between(0, 100),
			wait: between(0, 700),
			time: between(1600, 2800),
			aside: between(-90, 90),
			turn: between(-900, 900)
		}))
	);
</script>

<div class="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden="true">
	{#each pieces as { colour, left, wait, time, aside, turn }, i (i)}
		<span
			style="left: {left}%; background: {colour}; animation-delay: {wait}ms; animation-duration: {time}ms; --aside: {aside}px; --turn: {turn}deg"
		></span>
	{/each}
</div>

<style>
	span {
		position: absolute;
		top: -1rem;
		display: none;
		width: 0.5rem;
		height: 0.8rem;
		border-radius: 1px;
	}
	@media (prefers-reduced-motion: no-preference) {
		span {
			display: block;
			animation: fall ease-in both;
		}
	}
	@keyframes fall {
		80% {
			opacity: 1;
		}
		to {
			opacity: 0;
			transform: translate(var(--aside), 105vh) rotate(var(--turn));
		}
	}
</style>
