<!-- C: already the page of the Match: the line of players, the empty board, and the buttons where the number pad will be. -->
<script lang="ts">
	import { flip } from 'svelte/animate';
	import { moveTime, rise } from '../utils/motion';
	import Face from './Face.svelte';
	import InviteActions from './InviteActions.svelte';
	import IPhoneHint from './IPhoneHint.svelte';
	import { quiet } from './styles';
	import {
		firstName,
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
	const free = $derived(mostPlayers(match) - match.people.length);
	const [width, height] = $derived({ 6: [3, 2], 8: [4, 2], 9: [3, 3] }[match.size]);
	let person = $state<string | null>(null);
	const chosen = $derived(match.people.find(({ name }) => name === person));
	const isTaken = (colour: number) => match.people.some((p) => p.colour === colour);
</script>

<main class="flex min-h-full flex-col p-3 dark:text-white">
	<div class="flex items-center">
		<button
			class="-ml-2 size-11 text-2xl"
			aria-label="Back to the start page"
			onclick={() => world.go('start')}
		>
			‹
		</button>
		<h1 class="flex-1 text-center font-bold">{titleOf(match)}</h1>
		<button
			class="min-w-11 text-sm underline"
			style:visibility={me ? '' : 'hidden'}
			onclick={() => (isMine ? (world.window = 'leave') : world.leave())}
		>
			Leave
		</button>
	</div>

	<div class="flex h-16 items-stretch gap-0.5" role="group" aria-label="Players">
		{#each match.people as p (p.name)}
			<button
				class="grid min-w-0 flex-1 content-center justify-items-center rounded-lg text-xs font-bold {person ===
				p.name
					? 'bg-gray-200 dark:bg-gray-700'
					: ''} {isQuick(match) && !p.isHere ? 'opacity-40' : ''}"
				aria-pressed={person === p.name}
				animate:flip={{ duration: moveTime(300) }}
				in:rise
				onclick={() => (person = person === p.name ? null : p.name)}
			>
				<Face person={p} size={30} />
				<span class="w-full truncate">
					{isQuick(match) && !p.isHere ? 'Away' : p.name === ME ? 'You' : p.name.split(' ')[0]}
				</span>
			</button>
		{/each}
		{#if free}
			<div
				class="grid min-w-0 content-center justify-items-center px-1 text-xs {quiet}"
				style:flex={match.people.length < 5 ? 1 : 'none'}
			>
				<span
					class="grid size-7.5 place-items-center rounded-full border-2 border-dashed border-current font-bold"
				>
					{free}
				</span>free
			</div>
		{/if}
	</div>
	<div class="flex min-h-10 items-center text-sm">
		{#if chosen === me && me}
			<span class="mr-2 flex-none">Your colour</span>
			<span class="flex flex-1 justify-between">
				{#each { length: 8 }, colour (colour)}
					<button
						class="grid size-8 place-items-center"
						aria-label="Colour {colour + 1}"
						disabled={isTaken(colour) && me.colour !== colour}
						onclick={() => world.pick(colour)}
					>
						<span
							class="size-6 rounded-md {me.colour === colour
								? 'outline-2 outline-offset-2'
								: isTaken(colour)
									? 'opacity-20'
									: ''}"
							style="background:var(--p{colour})"
						></span>
					</button>
				{/each}
			</span>
		{:else if chosen}
			<span class="flex-1">
				{chosen.name}{chosen.name === match.creator ? ' made this Match' : ' has joined'}{isQuick(
					match
				) && !chosen.isHere
					? ', but is not here'
					: ''}
			</span>
			{#if isMine}<button
					class="rounded-lg border border-current px-3 py-1"
					onclick={() => ((world.person = chosen.name), (world.window = 'remove'))}
				>
					Remove
				</button>{/if}
		{:else if me}<span class={quiet}>Tap yourself to change your colour.</span>{/if}
	</div>

	<div class="relative mx-auto w-full max-w-[500px]">
		<div
			class="grid overflow-hidden rounded-md border border-gray-500 dark:border-gray-600"
			style:grid-template-columns="repeat({match.size}, 1fr)"
			aria-hidden="true"
		>
			{#each { length: match.size ** 2 }, i (i)}
				{@const x = (i % match.size) + 1}
				{@const y = Math.floor(i / match.size) + 1}
				<span
					class="aspect-square border border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-800 {x %
						width ===
						0 && x < match.size
						? 'border-r-3 border-r-black dark:border-r-yellow-800'
						: ''} {y % height === 0 && y < match.size
						? 'border-b-3 border-b-black dark:border-b-yellow-800'
						: ''}"
				></span>
			{/each}
		</div>
		<div class="absolute inset-0 grid place-content-center p-5 text-center">
			{#if world.countdown}
				{#key world.countdown}<b class="text-8xl" in:rise>{world.countdown}</b>{/key}
				<span class="font-bold">{firstName(match)}</span>
			{:else}
				<div
					class="rounded-xl border border-gray-300 bg-yellow-50 p-4 shadow-lg dark:border-gray-600 dark:bg-gray-900"
				>
					{#if isMine}
						<p class="text-sm {quiet}">Friends join with this code</p>
						<button
							class="text-4xl font-bold tracking-widest"
							aria-label="Copy {match.code}"
							onclick={() => world.share('code')}
						>
							{match.code}
						</button>
						{#if match.people.length > 1}<button
								class="block w-full pt-1 text-sm font-bold underline"
								onclick={() => world.share('link')}
							>
								Send the link
							</button>{/if}
					{:else}
						<p class="text-xl font-bold">
							{match.askedBy
								? `${match.askedBy} wants to play again`
								: me
									? `${match.creator} starts the Match`
									: `${match.creator} invites you`}
						</p>
						{#if !me}<p class="text-sm {quiet}">
								Take turns on this board. It fills when the Match starts.
							</p>{/if}
					{/if}
					<ul class="mt-3 border-t border-gray-300 pt-3 text-sm dark:border-gray-600">
						{#if match.kind === 'survival'}<li>{livesName(match.lives)}</li>{/if}
						<li>{match.symbols}</li>
						<li>{marksName(match)}</li>
						<li><b>{timeName(match.seconds)}</b> per Turn</li>
					</ul>
				</div>
			{/if}
		</div>
	</div>
	<IPhoneHint {match} />
	<div class="mt-4"><InviteActions {match} /></div>
</main>
