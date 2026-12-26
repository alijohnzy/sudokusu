<!--
@component
One bank of fog behind everything in it that the player does not know yet. It gets thin at its edges, and
does not move.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let { isGone = false, children }: { isGone?: boolean; children: Snippet } = $props();
</script>

<div class:fog={!isGone}>{@render children()}</div>

<style>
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
