<script lang="ts">
	import Logo from '../components/Logo.svelte';
	import Faces from './Faces.svelte';
	import { blue, outlined, quiet, wide } from './styles';
	import { list, ME, titleOf, world, type Match } from './world.svelte.ts';

	let { match }: { match: Match } = $props();
	const [title, text] = $derived(
		match.removed.includes(ME)
			? ['You cannot join this Match', `${match.creator} took you out of it.`]
			: match.state === 'closed'
				? ['This Invite is closed', 'Nobody started the Match in time.']
				: match.state === 'open'
					? ['This Match is full', 'If somebody leaves before it starts, you can still join here.']
					: [
							'This Match has started',
							`${list(match.people.map(({ name }) => name))} are playing already.`
						]
	);
</script>

<main class="p-4 text-center dark:text-white">
	<Logo />
	<div class="mt-12 flex justify-center opacity-60">
		<Faces people={match.people} most={4} size={44} />
	</div>
	<h1 class="mt-4 text-3xl font-bold">{title}</h1>
	<p class="mt-2 {quiet}">{text}</p>
	<p class="mt-6">Make your own {titleOf(match)}, and invite {match.creator}.</p>
	<div class="mt-4 space-y-3">
		<button class="{wide} {blue} font-bold" onclick={() => world.newMatch()}>New Match</button>
		<button class="{wide} {outlined}" onclick={() => world.go('start')}>Home</button>
	</div>
</main>
