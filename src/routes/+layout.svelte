<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import { account } from '#lib/account.svelte.ts';
	import { setPlayer } from '#lib/components/game/ts/index.ts';
	import { hasMatches } from '#lib/hasMatches.svelte.ts';
	import { theme } from '#lib/theme.svelte.ts';
	let { children } = $props();

	// Every page shows the same games
	const player = setPlayer();

	$effect(() => {
		if (account && !player.isLoading) return player.sync.follow(account);
	});

	$effect(() => {
		if (account?.isSignedIn && hasMatches()) return player.matches.countWaiting(account);
	});
	/** Such as "(2) ", so that a player also sees it from another tab */
	const waiting = $derived(
		account?.isSignedIn && player.matches.waiting ? `(${player.matches.waiting}) ` : ''
	);

	$effect(() => {
		document.documentElement.classList.toggle('dark', theme.isDark);
	});
</script>

<svelte:head>
	<title>{waiting}{page.data.title ?? 'Sudokusu'}</title>
	<meta name="description" content={page.data.description ?? 'A short sudoku treat'} />
</svelte:head>

{@render children?.()}
