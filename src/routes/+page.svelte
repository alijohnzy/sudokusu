<script lang="ts">
	import { browser } from '$app/env';
	import Sudoku from '#lib/components/game/Sudoku.svelte';
	import { onMount } from 'svelte';

	let size: 2 | 4 | 6 | 8 | 9 = $state(2);
	let isGuess = $state(false);

	onMount(() => {
		const savedSize = localStorage.getItem('gamemode-size');
		if (savedSize && savedSize !== null) {
			size = JSON.parse(savedSize);
		}
	});

	$effect(() => {
		if (browser) {
			localStorage.setItem('gamemode-size', String(size));
		}
	});
</script>

<div
	class="min-h-screen p-4 transition-colors duration-500 {isGuess
		? 'bg-green-50 dark:bg-[#08130b]'
		: 'bg-yellow-50 dark:bg-gray-900'}"
>
	<Sudoku bind:size bind:isGuess />
</div>
