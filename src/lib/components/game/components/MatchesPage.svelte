<!--
@component
All Matches of the player, in the order in which they need something. It never says how one stands, so
that the Recap can still tell it.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { flip } from 'svelte/animate';
	import { slide } from 'svelte/transition';
	import { navigating } from '$app/state';
	import type { Account } from '#lib/account.svelte.ts';
	import { learnMatches } from '#lib/hasMatches.svelte.ts';
	import { notifications } from '#lib/notifications.svelte.ts';
	import { areSettings, isQuick, matchName, matchPath } from '#lib/rules/matchSettings.ts';
	import { inSymbols } from '#lib/rules/symbols.ts';
	import { getPlayer } from '../ts';
	import { LiveMatch, PROBLEMS } from '../ts/match.svelte.ts';
	import { canStart, isMine, othersIn, type ListedMatch } from '../ts/matches.svelte.ts';
	import { countName, leftName, listOf, nameOf, timeName } from '../utils/matchWords.ts';
	import { moveTime } from '../utils/motion';
	import { travel } from '../utils/travel';
	import { Wish } from '../utils/wish.svelte.ts';
	import AccountWindow from './AccountWindow.svelte';
	import CodeWindow from './CodeWindow.svelte';
	import Dialog from './Dialog.svelte';
	import Face from './Face.svelte';
	import MessagePage from './MessagePage.svelte';
	import NotificationSwitch from './NotificationSwitch.svelte';
	import PlayAgain from './PlayAgain.svelte';
	import Problem from './Problem.svelte';
	import WishWindow from './WishWindow.svelte';

	let { account }: { account: Account } = $props();

	const { matches } = getPlayer();
	const { answer, isReachable, isPaused, myTurn, news, invites, others } = $derived(matches);

	$effect(() => matches.follow(account));
	$effect(() => {
		if (answer === null) learnMatches(false);
	});

	const groups = $derived(
		[
			{ id: 'your-turn', title: 'Your Turn', matches: myTurn },
			{ id: 'new', title: 'New', matches: news },
			{ id: 'not-started', title: 'Not started', matches: invites },
			{ id: 'waiting', title: 'Waiting for others', matches: others }
		].filter(({ matches }) => matches.length)
	);

	/** The code of the Match that grows into its own page, or shrinks back from there */
	let shared = $state(untrack(() => navigating.from?.params?.code));
	let opened: 'code' | 'full' | 'account' | null = $state(null);

	async function open(code: string) {
		opened = null;
		shared = code;
		await travel(matchPath(code));
	}
	function makeNew() {
		if (matches.isFull) opened = 'full';
		else travel('/match/new');
	}

	/** The one that somebody wants to play again, once the player has answered */
	let answered: LiveMatch | null = $state.raw(null);
	const wish = untrack(
		() => new Wish(account, () => answered?.playAgain((code) => travel(matchPath(code))))
	);
	function join(code: string) {
		answered = new LiveMatch(account, code);
		wish.make();
	}
	function refuse(code: string) {
		answered = new LiveMatch(account, code);
		answered.sayNo();
	}

	const titleOf = (match: ListedMatch) =>
		listOf(othersIn(match).map(nameOf), 3) || 'Nobody has joined yet';

	/** What the player can do there, or what is new */
	function invitation(match: ListedMatch): string {
		if (match.state === 'over') return 'See the end';
		return canStart(match) ? 'You can start' : '';
	}
	function describe(match: ListedMatch): string {
		if (match.state === 'invite')
			return isMine(match) ? '' : `${nameOf(match.players[0])} starts it`;
		if (match.state !== 'running') return '';
		const turns = match.newTurns ? countName(match.newTurns, 'new Turn') : '';
		return [match.isOut && 'You are out', turns].filter(Boolean).join(', ');
	}

	const quiet = 'text-gray-600 dark:text-gray-400';
	const blue = 'bg-blue-600 text-white hover:bg-blue-700';
	const outlined = 'border border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-800';
</script>

