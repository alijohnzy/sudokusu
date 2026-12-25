<!--
@component
A page about Matches that are over, with a list that can be long. It asks for the list once, and for
older rows when the player wants them.
-->
<script lang="ts" generics="Row">
	import type { Snippet } from 'svelte';
	import type { Account, Connection } from '#lib/account.svelte.ts';
	import { getPlayer } from '../ts';
	import { keepAsking } from '../utils/keepAsking.svelte.ts';
	import { travel } from '../utils/travel';
	import AccountWindow from './AccountWindow.svelte';
	import MenuWeather from './MenuWeather.svelte';
	import MessagePage from './MessagePage.svelte';

	/** Null as long as the owner has not opened these pages */
	type Answer = { page: Row[]; isDone: boolean; continueCursor: string } | null;

	let {
		account,
		title,
		empty,
		ask,
		top,
		row
	}: {
		account: Account;
		title: string;
		/** What it says as long as there is nothing */
		empty: string;
		/** Asks for the next rows, after the ones that end with this */
		ask: (cursor: string | null) => Promise<Answer>;
		/** Above the rows, once they are here */
		top: Snippet;
		row: Snippet<[Row]>;
	} = $props();

	/** Null until they are here */
	let rows: Row[] | null = $state.raw(null);
	/** Where the next ones begin, or null when there are none */
	let next: string | null = $state(null);
	let isClosed = $state(false);
	/** Before the answer, nothing says that there are such pages. The Matches page knows it already. */
	let hasAnswer = $state(false);
	const { matches } = getPlayer();
	const isOpen = $derived(hasAnswer || !!matches.answer?.hasExtras);
	let isReachable = $state(true);
	let isBusy = $state(false);
	let isSigningIn = $state(false);
	/** The rows belong to one sign-in, and nobody else may see them. */
	let owner: Connection | null = null;

	let questions = 0;
	async function load(cursor: string | null) {
		const question = ++questions;
		isBusy = true;
		const answer = await ask(cursor).catch((error) => console.error(error));
		if (question !== questions) return;
		isBusy = false;
		isReachable = answer !== undefined;
		isClosed = answer === null;
		if (!answer) return;
		hasAnswer = true;
		rows = [...(cursor && rows ? rows : []), ...answer.page];
		next = answer.isDone ? null : answer.continueCursor;
	}
	keepAsking(
		() => account,
		() => !rows && !isClosed,
		() => {
			const { connection, isSignedOut } = account;
			if (connection !== owner) rows = next = null;
			owner = connection;
			if (!rows && (connection || isSignedOut)) load(null);
		}
	);

	const outlined = 'border border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-800';
</script>

{#if isClosed}
	<MessagePage text="This page does not exist" />
{:else}
	<div
		class="isolate min-h-screen bg-yellow-50 p-4 dark:bg-gray-900 dark:text-white"
		style:view-transition-name="game"
	>
		<MenuWeather />
		<main class="mx-auto max-w-xl">
			<div class="flex items-center">
				<button
					class="-ml-2 size-11 text-2xl"
					aria-label="Back to your Matches"
					onclick={() => travel('/match')}
				>
					‹
				</button>
				{#if isOpen}<h1 class="text-2xl font-bold">{title}</h1>{/if}
			</div>

			{#if account.isSignedOut && isOpen}
				<p class="mt-4">Sign in to see your Matches.</p>
				<button
					class="mt-4 rounded-lg bg-blue-600 px-6 py-3 font-bold text-white hover:bg-blue-700"
					onclick={() => (isSigningIn = true)}
				>
					Sign in
				</button>
			{:else if rows}
				{@render top()}
				<ul class="mt-2">
					{#each rows as one, i (i)}
						<li>{@render row(one)}</li>
					{:else}
						<li class="mt-4">{empty}</li>
					{/each}
				</ul>
			{:else if isReachable}
				<p class="mt-4" role="status">Loading…</p>
			{/if}
			{#if !isReachable}
				<p class="mt-4 text-sm" role="note">
					{rows
						? 'The older ones need a connection. Please try again.'
						: 'This page needs a connection. It opens as soon as it is back.'}
				</p>
			{/if}
			{#if next}
				<button
					class="mt-4 w-full rounded-lg px-6 py-3 disabled:opacity-60 {outlined}"
					disabled={isBusy}
					onclick={() => load(next)}
				>
					Show older ones
				</button>
			{/if}
		</main>
	</div>
{/if}

{#if isSigningIn || account.isNew || account.problem}
	<AccountWindow {account} onClose={() => (isSigningIn = false)} />
{/if}
