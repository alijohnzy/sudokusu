// PROTOTYPE, throwaway. How much things move. CSS reads the same choice from <html data-feel>.
import { tick } from "svelte"
import { backOut, cubicOut } from "svelte/easing"
import { prefersReducedMotion } from "svelte/motion"

export type Feel = "smooth" | "playful" | "off"
export const FEELS: Record<Feel, string> = { smooth: "Smooth", playful: "Playful", off: "No motion" }
// in/back: pages slide sideways. grow/shrink: a card becomes the page, or the page becomes the card. swap: same page, new content.
export type Way = "in" | "back" | "grow" | "shrink" | "swap"

class Motion {
	feel = $state<Feel>("smooth")
	// A device set to "reduce motion" always gets the calm version
	used = $derived<Feel>(prefersReducedMotion.current ? "off" : this.feel)
	off = $derived(this.used === "off")
	lively = $derived(this.used === "playful")
	ease = $derived(this.lively ? backOut : cubicOut)

	ms(n: number) {
		return this.off ? 0 : Math.round(n * (this.lively ? 1.3 : 1))
	}
	fade(n: number) {
		return this.off ? Math.min(n, 100) : n
	}
	// Uses the browser's view transitions; browsers without them just switch
	travel(way: Way, change: () => void) {
		const root = document.documentElement
		if (!document.startViewTransition) return change()
		root.dataset.way = way
		const t = document.startViewTransition(async () => {
			change()
			await tick()
		})
		this.#latest = t
		// The browser ignores taps while it animates a page. A tap skips the rest and still reaches what was tapped.
		const tap = () => {
			t.skipTransition()
			addEventListener("click", (e) => {
				if (e.target !== root && e.target !== document.body) return
				requestAnimationFrame(() => document.elementFromPoint(e.clientX, e.clientY)?.closest("button")?.click())
			}, { once: true, capture: true })
		}
		addEventListener("pointerdown", tap, { once: true })
		const done = () => {
			removeEventListener("pointerdown", tap)
			if (this.#latest === t) delete root.dataset.way
		}
		t.finished.then(done, done)
		t.ready.catch(() => {}) // skipped because another one started
	}
	#latest: ViewTransition | null = null
}
export const motion = new Motion()
