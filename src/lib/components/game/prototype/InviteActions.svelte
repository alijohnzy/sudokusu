<!-- What the player can do now. One blue button at most, always in reach at the bottom. -->
<script lang="ts">
	import { blue, outlined, quiet, wide } from './styles';
	import { isIn, isQuick, ME, world, type Match } from './world.svelte.ts';

	let { match }: { match: Match } = $props();
	const isMine = $derived(match.creator === ME);
	const count = $derived(match.people.length);
</script>

{#if isMine}
	{#if count > 1}
		<button class="{wide} {blue} text-lg font-bold" onclick={() => world.start()}>
			Start with {count} players
		</button>
		<p class="mt-2 text-center text-sm {quiet}">Nobody can join after that.</p>
	{:else}
		<button class="{wide} {blue} text-lg font-bold" onclick={() => world.share('link')}>
			Send the link
		</button>
		<p class="mt-2 text-center text-sm {quiet}">You can start as soon as somebody has joined.</p>
	{/if}
{:else if isIn(match)}
	<p class="{wide} {outlined} text-center font-bold" role="status">
		<span
			class="mr-2 inline-block size-2.5 rounded-full bg-green-600 motion-safe:animate-pulse dark:bg-green-400"
		></span>Waiting for {match.creator} to start
	</p>
	<p class="mt-2 text-center text-sm {quiet}">
		{isQuick(match)
			? 'Keep this page open. Only those who are here can play.'
			: 'You can close this page. The start page leads back to it.'}
	</p>
{:else}
	<button class="{wide} {blue} text-lg font-bold" onclick={() => world.join()}>Join</button>
	<p class="mt-2 text-center text-sm {quiet}">
		{world.isSignedIn
			? isQuick(match)
				? `Stay here until ${match.creator} starts.`
				: `${match.creator} starts the Match.`
			: 'You sign in with Google and pick a Nickname.'}
	</p>
{/if}
