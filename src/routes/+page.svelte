<script lang="ts">
import { browser } from "$app/env";
import { page } from "$app/state";
import Prototype from "#lib/components/game/prototype/Prototype.svelte"; // PROTOTYPE, never merge
import Sudoku from "#lib/components/game/Sudoku.svelte";
import { onMount } from "svelte";

let size: 2 | 4 | 6 | 8 | 9 = $state(2)
let darkMode = $state(false)
let isGuess = $state(false)

onMount(()=>{
  const savedSize = localStorage.getItem("gamemode-size")
  if (savedSize && savedSize !== null) {
  	size = JSON.parse(savedSize)
  }
})

$effect(() => {
  if(browser){

	localStorage.setItem("gamemode-size", String(size))
	localStorage.setItem("sudoku-dark-mode", String(darkMode))
  }
})
</script>

{#if page.url.searchParams.has("variant")}
<Prototype />
{:else}
<div class="min-h-screen transition-colors" class:dark={darkMode}>
    <div class="min-h-screen mx-auto p-4 {isGuess ? 'bg-green-50 dark:bg-[#08130b]': 'bg-yellow-50 dark:bg-gray-900'}">


    	<Sudoku bind:size bind:darkMode bind:isGuess />
    </div>
</div>
{/if}

<style>
/* Add smooth transitions */
div {
    transition: all 500ms ease-in-out;
}
</style>
