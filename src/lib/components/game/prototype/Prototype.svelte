<script lang="ts">
// PROTOTYPE, throwaway. Round two: layout A with the real game's board and with motion. See README.md.
import { goto } from "$app/navigation"
import { page } from "$app/state"
import { onMount, untrack } from "svelte"
import { FEELS, motion, type Feel } from "./motion.svelte"
import { Proto, SCENES } from "./proto.svelte"
import PrototypeBar from "./PrototypeBar.svelte"
import VariantA from "./VariantA.svelte"

const p = new Proto()
const askedFeel = $derived(page.url.searchParams.get("feel") ?? "")
const asked = $derived(page.url.searchParams.get("scene"))
const scene = $derived(SCENES.some(([id]) => id === asked) ? asked! : "regular")
let app: HTMLElement

$effect.pre(() => {
	motion.feel = askedFeel in FEELS ? (askedFeel as Feel) : "smooth"
})
$effect.pre(() => {
	document.documentElement.dataset.feel = motion.used
	return () => delete document.documentElement.dataset.feel
})
$effect.pre(() => {
	const s = scene
	untrack(() => p.load(s))
})
$effect(() => {
	void [scene, p.view, p.currentId]
	app.scrollTop = 0
})
onMount(() => {
	let last = performance.now()
	const id = setInterval(() => {
		const now = performance.now()
		p.tick(now - last)
		p.now = Date.now()
		last = now
	}, 100)
	return () => clearInterval(id)
})
function pick(feel: Feel, s: string) {
	if (s === scene && feel === motion.feel) p.load(s)
	goto(`?variant=A&feel=${feel}&scene=${s}`, { replace: true, reset: false })
}
</script>

<div bind:this={app} class="proto overflow-x-hidden overflow-y-auto text-gray-900 dark:text-white" class:notes={p.noteMode && p.view === "play"}>
	<VariantA {p} />
</div>
<PrototypeBar {p} {scene} onpick={pick} />

