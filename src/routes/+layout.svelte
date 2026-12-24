<script lang="ts">
	import '../app.css';
	import { theme } from '#lib/theme.svelte.ts';
	let { children } = $props();

	$effect(() => {
		document.documentElement.classList.toggle('dark', theme.isDark);
	});
</script>

<svelte:head>
	<title>Sudokusu</title>
	<meta name="description" content="A short sudoku treat" />
</svelte:head>

{@render children?.()}
