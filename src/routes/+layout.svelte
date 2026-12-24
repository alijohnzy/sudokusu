<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import { account } from '#lib/account.svelte.ts';
	import { setPlayer } from '#lib/components/game/ts/index.ts';
	import { theme } from '#lib/theme.svelte.ts';
	let { children } = $props();

	// Every page shows the same games
	const player = setPlayer();

	$effect(() => {
		if (account && !player.isLoading) return player.sync.follow(account);
	});

	$effect(() => {
		document.documentElement.classList.toggle('dark', theme.isDark);
	});
</script>

<svelte:head>
	<title>{page.data.title ?? 'Sudokusu'}</title>
	<meta name="description" content={page.data.description ?? 'A short sudoku treat'} />
</svelte:head>

{@render children?.()}
