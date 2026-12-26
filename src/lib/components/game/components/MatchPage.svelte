<!--
@component
The address of a Match, which is its Invite, the running Match and its end.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { navigating } from '$app/state';
	import type { Account, Connection } from '#lib/account.svelte.ts';
	import { learnMatches } from '#lib/hasMatches.svelte.ts';
	import { MOST_PLAYERS } from '#lib/rules/match.ts';
	import { areSettings } from '#lib/rules/matchSettings.ts';
	import { joinSymbols } from '#lib/rules/symbols.ts';
	import { LiveMatch } from '../ts/match.svelte.ts';
	import { Live } from '../utils/live.svelte.ts';
	import { travel } from '../utils/travel';
	import Invite from './Invite.svelte';
	import Logo from './Logo.svelte';
	import MenuWeather from './MenuWeather.svelte';
	import MessagePage from './MessagePage.svelte';
	import RunningMatch from './RunningMatch.svelte';

	let { account, code }: { account: Account; code: string } = $props();

	// Another Match gets a page of its own
	const match = untrack(() => new LiveMatch(account, code));
	const board = new Live<Connection['api']['turns']['board']>();
	const { answer } = $derived(match);
	const back = untrack(() =>
		navigating.from?.route.id === '/match/finished' ? '/match/finished' : '/match'
	);
	const isReachable = $derived(match.isReachable && board.isReachable);
	const shown = $derived(answer?.settings ? answer : null);
	const settings = $derived(
		shown && areSettings(shown.settings)
			? { ...shown.settings, symbols: joinSymbols(shown.settings) }
			: null
	);

	$effect(match.follow);
	// Many players come here from a link, before they have seen the start page
	$effect(() => {
		if (answer) learnMatches(true);
	});

	const hasStarted = $derived(!!shown && shown.state !== 'invite');
	$effect(() => {
		if (hasStarted) return board.follow(account, (api) => api.turns.board, { code });
	});
	/** Whoever waited for the start still sees the Invite until the board is here */
	let hasWaited = $state(false);
	$effect(() => {
		if (shown?.state === 'invite') hasWaited = true;
	});

	const isLoading = $derived(answer === undefined || (!!settings && hasStarted && !hasWaited));

	/** Why there is nothing to join, with what to do about it */
	const refusal = $derived.by(() => {
		if (!shown) {
			if (answer?.state === 'removed')
				return ['You cannot join this Match', 'The player who made it took you out.'];
			return answer?.state === 'started'
				? ['This Match has started', 'Only its players can see it.']
				: ['This Match is closed', 'It did not start in time, or somebody has closed it.'];
		}
		const isFull =
			shown.me === null && settings && shown.players.length >= MOST_PLAYERS[settings.size];
		return isFull
			? ['This Match is full', 'If somebody leaves before it starts, you can still join here.']
			: null;
	});

	const wide = 'w-full rounded-lg px-6 py-3';
	const blue = `${wide} bg-blue-600 font-bold text-white hover:bg-blue-700`;
	const outlined = `${wide} border border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-800`;
</script>

{#if answer === null}
	<MessagePage text="This page does not exist" />
{:else if shown && settings && hasStarted && board.answer}
	<RunningMatch {match} {shown} {settings} {back} board={board.answer} />
{:else}
	<div
		class="isolate flex min-h-dvh flex-col bg-yellow-50 p-4 dark:bg-gray-900 dark:text-white"
		style:view-transition-name="game"
	>
		<MenuWeather />
		{#if !isLoading && !refusal && shown && settings}
			<Invite {match} {shown} {settings} />
		{:else}
			<main class="mx-auto w-full max-w-xl text-center">
				{#if isLoading}
					{@render message(
						isReachable ? 'Loading…' : 'No connection',
						isReachable ? '' : 'Matches need one. This page opens as soon as it is back.'
					)}
					{#if !isReachable}{@render home()}{/if}
				{:else if refusal}
					{@render message(refusal[0], refusal[1])}
					<button class="{blue} mt-8 mb-3" onclick={() => travel('/match/new')}>New Match</button>
					{@render home()}
				{:else}
					{@render message('There is a new version', 'This Match needs it.')}
					<button class="{blue} mt-8 mb-3" onclick={() => location.reload()}>Reload</button>
					{@render home()}
				{/if}
			</main>
		{/if}
	</div>
{/if}

{#snippet message(title: string, text: string)}
	<Logo />
	<h1 class="mt-12 text-3xl font-bold">{title}</h1>
	<p class="mt-2 text-gray-600 dark:text-gray-400">{text}</p>
{/snippet}

{#snippet home()}
	<button class={outlined} onclick={() => travel('/')}>Home</button>
{/snippet}
