<script lang="ts">
// One table for every list. Which columns it has comes from the game mode.
import Stars from "./Stars.svelte"
import type { Column, Row } from "./proto.svelte"
let { columns, rows, top = 10 }: { columns: Column[]; rows: Row[]; top?: number } = $props()
const mine = $derived(rows.findIndex((r) => r.me))
const shown = $derived.by(() => {
	const list: (Row | null)[] = rows.slice(0, top)
	if (mine >= top) {
		if (mine - 1 > top) list.push(null)
		list.push(...rows.slice(Math.max(top, mine - 1), mine + 2))
	}
	return list
})
</script>

<table class="w-full text-left text-sm tabular-nums">
	<thead class="text-xs text-(--p-mute)">
		<tr>
			<th class="py-1 pr-3 pl-2 font-normal">#</th>
			<th class="py-1 font-normal">Player</th>
			{#each columns as c (c.label)}<th class="py-1 pr-2 text-right font-normal {c.wide ? 'hidden sm:table-cell' : ''}">{c.label}</th>{/each}
		</tr>
	</thead>
	<tbody>
		{#each shown as r, i (i)}
			{#if r}
				<tr class="border-t border-(--p-line) {r.me ? (r.ghost ? 'outline-1 -outline-offset-1 outline-blue-400 outline-dashed' : 'bg-blue-100 font-bold dark:bg-blue-900/60') : ''}">
					<td class="py-2 pr-3 pl-2 whitespace-nowrap">{r.place}</td>
					<td class="max-w-0 w-full truncate py-2 pr-2">{r.name}{r.ghost ? ", only visible to you" : ""}</td>
					{#each columns as c (c.label)}<td class="py-2 pr-2 text-right whitespace-nowrap {c.wide ? 'hidden sm:table-cell' : ''}">{#if c.stars}<Stars n={Number(c.show(r))} />{:else}{c.show(r)}{/if}</td>{/each}
				</tr>
			{:else}
				<tr class="border-t border-(--p-line) text-(--p-mute)"><td class="py-1 pl-2">⋯</td><td colspan={columns.length + 1}></td></tr>
			{/if}
		{/each}
	</tbody>
</table>
