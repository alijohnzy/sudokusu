<!--
@component
What stands below the board while it shows earlier moments of a Match: the Recap, which plays by itself,
or a slider to look at one Turn after the other.
-->
<script lang="ts">
	import type { MatchGame } from '../ts/matchGame.svelte.ts';
	import { countName, leftName } from '../utils/matchWords.ts';
	import Face from './Face.svelte';

	let { game }: { game: MatchGame } = $props();

	const { film, players, me, clock } = $derived(game);
	const at = $derived(film.at ?? film.end);

	const title = $derived.by(() => {
		if (game.isRecap) {
			const turns = countName(film.turnsBetween(film.from!, film.end), 'Turn');
			return `While you were away: ${turns}`;
		}
		return at ? `Turn ${film.turnOf(at)} of ${film.turnOf(film.end)}` : 'The start';
	});

	/** What each player has done so far in the Recap, in the order in which they first did something */
	const gains = $derived.by(() => {
		if (!game.isRecap) return [];
		const before = film.moments[film.from!].game;
		const steps = film.moments.slice(film.from! + 1, at + 1).map(({ last }) => last!);
		return [...new Set(steps.map(({ player }) => player))].map((player) => {
			const theirs = steps.filter((step) => step.player === player);
			const now = theirs.at(-1)!.standing;
			const points = now.score - before.players[player].score;
			const hasPlayed = theirs.some(({ type }) => type === 'number');
			return {
				player,
				points: hasPlayed ? `${points < 0 ? '−' : '+'}${Math.abs(points)}` : '',
				words: [
					theirs.some(({ type }) => type === 'marks') && 'marks',
					now.out ? (now.out.why === 'left' ? 'left' : 'out') : now.missedLast && 'missed 1'
				]
					.filter(Boolean)
					.join(', ')
			};
		});
	});

	const button =
		'min-h-11 rounded-lg border border-gray-300 bg-white px-4 dark:border-gray-600 dark:bg-gray-800';
	const blue = 'min-h-11 rounded-lg bg-blue-600 px-4 font-bold text-white hover:bg-blue-700';
</script>

<section class="mt-4 text-center" aria-label={game.isRecap ? 'Recap' : 'Earlier Turns'}>
	<h2 class="font-bold">{title}</h2>
	{#if game.isMyTurn}
		<p class="font-bold text-blue-700 dark:text-blue-300">
			Your Turn is running{clock.left === null ? '' : `: ${leftName(clock.left)}`}
		</p>
	{/if}

	{#if film.isPlaying}
		<div class="mt-3 h-1.5 overflow-hidden rounded-full bg-gray-300 dark:bg-gray-700">
			<div
				class="bar h-full origin-left bg-blue-600"
				style:transform="scaleX({film.end > film.from!
					? (at - film.from!) / (film.end - film.from!)
					: 1})"
				style:--pace="{film.pace}ms"
			></div>
		</div>
		<ul class="my-3 flex min-h-8 flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm">
			{#each gains as { player, points, words } (player)}
				<li class="flex items-center gap-1.5">
					<Face player={players[player]} isMe={player === me} size={26} />
					<span class="sr-only">{game.nameOf(player)}:</span>
					<b class="tabular-nums">{points}</b>
					{words}
				</li>
			{/each}
		</ul>
		<!-- Any tap ends the film, see RunningMatch.svelte -->
		<button class={button}>Skip</button>
	{:else}
		<input
			class="mt-2 h-10 w-full accent-blue-600"
			type="range"
			min="0"
			max={film.end}
			value={at}
			aria-label="Turn"
			aria-valuetext={title}
			oninput={({ currentTarget }) => film.show(currentTarget.valueAsNumber)}
		/>
		<div class="mt-1 flex justify-center gap-2">
			<button
				class="{button} text-2xl leading-none"
				aria-label="One back"
				disabled={!at}
				onclick={() => film.show(at - 1)}
			>
				‹
			</button>
			<button
				class="{button} text-2xl leading-none"
				aria-label="One on"
				disabled={at === film.end}
				onclick={() => film.show(at + 1)}
			>
				›
			</button>
			<button class={button} onclick={() => game.playFrom(at === film.end ? 0 : at)}>Play</button>
			<button class={blue} onclick={film.stop}>
				{game.isOver ? 'Close' : 'Back to now'}
			</button>
		</div>
	{/if}
</section>

<style>
	button:disabled {
		opacity: 0.4;
	}
	@media (prefers-reduced-motion: no-preference) {
		.bar {
			transition: transform var(--pace) linear;
		}
	}
</style>
