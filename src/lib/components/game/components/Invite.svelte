<!--
@component
A Match before its start: who plays, what they play, and one blue button at most. A guest can join, the
Creator can send the link and start, and everyone else waits.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { flip } from 'svelte/animate';
	import { slide } from 'svelte/transition';
	import { isApple, isInstalled } from '#lib/moving.ts';
	import { notifications } from '#lib/notifications.svelte.ts';
	import { MOST_PLAYERS } from '#lib/rules/match.ts';
	import { isQuick, matchName, matchPath, type MatchSettings } from '#lib/rules/matchSettings.ts';
	import type { LiveMatch, MatchPlayer, ShownMatch } from '../ts/match.svelte.ts';
	import { keepScreenOn } from '../utils/keepScreenOn.ts';
	import { factsOf, listOf, nameOf } from '../utils/matchWords.ts';
	import { moveTime } from '../utils/motion';
	import { copy, shareMatch, wasCopied } from '../utils/share.svelte.ts';
	import { travel } from '../utils/travel';
	import { Wish } from '../utils/wish.svelte.ts';
	import ColourPicker from './ColourPicker.svelte';
	import CopyNotice from './CopyNotice.svelte';
	import Dialog from './Dialog.svelte';
	import Face from './Face.svelte';
	import Logo from './Logo.svelte';
	import MatchRules from './MatchRules.svelte';
	import PlayerBadge from './PlayerBadge.svelte';
	import Problem from './Problem.svelte';
	import TellMe from './TellMe.svelte';
	import WishWindow from './WishWindow.svelte';

	let { match, shown, settings }: { match: LiveMatch; shown: ShownMatch; settings: MatchSettings } =
		$props();

	const { account } = $derived(match);
	const { players, me, isPaused } = $derived(shown);
	const isIn = $derived(me !== null);
	const isMine = $derived(me === 0);
	const creator = $derived(nameOf(players[0]));
	const isAlone = $derived(players.length < 2);
	const path = $derived(matchPath(match.code));

	const needsPresence = $derived(isQuick(settings));
	const isAway = (player: MatchPlayer, i: number) => needsPresence && i !== me && !player.isHere;
	const away = $derived(players.filter(isAway));
	const here = $derived(players.length - away.length);

	const wish = untrack(() => new Wish(match.account, match.join));

	$effect(() => {
		if (isIn && needsPresence) return match.stayHere();
	});
	$effect(() => {
		if (isIn && needsPresence) return keepScreenOn();
	});

	/** Whoever stays here does not need a message. */
	const canBeTold = $derived(isIn && !needsPresence);
	$effect(() => {
		if (canBeTold) return notifications?.follow();
	});
	$effect(() => {
		// The Creator gets one when somebody has joined, but not while they see it
		if (canBeTold && isMine && account.isNotified && players.length)
			return match.keepLooking(shown.until);
	});

	let isLeaving = $state(false);
	let isStarting = $state(false);
	let isExplaining = $state(false);
	let removed = $state.raw<MatchPlayer | null>(null);

	async function leave() {
		isLeaving = false;
		if ((await match.leave()) && isMine) await travel('/match');
	}
	async function start(count: number) {
		isStarting = false;
		await match.start(count);
	}
	function remove(player: MatchPlayer) {
		removed = null;
		match.remove(player);
	}
	const send = () => shareMatch(path, settings);

	const quiet = 'text-gray-600 dark:text-gray-400';
	const card = 'rounded-xl border border-gray-300 bg-white dark:border-gray-700 dark:bg-gray-800';
	const wide = 'w-full rounded-lg px-6 py-3 disabled:opacity-60';
	const blue = `${wide} bg-blue-600 text-white hover:bg-blue-700`;
	const danger = `${wide} bg-red-600 text-white hover:bg-red-700`;
	const outlined = `${wide} border border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-800`;
</script>

