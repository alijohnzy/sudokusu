<!-- Stands in for the page of a running Match, which is a prototype of its own -->
<script lang="ts">
	import Faces from './Faces.svelte';
	import { ME, news, titleOf, world, type Match } from './world.svelte.ts';

	let { match }: { match: Match } = $props();
	const button = 'w-full rounded-lg bg-yellow-300 px-4 py-3 font-bold text-indigo-950';
</script>

<main class="flex min-h-full flex-col p-4 dark:text-white">
	<div class="flex items-center">
		<button
			class="-ml-2 size-11 text-2xl"
			aria-label="Back to the start page"
			onclick={() => world.go('start')}
		>
			‹
		</button>
		<h1 class="flex-1 pr-9 text-center font-bold">{titleOf(match)}</h1>
	</div>
	<div class="mt-4 flex justify-center"><Faces people={match.people} most={8} size={40} /></div>
	<div class="my-auto space-y-4 rounded-xl bg-indigo-950 p-5 text-center text-indigo-100">
		<p>
			{match.state === 'finished'
				? 'Here the Recap plays and leads to the final ranking. Then the Match leaves the start page.'
				: match.news
					? `Here the Recap shows ${news(match.news)}, and then the board waits for you.`
					: 'Here the Match begins.'}
			The board is in the last prototype.
		</p>
		{#if match.state === 'finished'}
			<button class={button} onclick={() => (world.refuse(match), world.go('start'))}>
				I have seen it
			</button>
		{:else if match.turn === ME}
			<button class={button} onclick={() => world.play()}>Take my Turn and go back</button>
		{:else}
			<button class={button} onclick={() => ((match.news = 0), world.go('start'))}>
				Back to the start page
			</button>
		{/if}
	</div>
</main>
