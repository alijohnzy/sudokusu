<!--
PROTOTYPE, never merge. The questions: where do Matches live on the start page, and what do creating one and
waiting for it look like? Three versions of each page, free to combine, in about 20 situations.
-->
<script lang="ts">
	import { fade } from 'svelte/transition';
	import { fadeTime, rise } from '../utils/motion';
	import Controls from './Controls.svelte';
	import CreateA from './CreateA.svelte';
	import CreateB from './CreateB.svelte';
	import CreateC from './CreateC.svelte';
	import InviteA from './InviteA.svelte';
	import InviteB from './InviteB.svelte';
	import InviteC from './InviteC.svelte';
	import MatchesPage from './MatchesPage.svelte';
	import MatchPage from './MatchPage.svelte';
	import StartPage from './StartPage.svelte';
	import TooLate from './TooLate.svelte';
	import Windows from './Windows.svelte';
	import { firstName, isIn, ME, mostPlayers, world } from './world.svelte.ts';

	const creates = { A: CreateA, B: CreateB, C: CreateC };
	const invites = { A: InviteA, B: InviteB, C: InviteC };
	const Create = $derived(creates[world.look.create]);
	const Invite = $derived(invites[world.look.invite]);
	const match = $derived(world.current);
	const isTooLate = $derived(
		!!match &&
			!isIn(match) &&
			(match.state !== 'open' ||
				match.removed.includes(ME) ||
				match.people.length >= mostPlayers(match))
	);
	let width = $state(390);
</script>

<div class="all">
	<div
		class="phone bg-yellow-50 dark:bg-gray-900"
		style:--width="{width}px"
		style:view-transition-name={world.page === 'start' ? null : 'game'}
	>
		<div id="scroller" class="scroller">
			{#if world.page === 'start'}<StartPage />
			{:else if world.page === 'matches'}<MatchesPage />
			{:else if world.page === 'create'}<Create />
			{:else if match && world.page === 'invite'}
				{#if isTooLate}<TooLate {match} />{:else}<Invite {match} />{/if}
			{:else if match}<MatchPage {match} />{/if}
		</div>

		{#if world.countdown && world.look.invite !== 'C'}
			<div
				class="absolute inset-0 z-40 grid place-content-center bg-yellow-50/95 text-center dark:bg-gray-900/95 dark:text-white"
				transition:fade={{ duration: fadeTime(150) }}
			>
				{#key world.countdown}<b class="text-9xl" in:rise>{world.countdown}</b>{/key}
				<span class="text-lg font-bold">{match && firstName(match)}</span>
			</div>
		{/if}
		<Windows />
		{#if world.note}
			<p class="note" role="status" transition:rise>{world.note}</p>
		{/if}
	</div>
	<Controls bind:width />
</div>

<style>
	.phone {
		position: relative;
		/* Keeps windows inside */
		transform: translateZ(0);
		overflow: hidden;
		height: 100dvh;
	}
	.scroller {
		height: 100%;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.note {
		position: absolute;
		inset: 0.75rem 0.75rem auto;
		z-index: 60;
		border-radius: 0.75rem;
		background: #1e1b4b;
		color: #e0e7ff;
		padding: 0.75rem 1rem;
		font-size: 0.875rem;
	}
	@media (max-width: 859px) {
		.phone {
			height: calc(100dvh - 44px);
		}
	}
	@media (min-width: 860px) {
		.all {
			display: flex;
			gap: 3rem;
			justify-content: center;
			padding: 1.5rem;
		}
		.phone {
			flex: none;
			width: var(--width);
			height: min(844px, 100dvh - 3rem);
			border-radius: 1.5rem;
			box-shadow:
				0 0 0 8px #1f2937,
				0 10px 40px rgb(0 0 0 / 0.3);
		}
	}
</style>
