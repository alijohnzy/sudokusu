<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import { account } from '#lib/account.svelte.ts';
	import { setPlayer } from '#lib/components/game/ts/index.ts';
	import { hasMatches } from '#lib/hasMatches.svelte.ts';
	import { showOnIcon } from '#lib/iconNumber.ts';
	import { notifications } from '#lib/notifications.svelte.ts';
	import { theme } from '#lib/theme.svelte.ts';
	let { children } = $props();

	// Every page shows the same games
	const player = setPlayer();

	// Until then, src/app.html watches whether everything arrives
	$effect(() => {
		if (!player.isLoading) dispatchEvent(new Event('game-started'));
	});

	$effect(() => {
		if (account && !player.isLoading) return player.sync.follow(account);
	});

	$effect(() => {
		if (account) return player.progress.follow(account);
	});

	$effect(() => {
		if (account?.isSignedIn && hasMatches()) return player.matches.countWaiting(account);
	});
	/** Such as "(2) ", so that a player also sees it from another tab */
	const waiting = $derived(
		account?.isSignedIn && player.matches.waiting ? `(${player.matches.waiting}) ` : ''
	);
	/** The same number on the icon of the installed game. Null while it is not known. */
	const onIcon = $derived(account?.isSignedIn ? player.matches.waiting : 0);
	$effect(() => {
		if (onIcon !== null) showOnIcon(onIcon);
	});

	$effect(() => notifications?.keepUp());
	$effect(() => notifications?.answer());

	$effect(() => {
		document.documentElement.classList.toggle('dark', theme.isDark);
	});
	$effect(() => {
		document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = theme.colour;
	});
</script>

<svelte:head>
	<title>{waiting}{page.data.title ?? 'Sudokusu'}</title>
	<meta name="description" content={page.data.description ?? 'A short sudoku treat'} />
</svelte:head>

{@render children?.()}
