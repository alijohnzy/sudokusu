<script lang="ts">
	import '../app.css';
	import { setPlayer } from '#lib/components/game/ts/index.ts';
	import { theme } from '#lib/theme.svelte.ts';
	let { children } = $props();

	// Every page shows the same games
	setPlayer();

	$effect(() => {
		document.documentElement.classList.toggle('dark', theme.isDark);
	});
</script>

<svelte:head>
	<title>Sudokusu</title>
	<meta name="description" content="A short sudoku treat" />
</svelte:head>

{@render children?.()}
