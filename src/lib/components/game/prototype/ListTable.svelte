<script lang="ts">
// One table for every list. Which columns it has comes from the game mode.
// before: the list without the player. When given, the player's row arrives a moment later and the others make room.
import { onMount, untrack } from "svelte"
import { flip } from "svelte/animate"
import { fade, fly } from "svelte/transition"
import { motion } from "./motion.svelte"
import Stars from "./Stars.svelte"
import type { Column, Row } from "./proto.svelte"
let { columns, rows, before, top = 10 }: { columns: Column[]; rows: Row[]; before?: Row[]; top?: number } = $props()
let arrived = $state(untrack(() => !before))
const list = $derived(arrived ? rows : (before ?? rows))
const mine = $derived(list.findIndex((r) => r.me))
const shown = $derived.by(() => {
	const out: (Row | null)[] = list.slice(0, top)
	if (mine >= top) {
		if (mine - 1 > top) out.push(null)
		out.push(...list.slice(Math.max(top, mine - 1), mine + 2))
	}
	return out
})
onMount(() => {
	const id = setTimeout(() => (arrived = true), motion.ms(1150))
	return () => clearTimeout(id)
})
</script>

<div role="table" class="grid text-left text-sm tabular-nums" style:grid-template-columns="auto minmax(0, 1fr) repeat({columns.length}, auto)">
	<div role="row" class="row text-xs text-(--p-mute)">
		<span role="columnheader" class="py-1 pr-3 pl-2">#</span>
		<span role="columnheader" class="py-1">Player</span>
		{#each columns as c (c.label)}<span role="columnheader" class="py-1 pr-2 pl-2 text-right {c.wide ? 'hidden sm:block' : ''}">{c.label}</span>{/each}
	</div>
	{#each shown as r (r ? (r.me ? "me" : r.name) : "gap")}
		<div
			role="row"
			class="row border-t border-(--p-line) {r?.me ? (r.ghost ? 'relative z-10 bg-(--p-card) outline-1 -outline-offset-1 outline-blue-400 outline-dashed' : 'relative z-10 bg-blue-100 font-bold dark:bg-blue-900') : 'bg-(--p-card)'}"
			animate:flip={{ duration: motion.ms(420), easing: motion.ease }}
			in:fly={{ y: motion.off ? 0 : r?.me ? 60 : 0, duration: motion.fade(motion.ms(420)), easing: motion.ease }}
			out:fade={{ duration: 0 }}
		>
			{#if r}
				<span role="cell" class="py-2 pr-3 pl-2 whitespace-nowrap">{r.place}</span>
				<span role="cell" class="truncate py-2 pr-1">{r.name}{r.ghost ? ", only visible to you" : ""}</span>
				{#each columns as c (c.label)}<span role="cell" class="py-2 pr-2 pl-2 text-right whitespace-nowrap {c.wide ? 'hidden sm:block' : ''}">{#if c.stars}<Stars n={Number(c.show(r))} />{:else}{c.show(r)}{/if}</span>{/each}
			{:else}
				<span role="cell" class="py-1 pl-2 text-(--p-mute)">⋯</span>
			{/if}
		</div>
	{/each}
</div>

<style>
.row { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; align-items: center; }
</style>
