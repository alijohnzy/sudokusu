<script lang="ts">
// PROTOTYPE, throwaway. Three variants of online play on the existing `/` route, switchable via `?variant=`. See README.md.
import { goto } from "$app/navigation"
import { page } from "$app/state"
import { onMount, untrack } from "svelte"
import { Proto, SCENES } from "./proto.svelte"
import PrototypeBar from "./PrototypeBar.svelte"
import VariantA from "./VariantA.svelte"
import VariantB from "./VariantB.svelte"
import VariantC from "./VariantC.svelte"

const variants = { A: "Home page", B: "Tabs", C: "Board first" }
const parts = { A: VariantA, B: VariantB, C: VariantC }
const p = new Proto()
const variant = $derived((page.url.searchParams.get("variant") ?? "A") in parts ? (page.url.searchParams.get("variant") as keyof typeof parts) : "A")
const asked = $derived(page.url.searchParams.get("scene"))
const scene = $derived(SCENES.some(([id]) => id === asked) ? asked! : "regular")
const Variant = $derived(parts[variant])
let app: HTMLElement

$effect.pre(() => {
	const s = scene
	untrack(() => p.load(s))
})
$effect(() => {
	void [variant, scene, p.view, p.currentId]
	app.scrollTop = 0
})
onMount(() => {
	let last = performance.now()
	const id = setInterval(() => {
		const now = performance.now()
		if (p.current.state === "running") p.current.ms += now - last
		p.now = Date.now()
		last = now
	}, 100)
	return () => clearInterval(id)
})
function pick(v: string, s: string) {
	if (s === scene && v === variant) p.load(s)
	goto(`?variant=${v}&scene=${s}`, { replace: true, reset: false })
}
</script>

<div bind:this={app} class="proto overflow-y-auto bg-(--p-page) text-gray-900 dark:text-white">
	<Variant {p} />
</div>
<PrototypeBar {p} {variants} current={variant} {scene} onpick={pick} />

<style>
.proto {
	--p-app: calc(100dvh - 3.25rem);
	--p-page: var(--color-yellow-50);
	--p-card: #fff;
	--p-line: var(--color-gray-300);
	--p-mute: var(--color-gray-600);
	height: var(--p-app);
}
@media (prefers-color-scheme: dark) {
	.proto {
		--p-page: var(--color-gray-900);
		--p-card: var(--color-gray-800);
		--p-line: var(--color-gray-700);
		--p-mute: var(--color-gray-400);
	}
}
.proto :global(.card) { background: var(--p-card); border: 1px solid var(--p-line); border-radius: 0.75rem; }
.proto :global(.btn-main) { background: var(--color-blue-600); color: #fff; border-radius: 0.5rem; padding: 0.6rem 1rem; font-weight: 700; }
.proto :global(.btn-main:hover) { background: var(--color-blue-700); }
.proto :global(.btn-main:disabled) { opacity: 0.4; }
.proto :global(.btn-line) { border: 1px solid var(--p-line); background: var(--p-card); border-radius: 0.5rem; padding: 0.6rem 1rem; }
.proto :global(.btn-text) { color: var(--color-blue-600); text-decoration: underline; text-underline-offset: 3px; }
.proto :global(.btn-icon) { display: grid; place-items: center; width: 2.75rem; height: 2.75rem; border-radius: 0.5rem; border: 1px solid var(--p-line); background: var(--p-card); }
.proto :global(button:focus-visible) { outline: 3px solid var(--color-blue-400); outline-offset: 2px; }
@media (prefers-color-scheme: dark) {
	.proto :global(.btn-text) { color: var(--color-blue-400); }
}
</style>
