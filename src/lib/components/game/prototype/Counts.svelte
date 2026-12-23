<script lang="ts">
// Same as RemainingNumbers in the real game: how many of each number are left.
import type { Proto } from "./proto.svelte"
let { p }: { p: Proto } = $props()
</script>

<div class="mb-3 flex justify-center gap-4" aria-label="Numbers left">
	{#each { length: p.current.size }, i (i)}
		{@const left = p.remaining(i + 1)}
		<div class="count flex flex-col items-center leading-tight" class:gone={left === 0}>
			<span class="rounded px-1 text-lg font-bold" class:on={p.mark === i + 1}>{i + 1}</span>
			{#key left}<span class="tick text-sm">{left}</span>{/key}
		</div>
	{/each}
</div>

<style>
.count { transition: color 250ms, opacity 250ms; }
.count.gone { color: var(--color-green-600); opacity: 0.75; }
.count span { transition: background-color calc(var(--t) * 160ms); }
.on { background-color: var(--p-cell-same); }
.tick { animation: tick calc(var(--t) * 220ms) var(--pop) both; }
@keyframes tick { from { opacity: 0; transform: translateY(-40%); } }
:global(html[data-feel="off"]) .tick { animation: none; }
</style>