<style>
/* --- colours, on the root because view transitions are drawn there */
:global(:root) {
	--p-app: calc(100dvh - 3.25rem);
	--p-page: var(--color-yellow-50);
	--p-card: #fff;
	--p-line: var(--color-gray-300);
	--p-mute: var(--color-gray-600);
	--p-cell: #fff;
	--p-cell-near: #edf5ff;
	--p-cell-solid: var(--color-gray-200);
	--p-cell-solid-near: #d9e2ee;
	--p-cell-same: var(--color-yellow-200);
	--p-glow: var(--color-green-300);
}
.proto.notes { --p-page: var(--color-green-50); }
@media (prefers-color-scheme: dark) {
	:global(:root) {
		--p-page: var(--color-gray-900);
		--p-card: var(--color-gray-800);
		--p-line: var(--color-gray-700);
		--p-mute: var(--color-gray-400);
		--p-cell: var(--color-gray-800);
		--p-cell-near: #223150;
		--p-cell-solid: var(--color-gray-700);
		--p-cell-solid-near: #3a4a68;
		--p-cell-same: var(--color-yellow-900);
		--p-glow: var(--color-green-700);
	}
	.proto.notes { --p-page: #08130b; }
}
.proto { height: var(--p-app); background-color: var(--p-page); transition: background-color 400ms; }
.proto :global(.page) { min-height: var(--p-app); background-color: var(--p-page); transition: background-color 400ms; }
.proto :global(.card) { background: var(--p-card); border: 1px solid var(--p-line); border-radius: 0.75rem; }
.proto :global(.btn-main) { background: var(--color-blue-600); color: #fff; border-radius: 0.5rem; padding: 0.6rem 1rem; font-weight: 700; }
.proto :global(.btn-main:disabled) { opacity: 0.4; }
.proto :global(.btn-line) { border: 1px solid var(--p-line); background: var(--p-card); border-radius: 0.5rem; padding: 0.6rem 1rem; }
.proto :global(.btn-text) { color: var(--color-blue-600); text-decoration: underline; text-underline-offset: 3px; }
.proto :global(.btn-icon) { display: grid; place-items: center; width: 2.75rem; height: 2.75rem; border-radius: 0.5rem; border: 1px solid var(--p-line); background: var(--p-card); }
.proto :global(button:focus-visible) { outline: 3px solid var(--color-blue-400); outline-offset: 2px; }
@media (prefers-color-scheme: dark) {
	.proto :global(.btn-text) { color: var(--color-blue-400); }
}

/* --- motion */
:global(html) { --t: 1; --pop: cubic-bezier(0.2, 0.8, 0.2, 1); --glide: cubic-bezier(0.2, 0.75, 0.15, 1); }
:global(html[data-feel="playful"]) { --t: 1.3; --pop: cubic-bezier(0.3, 1.9, 0.5, 1); --glide: cubic-bezier(0.3, 1.2, 0.35, 1); }
.proto :global(button:not(.cell)) { transition: transform calc(var(--t) * 130ms) var(--pop), background-color 160ms, border-color 160ms, opacity 160ms, box-shadow 160ms; }
.proto :global(button:not(.cell):active) { transform: scale(0.95); }
@media (hover: hover) {
	.proto :global(.btn-main:hover) { background: var(--color-blue-700); }
	.proto :global(button.card:hover) { transform: translateY(-2px); box-shadow: 0 6px 16px rgb(0 0 0 / 0.1); }
	.proto :global(button.card:active) { transform: scale(0.97); }
}
.proto :global(.build > *) { animation: p-rise calc(var(--t) * 380ms) var(--glide) both; }
.proto :global(.build > :nth-child(2)) { animation-delay: calc(var(--t) * 50ms); }
.proto :global(.build > :nth-child(3)) { animation-delay: calc(var(--t) * 100ms); }
.proto :global(.build > :nth-child(4)) { animation-delay: calc(var(--t) * 150ms); }
.proto :global(.build > :nth-child(5)) { animation-delay: calc(var(--t) * 200ms); }
.proto :global(.late) { animation: p-rise calc(var(--t) * 320ms) var(--glide) calc(var(--t) * 780ms) both; }
.proto :global(.turn) { animation: p-turn calc(var(--t) * 260ms) var(--glide); }
:global(html[data-feel="off"]) .proto :global(:is(.build > *, .late, .turn)) { animation: none; }
:global(html[data-feel="off"]) .proto :global(button) { transition: background-color 100ms; transform: none; }
@keyframes -global-p-rise { from { opacity: 0; transform: translateY(14px); } }
@keyframes -global-p-turn { from { opacity: 0; transform: translateX(var(--from, 24px)); } }

/* --- moving between pages. A tap skips the rest, see motion.svelte.ts */
:global(::view-transition) { pointer-events: none; }
:global(::view-transition-group(*)) { animation-duration: calc(var(--t) * 340ms); animation-timing-function: var(--glide); }
:global(::view-transition-old(root)), :global(::view-transition-old(bar)) { display: none; }
:global(::view-transition-new(root)), :global(::view-transition-new(bar)) { animation: none; mix-blend-mode: normal; }
:global(::view-transition-group(bar)) { z-index: 10; }

:global(html) { --shift: 0px; }
:global(html[data-way="in"]) { --shift: 36px; }
:global(html[data-way="back"]) { --shift: -36px; }
:global(::view-transition-old(page)) { animation: p-out calc(var(--t) * 170ms) ease-in both; }
:global(::view-transition-new(page)) { animation: p-in calc(var(--t) * 340ms) var(--glide) both; }
@keyframes -global-p-out { to { opacity: 0; transform: translateX(calc(var(--shift) * -1)); } }
@keyframes -global-p-in { from { opacity: 0; transform: translateX(var(--shift)); } }

:global(::view-transition-group(level)) { z-index: 2; overflow: clip; border-radius: 0.75rem; background: var(--p-page); }
:global(::view-transition-old(level)), :global(::view-transition-new(level)) { width: 100%; height: 100%; object-fit: cover; object-position: top; mix-blend-mode: normal; }
/* the card keeps its size while the box around it grows or shrinks */
:global(html[data-way="grow"]::view-transition-old(level)), :global(html[data-way="shrink"]::view-transition-new(level)) { object-fit: none; object-position: top left; }
:global(::view-transition-old(level)) { animation: p-out calc(var(--t) * 140ms) ease-out both; }
:global(::view-transition-new(level)) { animation: p-in calc(var(--t) * 260ms) ease-out calc(var(--t) * 40ms) both; }

:global(::view-transition-group(clock)) { z-index: 3; animation-duration: calc(var(--t) * 480ms); }
:global(::view-transition-old(clock)), :global(::view-transition-new(clock)) { height: 100%; width: 100%; object-fit: contain; }

:global(html[data-feel="off"]) { --shift: 0px !important; --t: 0.4; }
:global(html[data-feel="off"]::view-transition-group(*)) { animation: none; }
</style>
