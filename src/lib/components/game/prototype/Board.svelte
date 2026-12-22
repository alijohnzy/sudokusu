<script lang="ts">
// Copies the look of SudokuGrid. When the clock is stopped no number is rendered at all.
import type { Snippet } from "svelte"
import { BOX } from "./generator.js"
import type { Proto } from "./proto.svelte"

let { p, cover }: { p: Proto; cover?: Snippet } = $props()
const q = $derived(p.current)
const box = $derived((BOX as Record<number, number[]>)[q.size])
const shown = $derived(q.state === "running" || q.state === "done")
const picked = $derived(p.sel >= 0 && shown ? q.vals[p.sel] : 0)

function key(e: KeyboardEvent) {
	const n = Number(e.key)
	if (e.key === "Backspace" || e.key === "Delete") p.enter(0)
	else if (n >= 1 && n <= q.size) p.enter(n)
	else if (e.key.toLowerCase() === "c") p.noteMode = !p.noteMode
	else if (e.key.startsWith("Arrow") && p.sel >= 0) {
		const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -q.size, ArrowDown: q.size }[e.key] ?? 0
		if (p.sel + step >= 0 && p.sel + step < q.size ** 2) p.sel += step
		e.preventDefault()
	}
}
</script>

<div class="relative mx-auto w-full max-w-[500px]">
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
	<div data-board role="group" aria-label="Board" tabindex="0" onkeydown={key} class="grid rounded-md border border-gray-500 outline-none focus-visible:ring-2 focus-visible:ring-blue-400 dark:border-gray-600" style:grid-template-columns="repeat({q.size}, minmax(0, 1fr))">
		{#each q.vals as v, i (i)}
			{@const x = (i % q.size) + 1}
			{@const y = Math.floor(i / q.size) + 1}
			{@const wrong = v !== 0 && v !== q.solution[i]}
			<button
				tabindex="-1"
				disabled={!shown}
				aria-label="Row {y}, column {x}"
				onclick={() => (p.sel = i)}
				class="relative aspect-square border border-gray-300 text-lg font-bold dark:border-gray-600
				{x % box[0] === 0 && x < q.size ? 'border-r-2 border-r-black dark:border-r-yellow-800' : ''}
				{y % box[1] === 0 && y < q.size ? 'border-b-2 border-b-black dark:border-b-yellow-800' : ''}
				{shown && v && v === picked ? 'bg-yellow-100 dark:bg-yellow-900' : shown && v && !wrong ? 'bg-gray-200 dark:bg-gray-700' : 'bg-white dark:bg-gray-800'}
				{p.sel === i && shown ? (p.noteMode ? 'z-10 ring-2 ring-green-500' : 'z-10 ring-2 ring-blue-500') : ''}
				{wrong ? 'text-red-500' : 'dark:text-white'}"
			>
				{#if shown}
					{v || ""}
					{#if !v && q.notes[i].length}
						<span class="absolute inset-0 grid grid-cols-3 p-0.5 text-[10px] leading-none text-green-600 dark:text-green-400">
							{#each { length: 9 }, n}<span class="grid place-items-center">{q.notes[i].includes(n + 1) ? n + 1 : ""}</span>{/each}
						</span>
					{/if}
				{/if}
			</button>
		{/each}
	</div>
	{#if cover}
		<div class="absolute inset-0 z-20 grid place-items-center overflow-y-auto rounded-md border border-gray-500 bg-(--p-card) p-4 text-center dark:border-gray-600">
			{@render cover()}
		</div>
	{/if}
</div>
