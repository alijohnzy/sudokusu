<script lang="ts">
import { FEELS, motion, type Feel } from "./motion.svelte"
import { SCENES, type Proto } from "./proto.svelte"
let { p, scene, onpick }: { p: Proto; scene: string; onpick: (feel: Feel, scene: string) => void } = $props()
let tools = $state(false)
const keys = Object.keys(FEELS) as Feel[]
const step = (d: number) => onpick(keys[(keys.indexOf(motion.feel) + d + keys.length) % keys.length], scene)
const q = $derived(p.current)
</script>

<div class="fixed inset-x-0 bottom-0 z-50 h-13 bg-black text-sm text-white" style:view-transition-name="bar" data-prototype-bar>
	{#if tools}
		<div class="absolute right-2 bottom-14 w-72 rounded-xl bg-black p-4 shadow-lg">
			<p class="mb-2 text-gray-400">Prototype controls</p>
			<label class="flex items-center gap-2 py-1.5"><input type="checkbox" checked={p.signedIn} onchange={() => (p.signedIn ? p.signOut() : p.fromGoogle())} /> Signed in</label>
			<label class="flex items-center gap-2 py-1.5"><input type="checkbox" bind:checked={p.online} /> Online</label>
			<label class="flex items-center gap-2 py-1.5"><input type="checkbox" bind:checked={p.extraMode} /> Add an example game mode</label>
			<button class="mt-2 w-full rounded bg-white py-2 text-black disabled:opacity-40" disabled={q.state !== "running"} onclick={() => { tools = false; p.almost() }}>Fill in all but one number</button>
			<button class="mt-2 w-full rounded bg-white py-2 text-black disabled:opacity-40" disabled={q.state !== "running"} onclick={() => { tools = false; p.finish() }}>Solve the board for me</button>
			<p class="mt-3 text-xs leading-5 text-gray-400">Level {q.id}, {q.state}{q.replay ? ", replay" : ""}, {q.mistakes} mistakes<br />{p.signedIn ? (p.nickname ?? "hidden") : "signed out"}, {p.unfinished.length} half-finished{#if motion.used !== motion.feel}<br />This device asks for less motion, so nothing moves.{/if}</p>
		</div>
	{/if}
	<div class="mx-auto flex h-full max-w-3xl items-center gap-1 px-2">
		<button class="px-2 py-2 text-lg sm:px-3" aria-label="Previous motion" onclick={() => step(-1)}>←</button>
		<b class="w-16 shrink-0 text-center text-xs leading-tight sm:w-36 sm:text-sm">{FEELS[motion.feel]}</b>
		<button class="px-2 py-2 text-lg sm:px-3" aria-label="Next motion" onclick={() => step(1)}>→</button>
		<select aria-label="Moment" class="min-w-0 flex-1 rounded border-gray-600 bg-gray-900 py-1.5 text-sm" value={scene} onchange={(e) => onpick(motion.feel, e.currentTarget.value)}>
			{#each SCENES as [id, label] (id)}<option value={id}>{label}</option>{/each}
		</select>
		<button class="px-3 py-2" aria-expanded={tools} onclick={() => (tools = !tools)}>{tools ? "Close" : "More"}</button>
	</div>
</div>
