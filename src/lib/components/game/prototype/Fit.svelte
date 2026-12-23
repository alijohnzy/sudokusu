<script lang="ts">
// A box that glides to its new height when its content changes.
import type { Snippet } from "svelte"
let { children }: { children: Snippet } = $props()
let height = $state(0)
</script>

<div class="fit" style:height={height ? `${height}px` : "auto"}><div bind:offsetHeight={height}>{@render children()}</div></div>

<style>
.fit { overflow: clip; transition: height calc(var(--t) * 300ms) var(--glide); }
:global(html[data-feel="off"]) .fit { transition: none; }
</style>
