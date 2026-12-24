<!--
@component
Up to four Stars, close together when `tight`. With `land` they drop in one by one. A Star lost while playing bursts.
-->
<script lang="ts">
	import { burst } from '../utils/motion';

	let {
		stars,
		land = false,
		tight = false
	}: { stars: number; land?: boolean; tight?: boolean } = $props();
</script>

<span class={['inline-flex', !tight && 'gap-1']} role="img" aria-label="{stars} of 4 Stars">
	{#each { length: 4 }, i (i)}
		<span class="relative text-gray-300 dark:text-gray-600">
			★{#if i < stars}
				<span
					class="absolute inset-0 text-yellow-400 dark:text-yellow-500"
					class:land
					style:--i={i}
					out:burst
				>
					★
				</span>
			{/if}
		</span>
	{/each}
</span>

<style>
	@media (prefers-reduced-motion: no-preference) {
		.land {
			animation: land 420ms var(--pop) calc(var(--i) * 130ms + 260ms) backwards;
		}
	}
	@keyframes land {
		from {
			opacity: 0;
			transform: scale(2.6) rotate(-35deg);
		}
	}
</style>