<div class="flex min-h-[calc(100svh-2rem)] flex-col">
	<Logo />
	<h1 class="mt-6 text-3xl font-bold text-balance wrap-anywhere">
		{isMine ? 'Your Match' : isIn ? 'You are in' : `${creator} invites you`}
	</h1>
	{#if !isIn}<p class="mt-2 {quiet}">Take turns with the others on one sudoku board.</p>{/if}
	<p class="mt-3 font-bold">{matchName(settings)}</p>
	<p class="text-sm text-balance {quiet}">{factsOf(settings).join(' · ')}</p>
	<button
		class="mt-1 p-2 text-sm text-blue-700 underline dark:text-blue-300"
		onclick={() => (isExplaining = true)}
	>
		How a Match works
	</button>

	{#if !match.isReachable}
		<p class="mt-4 text-sm" role="note">There is no connection, so this may be out of date.</p>
	{:else if isPaused}
		<p class="mt-4 text-sm" role="note">
			Matches are having a short break. Please come back later.
		</p>
	{/if}

	{#if isMine}
		<section class="{card} mt-6 flex items-center gap-3 p-3 text-left" aria-labelledby="code">
			<div class="flex-1">
				<h2 id="code" class="text-xs {quiet}">Code</h2>
				{@render code('text-2xl font-bold tracking-widest')}
				<p class="text-xs text-balance {quiet}">Works until you start, for 7 days at most.</p>
			</div>
			{#if !isAlone}
				<button
					class="flex-none rounded-lg border border-gray-300 px-4 py-3 dark:border-gray-600"
					onclick={send}
				>
					Send the link
				</button>
			{/if}
		</section>
		{#if !isAlone}{@render sent()}{/if}
	{:else if !isIn && isApple && !isInstalled}
		<div
			class="mt-4 flex items-center gap-3 rounded-lg bg-blue-100 p-3 text-left text-sm dark:bg-blue-900"
		>
			<p class="flex-1">
				Have SudokuSu on your Home Screen? Open it and enter <b>{match.code}</b>.
			</p>
			{@render code('rounded-lg border border-current px-3 py-2 font-bold', 'Copy')}
		</div>
	{/if}

	<section class="mt-6 text-left" aria-labelledby="players">
		<div class="flex items-baseline justify-between">
			<h2 id="players" class="text-lg font-bold">Players</h2>
			<p class="text-sm {quiet}">{players.length} of {MOST_PLAYERS[settings.size]}</p>
		</div>
		<ul class="{card} mt-2 divide-y divide-gray-200 px-3 dark:divide-gray-700">
			{#each players as player, i (player.nickname ?? i)}
				<li
					class="flex min-h-12 items-center gap-3"
					animate:flip={{ duration: moveTime(300) }}
					transition:slide={{ duration: moveTime(250) }}
				>
					<span class="grid transition-opacity {isAway(player, i) ? 'opacity-40' : ''}">
						<Face {player} isMe={i === me} />
					</span>
					<span class="flex min-w-0 flex-1 items-center gap-1.5">
						<b class="truncate">{nameOf(player)}</b>
						<PlayerBadge level={player.playerLevel} />
					</span>
					{#if isAway(player, i)}
						<span class="text-sm font-bold text-red-600 dark:text-red-400">Not here</span>
					{:else if i === me}
						<span class="text-sm {quiet}">You</span>
					{:else if i === 0}
						<span class="text-sm {quiet}">Starts the Match</span>
					{/if}
					{#if isMine && i !== me}
						<button
							class="-mr-2 size-11 text-lg {quiet}"
							aria-label="Remove {nameOf(player)}"
							onclick={() => (removed = player)}
						>
							✕
						</button>
					{/if}
				</li>
			{/each}
		</ul>
	</section>

	{#if me !== null}
		<section class="mt-6 text-left" aria-labelledby="colour">
			<h2 id="colour" class="mb-2 text-lg font-bold">Your colour</h2>
			<ColourPicker {players} {me} onPick={match.pickColour} />
		</section>
	{/if}

	{#if isMine && canBeTold && notifications}
		<TellMe {notifications} space="mt-6" />
	{/if}

	<div class="mt-6 flex flex-col gap-3">
		{#if isIn}
			<button
				class={outlined}
				disabled={match.isBusy}
				onclick={() => (isMine ? (isLeaving = true) : leave())}
			>
				Leave the Match
			</button>
		{/if}
		{#if isIn}
			<button class={outlined} onclick={() => travel('/match')}>Your Matches</button>
		{:else}
			<button class={outlined} onclick={() => travel('/')}>Home</button>
		{/if}
	</div>

	<!-- Always in the same place, because a tap on something that moves away gets lost -->
	<div
		class="sticky bottom-0 z-20 -mx-4 mt-auto -mb-4 bg-linear-to-t from-yellow-50 from-80% p-4 pt-8 dark:from-gray-900"
	>
		<Problem text={match.problem} />
		<div class="mt-2">
			{#if !isIn}
				<button
					class="{blue} text-lg font-bold"
					disabled={match.isBusy || isPaused}
					onclick={wish.make}
				>
					Join
				</button>
				<p class="mt-2 text-sm {quiet}">
					{#if account.isSignedOut}
						You sign in with Google and pick a Nickname.
					{:else if needsPresence}
						Stay here until {creator} starts.
					{:else}
						{creator} starts the Match.
					{/if}
				</p>
			{:else if !isMine}
				<p class="{outlined} font-bold" role="status">
					<span
						class="mr-2 inline-block size-2.5 rounded-full bg-green-600 motion-safe:animate-pulse dark:bg-green-400"
					></span>
					Waiting for {creator} to start
				</p>
				<p class="mt-2 text-sm {quiet}">
					{needsPresence
						? 'Keep this page open. Only those who are here can play.'
						: 'You can close this page. The start page leads back to it.'}
				</p>
				{#if canBeTold && notifications}
					<TellMe {notifications} space="mt-2" />
				{/if}
			{:else if isAlone}
				<button class="{blue} text-lg font-bold" onclick={send}>Send the link</button>
				{@render sent()}
				<p class="mt-2 text-sm {quiet}">You can start as soon as somebody has joined.</p>
			{:else}
				<button
					class="{blue} text-lg font-bold"
					disabled={match.isBusy || isPaused}
					onclick={() => (away.length ? (isStarting = true) : start(players.length))}
				>
					Start with {players.length} players
				</button>
				<p class="mt-2 text-sm {quiet}">Nobody can join after that.</p>
			{/if}
		</div>
	</div>
</div>

{#snippet code(style: string, text = match.code)}
	{@const isCopied = wasCopied(match.code)}
	<button class={style} aria-label="Copy {match.code}" onclick={() => copy(match.code)}>
		{isCopied ? 'Copied' : text}
	</button>
{/snippet}

{#snippet sent()}
	<CopyNotice {path}>Link copied. Everyone who opens it can join.</CopyNotice>
{/snippet}

<WishWindow {wish} />

{#if isExplaining}
	<Dialog label="How a Match works">
		<MatchRules {settings} onClose={() => (isExplaining = false)} />
	</Dialog>
{:else if removed}
	{@const player = removed}
	<Dialog label="Remove a player">
		<h2 class="text-xl font-bold wrap-anywhere">Remove {nameOf(player)}?</h2>
		<p class="mt-2">They cannot join this Match again.</p>
		<div class="mt-6 space-y-3">
			<button class={danger} onclick={() => remove(player)}>Remove</button>
			<button class={outlined} onclick={() => (removed = null)}>Cancel</button>
		</div>
	</Dialog>
{:else if isLeaving}
	<Dialog label="Leave the Match">
		<h2 class="text-xl font-bold">Leave your own Match?</h2>
		<p class="mt-2">Then it closes for everyone, and nobody can join any more.</p>
		<div class="mt-6 space-y-3">
			<button class={danger} onclick={leave}>Leave and close it</button>
			<button class={outlined} onclick={() => (isLeaving = false)}>Stay</button>
		</div>
	</Dialog>
{:else if isStarting}
	<Dialog label="Start the Match">
		<h2 class="text-xl font-bold wrap-anywhere">
			{#if away.length}
				{listOf(away.map(nameOf))}
				{away.length === 1 ? 'is' : 'are'} not here and will not play
			{:else}
				Everyone is here
			{/if}
		</h2>
		<p class="mt-2">
			{here > 1
				? 'With this little time per Turn, only those who have this page open can play.'
				: 'You need at least one other player.'}
		</p>
		<div class="mt-6 space-y-3">
			{#if here > 1}
				<button class={blue} disabled={match.isBusy} onclick={() => start(here)}>
					Start with {here} players
				</button>
			{/if}
			<button class={outlined} onclick={() => (isStarting = false)}>Wait</button>
		</div>
	</Dialog>
{/if}
