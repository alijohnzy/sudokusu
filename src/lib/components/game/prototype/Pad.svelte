<script lang="ts">
import NumberPad from "../components/NumberPad.svelte"
import type { Proto } from "./proto.svelte"
let { p }: { p: Proto } = $props()
const q = $derived(p.current)
const full = (n: number) => q.vals.filter((v, i) => v === n && v === q.solution[i]).length === q.size
</script>

<NumberPad size={q.size} isGuess={p.noteMode} isMobile={true} highlightedNumber={null} isNumberDisabled={full} onNumberSelect={(n: number) => p.enter(n)} onToggleGuess={() => (p.noteMode = !p.noteMode)} />
