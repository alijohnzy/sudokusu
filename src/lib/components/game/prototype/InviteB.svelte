<!-- B: eight seats, one per colour. Taking a free seat joins, and moves you once you are in. -->
<script lang="ts">
	import Logo from '../components/Logo.svelte';
	import { rise } from '../utils/motion';
	import Face from './Face.svelte';
	import InviteActions from './InviteActions.svelte';
	import IPhoneHint from './IPhoneHint.svelte';
	import { quiet } from './styles';
	import {
		isIn,
		isQuick,
		livesName,
		marksName,
		ME,
		mostPlayers,
		timeName,
		titleOf,
		world,
		type Match
	} from './world.svelte.ts';

	let { match }: { match: Match } = $props();
	const isMine = $derived(match.creator === ME);
	const isFull = $derived(match.people.length >= mostPlayers(match));
</script>

<main class="flex min-h-full flex-col p-4 text-center dark:text-white">
	<div class="flex items-center justify-between">
		<button
			class="-ml-2 size-11 text-2xl"
			aria-label="Back to the start page"
			onclick={() => world.go('start')}
		>
			‹
		</button>
		<Logo />
		<button
			class="min-w-11 text-sm underline"
			style:visibility={isIn(match) ? '' : 'hidden'}
			onclick={() => (isMine ? (world.window = 'leave') : world.leave())}
		>
			Leave
		</button>
	</div>

	{#if isMine}
		<button
			class="mt-6 text-5xl font-bold tracking-widest"
			aria-label="Copy {match.code}"
			onclick={() => world.share('code')}
		>
			{match.code}
		</button>
		<p class="mt-1 text-sm {quiet}">
			Friends enter this code, or <button
				class="font-bold underline"
				onclick={() => world.share('link')}
			>
				send them the link
			</button>.
		</p>
	{:else}
		<h1 class="mt-6 text-2xl font-bold">
			{match.askedBy
				? `${match.askedBy} wants to play again`
				: isIn(match)
					? 'You have a seat'
					: `${match.creator} has a seat for you`}
		</h1>
		{#if !isIn(match)}<p class="mt-1 text-sm {quiet}">
				Take turns with the others on one sudoku board.
			</p>{/if}
	{/if}
	<IPhoneHint {match} />

	<div class="mt-6 grid grid-cols-4 gap-x-2 gap-y-4">
		{#each { length: 8 }, colour (colour)}
			{@const person = match.people.find((p) => p.colour === colour)}
			<div class="relative" style:color="var(--p{colour})">
				{#if person}
					<div in:rise>
						<span class={isQuick(match) && !person.isHere ? 'opacity-35' : ''}>
							<Face {person} size={60} />
						</span>
						<span class="mt-1 block truncate text-sm font-bold text-gray-900 dark:text-white">
							{person.name === ME ? 'You' : person.name}
						</span>
						<span
							class="block text-xs {isQuick(match) && !person.isHere
								? 'font-bold text-red-600 dark:text-red-400'
								: quiet}"
						>
							{isQuick(match) && !person.isHere
								? 'Not here'
								: person.name === match.creator
									? 'Creator'
									: ' '}
						</span>
					</div>
					{#if isMine && person.name !== ME}
						<button
							class="absolute -top-2 right-0 grid size-8 place-items-center rounded-full border border-gray-300 bg-white text-xs text-gray-700 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
							aria-label="Remove {person.name}"
							onclick={() => ((world.person = person.name), (world.window = 'remove'))}
						>
							✕
						</button>
					{/if}
				{:else}
					<button
						class="mx-auto block size-15 rounded-full border-3 border-dashed border-current text-2xl disabled:opacity-25"
						aria-label={isIn(match)
							? `Change to colour ${colour + 1}`
							: `Join with colour ${colour + 1}`}
						disabled={isFull && !isIn(match)}
						onclick={() => world.pick(colour)}
					>
						{isIn(match) || isFull ? '' : '+'}
					</button>
					<span class="mt-1 block text-sm {quiet}">{isFull ? '' : 'Free'}</span>
				{/if}
			</div>
		{/each}
	</div>
	{#if isIn(match)}<p class="mt-2 text-sm {quiet}">Tap a free seat to change your colour.</p>{/if}

	<p class="mt-6 text-sm">
		<b class="block text-base">
			{titleOf(match)}{match.kind === 'survival' ? `, ${livesName(match.lives)}` : ''}
		</b>
		{match.symbols}, {marksName(match)}<br />{timeName(match.seconds)} per Turn, up to {mostPlayers(
			match
		)} players
	</p>
	<div
		class="sticky bottom-0 z-20 -mx-4 mt-auto bg-linear-to-t from-yellow-50 from-80% p-4 pt-8 dark:from-gray-900"
	>
		<InviteActions {match} />
	</div>
</main>