{#if answer === null}
	<MessagePage text="This page does not exist" />
{:else}
	<div
		class="min-h-screen bg-yellow-50 p-4 pb-0 dark:bg-gray-900 dark:text-white"
		style:view-transition-name={shared ? null : 'game'}
	>
		<main class="mx-auto flex min-h-[calc(100dvh-1rem)] max-w-xl flex-col">
			<div class="flex items-center">
				<button
					class="-ml-2 size-11 text-2xl"
					aria-label="Back to the start page"
					onclick={() => {
						shared = undefined;
						travel('/');
					}}
				>
					‹
				</button>
				<h1 class="text-2xl font-bold">Matches</h1>
			</div>

			{#if !isReachable}
				<p class="mt-2 text-sm" role="note">
					{answer
						? 'There is no connection, so this may be out of date.'
						: 'Matches need a connection. This page opens as soon as it is back.'}
				</p>
			{:else if isPaused}
				<p class="mt-2 text-sm" role="note">
					Matches are having a short break. Every running Turn starts again afterwards.
				</p>
			{/if}

			<!-- The question can be gone by now, so this is not in its place -->
			<Problem text={answered?.problem ?? null} />

			{#each groups as { id, title, matches } (id)}
				<section class="mt-6" aria-labelledby={id}>
					<h2 {id} class="text-lg font-bold">{title}</h2>
					<ul>
						{#each matches as match (match.code)}
							<li
								class="mt-2 rounded-xl border bg-white dark:bg-gray-800 {id === 'your-turn'
									? 'border-blue-600 dark:border-blue-400'
									: 'border-gray-300 dark:border-gray-700'}"
								style:view-transition-name={shared === match.code ? 'game' : null}
								animate:flip={{ duration: moveTime(420) }}
								out:slide={{ duration: moveTime(250) }}
							>
								{@render row(match)}
							</li>
						{/each}
					</ul>
				</section>
			{/each}

			{#if answer && !groups.length}
				<p class="mt-4">
					Take turns with 1 to 7 others on one sudoku board. Everyone can be there at once, or play
					over several days.
				</p>
				{#if account.isSignedOut}
					<p class="mt-4 text-sm {quiet}">
						Already in a Match?
						<button class="p-1 font-bold underline" onclick={() => (opened = 'account')}>
							Sign in
						</button>
					</p>
				{/if}
			{/if}

			{#if notifications && account.isSignedIn}<NotificationSwitch {notifications} />{/if}

			<div
				class="sticky bottom-0 -mx-4 mt-auto flex gap-2 bg-linear-to-t from-yellow-50 from-80% p-4 pt-8 dark:from-gray-900"
			>
				<button class="flex-1 rounded-lg p-3 font-bold {blue}" onclick={makeNew}>New Match</button>
				<button
					class="flex-1 rounded-lg p-3 font-bold {outlined}"
					onclick={() => (opened = 'code')}
				>
					Enter a code
				</button>
			</div>
		</main>
	</div>
{/if}

{#snippet row(match: ListedMatch)}
	{@const { code, state, settings, players, me } = match}
	{@const isRunning = state === 'running'}
	{@const isMyTurn = isRunning && match.current === me}
	{@const isLate = isMyTurn && !isPaused && matches.isLate(match)}
	<button class="block w-full p-3 text-left" onclick={() => open(code)}>
		<span class="flex items-baseline justify-between gap-2">
			<b class="line-clamp-2 wrap-anywhere">{titleOf(match)}</b>
			{#if isRunning && !isPaused}
				<span
					class="flex-none text-sm tabular-nums {isLate
						? 'font-bold text-red-600 dark:text-red-400'
						: quiet}"
				>
					{leftName(matches.left(match))} left
				</span>
			{/if}
		</span>
		<span class="block text-sm {quiet}">
			{#if areSettings(settings)}
				{matchName(settings)}{inSymbols(settings.symbols)}, {timeName(settings.seconds)} per Turn
			{:else}
				Needs the new version of SudokuSu
			{/if}
		</span>
		<span class="mt-2 flex flex-wrap items-center gap-x-0.5 gap-y-1">
			{#each players as player, i (i)}
				<span
					class="p-0.5 {i === me ? 'rounded-[32%]' : 'rounded-full'} {isRunning &&
					match.current === i
						? 'ring-2'
						: ''}"
					style:--tw-ring-color="var(--player-{player.colour})"
				>
					<span class="flex"><Face {player} isMe={i === me} size={26} /></span>
				</span>
			{/each}
			{#if isRunning && !isMyTurn}
				<span class="sr-only">{nameOf(players[match.current])} has the Turn.</span>
			{/if}
			<span class="ml-auto text-sm {quiet}">
				{describe(match)}
				<b class="text-blue-600 dark:text-blue-400">{invitation(match)}</b>
			</span>
		</span>
		{#if isMyTurn && match.hasMissed}
			<b class="mt-1 block text-sm text-red-600 dark:text-red-400">
				Miss this one too and you are out
			</b>
		{/if}
		{#if state === 'invite' && isQuick(settings)}
			<span class="mt-1 block text-sm {quiet}">Only those who have it open can play.</span>
		{/if}
	</button>
	{#if state === 'again'}
		<div class="border-t border-gray-200 p-3 text-center dark:border-gray-700">
			<PlayAgain
				by={match.by}
				isBusy={!!answered?.isBusy}
				onJoin={() => join(code)}
				onRefuse={() => refuse(code)}
			/>
		</div>
	{/if}
{/snippet}

<WishWindow {wish} />

{#if opened === 'code'}
	<CodeWindow {account} onOpen={open} onClose={() => (opened = null)} />
{:else if opened === 'full'}
	<Dialog label="Too many Matches">
		<h2 class="text-xl font-bold">10 Matches at once</h2>
		<p class="mt-2">{PROBLEMS.TOO_MANY}</p>
		<button class="mt-6 w-full rounded-lg px-6 py-3 {blue}" onclick={() => (opened = null)}>
			Close
		</button>
	</Dialog>
{:else if opened === 'account' || account.isNew || account.problem}
	<AccountWindow {account} onClose={() => (opened = null)} />
{/if}
