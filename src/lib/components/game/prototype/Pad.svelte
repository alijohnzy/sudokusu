<script lang="ts">
// The real number pad, unchanged, with the counts the real game shows above the board.
import NumberPad from "../components/NumberPad.svelte"
import type { Proto } from "./proto.svelte"
let { p }: { p: Proto } = $props()
const touch = /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent)
</script>

<NumberPad size={p.current.size} isGuess={p.noteMode} isMobile={touch} highlightedNumber={p.mark} isNumberDisabled={(n: number) => p.usedInBox(n)} onNumberSelect={(n: number) => p.enter(n)} onToggleGuess={() => (p.noteMode = !p.noteMode)} />
