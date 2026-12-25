<!-- A: a letter. Who invites, what is played, who is in, one line each. Looks like the page of a Level. -->
<script lang="ts">
	import { flip } from 'svelte/animate';
	import Logo from '../components/Logo.svelte';
	import { moveTime, rise } from '../utils/motion';
	import Face from './Face.svelte';
	import InviteActions from './InviteActions.svelte';
	import IPhoneHint from './IPhoneHint.svelte';
	import { card, outlined, quiet, wide } from './styles';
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
	const me = $derived(match.people.find(({ name }) => name === ME));
	const takenBy = (colour: number) => match.people.find((person) => person.colour === colour);
	const facts = $derived(
		[
			match.kind === 'survival' && livesName(match.lives),
			match.symbols,
			marksName(match),
			`${timeName(match.seconds)} per Turn`
		].filter(Boolean)
	);
</script>

<main class="p-4 text-center dark:text-white">
	<Logo />
	<h1 class="mt-6 text-3xl font-bold">
		{isMine
			? 'Your Match'
			: match.askedBy
				? `${match.askedBy} wants to play again`
				: isIn(match)
					? 'You are in'
					: `${match.creator} invites you`}
	</h1>
	{#if !isMine && !isIn(match)}<p class="mt-2 {quiet}">
			Take turns with the others on one sudoku board.
		</p>{/if}
	<div class="mt-3">
		<b>{titleOf(match)}</b>
		<p class="text-sm {quiet}">{facts.join(' · ')}</p>
	</div>

	<IPhoneHint {match} />

	{#if isMine}
		<section class="{card} mt-6 flex items-center gap-3 p-3 text-left">
			<div class="flex-1">
				<h2 class="text-xs {quiet}">Code</h2>
				<button
					class="text-2xl font-bold tracking-widest"
					aria-label="Copy {match.code}"
					onclick={() => world.share('code')}
				>
					{match.code}
				</button>
				<p class="text-xs {quiet}">Works until you start, for 7 days at most.</p>
			</div>
			{#if match.people.length > 1}<button
					class="rounded-lg px-4 py-3 {outlined}"
					onclick={() => world.share('link')}
				>
					Send the link
				</button>{/if}
		</section>
	{/if}

	<section class="mt-6 text-left" aria-labelledby="players">
		<div class="flex items-baseline justify-between">
			<h2 id="players" class="text-lg font-bold">Players</h2>
			<p class="text-sm {quiet}">{match.people.length} of {mostPlayers(match)}</p>
		</div>
		<ul class="{card} mt-2 divide-y divide-gray-200 px-3 dark:divide-gray-700">
			{#each match.people as person (person.name)}
				<li
					class="flex min-h-12 items-center gap-3"
					animate:flip={{ duration: moveTime(300) }}
					in:rise
				>
					<span class={isQuick(match) && !person.isHere ? 'opacity-40' : ''}>
						<Face {person} size={30} />
					</span>
					<span class="min-w-0 flex-1 truncate font-bold">
						{person.name === ME ? (world.nickname ?? ME) : person.name}
					</span>
					{#if isQuick(match) && !person.isHere}<span
							class="text-sm font-bold text-red-600 dark:text-red-400"
						>
							Not here
						</span>
					{:else if person.name === match.creator}<span class="text-sm {quiet}">
							{isMine ? 'You' : 'Starts the Match'}
						</span>
					{:else if person.name === ME}<span class="text-sm {quiet}">You</span>{/if}
					{#if isMine && person.name !== ME}
						<button
							class="-mr-2 size-11 text-lg {quiet}"
							aria-label="Remove {person.name}"
							onclick={() => ((world.person = person.name), (world.window = 'remove'))}
						>
							✕
						</button>
					{/if}
				</li>
			{/each}
		</ul>
	</section>

	{#if me}
		<section class="mt-6 text-left">
			<h2 class="text-lg font-bold">Your colour</h2>
			<div class="mt-2 grid grid-cols-8 gap-1">
				{#each { length: 8 }, colour (colour)}
					{@const owner = takenBy(colour)}
					<button
						class="grid aspect-square place-items-center rounded-lg border-2 {owner === me
							? 'border-current'
							: 'border-transparent'}"
						style:color="var(--p{colour})"
						aria-label="Colour {colour + 1}{owner ? `, ${owner.name}` : ''}"
						aria-pressed={owner === me}
						disabled={!!owner && owner !== me}
						onclick={() => world.pick(colour)}
					>
						{#if owner && owner !== me}<span class="opacity-35">
								<Face person={owner} size={28} />
							</span>
						{:else}<span class="size-7 rounded-lg bg-current"></span>{/if}
					</button>
				{/each}
			</div>
		</section>
	{/if}

	<div
		class="sticky bottom-0 z-20 -mx-4 mt-2 bg-linear-to-t from-yellow-50 from-80% p-4 pt-8 dark:from-gray-900"
	>
		<InviteActions {match} />
	</div>
	<div class="flex flex-col gap-3">
		{#if me}<button
				class="{wide} {outlined}"
				onclick={() => (isMine ? (world.window = 'leave') : world.leave())}
			>
				Leave the Match
			</button>{/if}
		<button class="{wide} {outlined}" onclick={() => world.go('start')}>Home</button>
	</div>
</main>
