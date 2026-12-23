<script lang="ts">
// Rises in, and changes height smoothly when its content changes.
import { fade } from "svelte/transition"
import Fit from "./Fit.svelte"
import { motion } from "./motion.svelte"
import Steps from "./Steps.svelte"
import type { Proto } from "./proto.svelte"
let { p }: { p: Proto } = $props()
const close = () => {
	if (p.sheet !== "nickname") p.sheet = null
}
function rise(_: HTMLElement) {
	return { duration: motion.fade(motion.ms(280)), easing: motion.ease, css: (t: number, u: number) => (motion.off ? `opacity: ${t}` : `opacity: ${Math.min(1, t * 1.6)}; transform: translateY(${u * 48}px) scale(${1 - u * 0.06})`) }
}
const focus = (node: HTMLElement) => node.focus({ preventScroll: true })
</script>

<svelte:window onkeydown={(e) => e.key === "Escape" && close()} />

<div class="fixed inset-x-0 top-0 bottom-13 z-40 grid grid-cols-[minmax(0,28rem)] place-content-center p-4">
	<button class="absolute inset-0 cursor-default bg-black/50" aria-label="Close" tabindex="-1" onclick={close} transition:fade|global={{ duration: motion.fade(200) }}></button>
	<div role="dialog" aria-modal="true" tabindex="-1" {@attach focus} transition:rise|global class="relative w-full overflow-hidden rounded-xl bg-(--p-page) shadow-2xl outline-none">
		<Fit>{#key p.sheet}<div class="step p-5"><Steps {p} /></div>{/key}</Fit>
	</div>
</div>

<style>
.step { animation: step 220ms ease-out; }
@keyframes step { from { opacity: 0; } }
</style>
