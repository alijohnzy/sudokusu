<script lang="ts">
// Behaves like SudokuGrid. When the clock is stopped no number is rendered at all.
import type { Snippet } from "svelte"
import { fade } from "svelte/transition"
import { BOX } from "./generator.js"
import { motion } from "./motion.svelte"
import { apart, boxOf, type Proto } from "./proto.svelte"

let { p, cover }: { p: Proto; cover?: Snippet } = $props()
const q = $derived(p.current)
const box = $derived((BOX as Record<number, number[]>)[q.size])
const shown = $derived(q.state === "running" || q.state === "done")
const middle = $derived((q.size ** 2 - 1) / 2)
const selBox = $derived(p.sel >= 0 && shown ? boxOf(p.sel, q.size) : -1)
</script>

<div class="relative mx-auto w-full max-w-[500px]">
	<div role="group" aria-label="Board" class="relative grid rounded-md border transition-colors duration-300 {p.noteMode ? 'border-green-500 dark:border-green-600' : 'border-gray-500 dark:border-gray-600'}" style:grid-template-columns="repeat({q.size}, minmax(0, 1fr))">
		{#each q.vals as v, i (i)}
			{@const x = (i % q.size) + 1}
			{@const y = Math.floor(i / q.size) + 1}
			{@const wrong = v !== 0 && v !== q.solution[i]}
			<button
				data-cell={i}
				tabindex="-1"
				disabled={!shown}
				aria-label="Row {y}, column {x}{shown && v ? `: ${v}` : ''}"
				onclick={() => p.pick(i)}
				ondblclick={() => (p.noteMode = !p.noteMode)}
				class="cell relative aspect-square border border-gray-300 text-lg font-bold dark:border-gray-600
				{x % box[0] === 0 && x < q.size ? 'border-r-2 border-r-black dark:border-r-yellow-800' : ''}
				{y % box[1] === 0 && y < q.size ? 'border-b-2 border-b-black dark:border-b-yellow-800' : ''}
				{wrong ? 'text-red-500' : 'dark:text-white'}"
				class:solid={shown && v !== 0 && !wrong}
				class:near={boxOf(i, q.size) === selBox}
				class:same={shown && v !== 0 && v === p.mark}
			>
				{#if shown && p.glow.cells.has(i)}
					{#key p.glow.id}<span class="glow" style:--d={p.glow.cells.get(i)}></span>{/key}
				{/if}
				{#if shown && v}
					{#key v}<span class="num" class:wrong style:--d={p.reveal ? apart(i, middle, q.size) : 0} out:fade={{ duration: motion.fade(110) }}>{v}</span>{/key}
				{/if}
				{#if shown && !v && q.notes[i].length}
					<span class="absolute inset-0 grid grid-cols-3 grid-rows-3 p-0.5 text-[10px] leading-none text-green-600 dark:text-green-400" out:fade={{ duration: motion.fade(110) }}>
						{#each { length: 9 }, n}<span class="grid place-items-center">{#if q.notes[i].includes(n + 1)}<span class="note" out:fade={{ duration: motion.fade(180) }}>{n + 1}</span>{/if}</span>{/each}
					</span>
				{/if}
			</button>
		{/each}
		{#if p.sel >= 0 && shown}
			<div class="ring" class:notes={p.noteMode} style:width="{100 / q.size}%" style:transform="translate({(p.sel % q.size) * 100}%, {Math.floor(p.sel / q.size) * 100}%)" transition:fade={{ duration: motion.fade(120) }}></div>
		{/if}
	</div>
	{#if cover}
		<div transition:fade={{ duration: motion.fade(180) }} class="absolute inset-0 z-20 grid place-items-center overflow-y-auto rounded-md border border-gray-500 bg-(--p-card) p-4 text-center dark:border-gray-600">
			{@render cover?.()}
		</div>
	{/if}
</div>

<style>
.cell { background-color: var(--p-cell); transition: background-color calc(var(--t) * 160ms) ease-out, color 160ms; }
.cell.near { background-color: var(--p-cell-near); }
.cell.solid { background-color: var(--p-cell-solid); }
.cell.solid.near { background-color: var(--p-cell-solid-near); }
.cell.same { background-color: var(--p-cell-same); }
.num, .glow { position: absolute; inset: 0; display: grid; place-items: center; }
.num { animation: land calc(var(--t) * 240ms) var(--pop) calc(var(--d) * var(--t) * 45ms) both; }
.num.wrong { animation: shake calc(var(--t) * 320ms) ease-in-out; }
.note { animation: land calc(var(--t) * 180ms) var(--pop) both; }
.glow { background: var(--p-glow); opacity: 0; animation: glow calc(var(--t) * 520ms) ease-out calc(var(--d) * var(--t) * 50ms); }
.ring { position: absolute; top: 0; left: 0; z-index: 10; aspect-ratio: 1; pointer-events: none; border-radius: 3px; box-shadow: 0 0 0 2px var(--color-blue-500); transition: transform calc(var(--t) * 130ms) var(--pop), box-shadow 200ms; }
.ring.notes { box-shadow: 0 0 0 2px var(--color-green-500); }
@keyframes land { from { opacity: 0; transform: scale(0.55); } }
@keyframes shake { 0%, 100% { transform: none; } 20% { transform: translateX(-14%); } 45% { transform: translateX(11%); } 70% { transform: translateX(-6%); } 88% { transform: translateX(3%); } }
@keyframes glow { 35% { opacity: 1; } }
:global(html[data-feel="off"]) :is(.num, .num.wrong, .note, .glow) { animation: none; }
:global(html[data-feel="off"]) .ring { transition: none; }
</style>
