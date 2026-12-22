<script lang="ts">
import { SCENES, type Proto } from "./proto.svelte"
let { p, variants, current, scene, onpick }: { p: Proto; variants: Record<string, string>; current: string; scene: string; onpick: (variant: string, scene: string) => void } = $props()
let tools = $state(false)
const keys = $derived(Object.keys(variants))
const step = (d: number) => onpick(keys[(keys.indexOf(current) + d + keys.length) % keys.length], scene)
function key(e: KeyboardEvent) {
	const el = e.target as HTMLElement
	if (el.closest?.("input, textarea, select, [contenteditable], [data-board]")) return
	if (e.key === "ArrowLeft") step(-1)
	if (e.key === "ArrowRight") step(1)
}
const q = $derived(p.current)
</script>

<svelte:window onkeydown={key} />

<div class="fixed inset-x-0 bottom-0 z-50 h-13 bg-black text-sm text-white" data-prototype-bar>
	{#if tools}
		<div class="absolute right-2 bottom-14 w-72 rounded-xl bg-black p-4 shadow-lg">
			<p class="mb-2 text-gray-400">Prototype controls</p>
			<label class="flex items-center gap-2 py-1.5"><input type="checkbox" checked={p.signedIn} onchange={() => (p.signedIn ? p.signOut() : p.fromGoogle())} /> Signed in</label>
			<label class="flex items-center gap-2 py-1.5"><input type="checkbox" bind:checked={p.online} /> Online</label>
			<label class="flex items-center gap-2 py-1.5"><input type="checkbox" bind:checked={p.extraMode} /> Add an example game mode</label>
			<button class="mt-2 w-full rounded bg-white py-2 text-black disabled:opacity-40" disabled={q.state !== "running"} onclick={() => { p.finish(); tools = false }}>Solve the board for me</button>
			<p class="mt-3 text-xs leading-5 text-gray-400">Level {q.id}, {q.state}{q.replay ? ", replay" : ""}, {q.mistakes} mistakes<br />{p.signedIn ? (p.nickname ?? "hidden") : "signed out"}, {p.unfinished.length} half-finished</p>
		</div>
	{/if}
	<div class="mx-auto flex h-full max-w-3xl items-center gap-1 px-2">
		<button class="px-2 py-2 text-lg sm:px-3" aria-label="Previous layout" onclick={() => step(-1)}>←</button>
		<b class="w-16 shrink-0 text-center text-xs leading-tight sm:w-36 sm:text-sm">{current}: {variants[current]}</b>
		<button class="px-2 py-2 text-lg sm:px-3" aria-label="Next layout" onclick={() => step(1)}>→</button>
		<select aria-label="Moment" class="min-w-0 flex-1 rounded border-gray-600 bg-gray-900 py-1.5 text-sm" value={scene} onchange={(e) => onpick(current, e.currentTarget.value)}>
			{#each SCENES as [id, label] (id)}<option value={id}>{label}</option>{/each}
		</select>
		<button class="px-3 py-2" aria-expanded={tools} onclick={() => (tools = !tools)}>{tools ? "Close" : "More"}</button>
	</div>
</div>
