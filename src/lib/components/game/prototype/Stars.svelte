<script lang="ts">
import { untrack } from "svelte"
// land: the stars drop in one by one. A star lost while playing shrinks away.
let { n, land = false, class: cls = "" }: { n: number; land?: boolean; class?: string } = $props()
const first = untrack(() => n)
</script>

<span class="whitespace-nowrap {cls}" role="img" aria-label="{n} of 4 Stars"
	>{#each { length: 4 }, i (i)}<span class="star" class:won={i < n} class:lost={i >= n && i < first}>★{#if land && i < n}<span class="fall" style:--i={i}>★</span>{/if}</span>{/each}</span
>

<style>
.star { position: relative; display: inline-block; color: var(--color-gray-300); transition: color calc(var(--t) * 350ms); }
.star.won:not(:has(.fall)) { color: var(--color-yellow-500); }
.star.lost { animation: lose calc(var(--t) * 450ms) var(--pop); }
.fall { position: absolute; inset: 0; color: var(--color-yellow-500); animation: fall calc(var(--t) * 420ms) var(--pop) calc((var(--i) * 130ms + 260ms) * var(--t)) both; }
@media (prefers-color-scheme: dark) {
	.star { color: var(--color-gray-600); }
	.star.won:not(:has(.fall)), .fall { color: var(--color-yellow-400); }
}
@keyframes lose { 30% { transform: scale(1.5) rotate(-12deg); } }
@keyframes fall { from { opacity: 0; transform: scale(2.6) rotate(-35deg); } }
:global(html[data-feel="off"]) :is(.star.lost, .fall) { animation: none; }
</style>
