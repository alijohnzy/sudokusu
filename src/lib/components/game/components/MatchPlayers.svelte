<!--
@component
The players of a Match. Everyone keeps their place, with the player who is looking in front, and whoever
plays stands out.
-->
<script lang="ts">
	import type { Standing } from '#lib/rules/match.ts';
	import type { MatchGame } from '../ts/matchGame.svelte.ts';
	import { leftName, livesName } from '../utils/matchWords.ts';
	import Face from './Face.svelte';

	let { game }: { game: MatchGame } = $props();

	const { now, players, me, current, last, news, clock, film } = $derived(game);
	/** In a quick film there is no time for jumping. */
	const isCalm = $derived(film.isPlaying && film.pace < 400);
	const line = $derived([me, ...[...players.keys()].filter((i) => i !== me)]);
	/** Two players simply take turns, and with more of them every Round has a new order. */
	const hasRounds = $derived(game.stillIn > 2);

	const WHY = { lives: 'No Lives', missed: 'Away', left: 'Left' };

	function describe(i: number): string {
		const { score, lives, missedLast, out } = now.players[i];
		const wait = hasRounds ? now.toPlay.indexOf(i) : 0;
		return [
			game.nameOf(i),
			i === current && 'plays now',
			i === current && film.at === null && clock.left !== null && `${leftName(clock.left)} left`,
			wait > 0 && (wait === 1 ? 'plays next' : `plays in ${wait} Turns`),
			`Score ${score}`,
			out ? WHY[out.why] : lives && livesName(lives),
			!out && missedLast && 'missed the last Turn'
		]
			.filter(Boolean)
			.join(', ');
	}
	const isGood = $derived(last?.type === 'marks' || (last?.type === 'number' && last.isCorrect));
</script>

<ol class="flex h-18 gap-0.75 {game.tips.frame('players')}" aria-label="Players">
	{#each line as i (i)}
		{@const standing = now.players[i]}
		{@const hasPlayed = last?.player === i && !isCalm && news}
		{@const isCurrent = i === current}
		<li class="grid min-w-0 flex-1">
			<button
				class="player"
				class:now={isCurrent}
				class:done={hasRounds && now.played.includes(i)}
				class:out={standing.out}
				style:--by={game.colorOf(i)}
				aria-label={describe(i)}
				aria-pressed={game.person === i}
				onclick={() => (game.person = game.person === i ? null : i)}
			>
				{#key hasPlayed}
					<span class="face" class:hop={hasPlayed && isGood} class:shake={hasPlayed && !isGood}>
						<Face player={players[i]} isMe={i === me} size={28} />
					</span>
				{/key}
				<span class="name truncate">{game.nameOf(i)}</span>
				<span class="score">
					<b class="tabular-nums">{standing.score}</b>
					{@render state(standing)}
				</span>
				<span class="turn tabular-nums">
					{#if isCurrent && film.at === null}
						{clock.left === null ? '' : leftName(clock.left)}
					{:else if hasRounds && i === now.toPlay[1]}
						next
					{/if}
				</span>
				{#if isCurrent && film.at === null}
					<span class="bar"><span style:transform="scaleX({clock.part})"></span></span>
				{/if}
			</button>
		</li>
	{/each}
</ol>

{#snippet state({ out, lives, missedLast }: Standing)}
	{#if out}
		<span class="tag">{out.why === 'lives' ? 'Out' : WHY[out.why]}</span>
	{:else}
		{#if missedLast}<span class="tag">missed</span>{/if}
		{#if lives}
			<span class="tag tracking-tighter text-red-600 dark:text-red-400">{'♥'.repeat(lives)}</span>
		{/if}
	{/if}
{/snippet}

<style>
	li {
		container-type: inline-size;
	}
	.player {
		position: relative;
		display: grid;
		width: 100%;
		min-width: 0;
		align-content: center;
		align-items: center;
		justify-items: center;
		border: 2px solid transparent;
		border-radius: 0.6rem;
		line-height: 1.15;
		transition:
			background-color 160ms,
			border-color 160ms,
			opacity 160ms;
	}
	.player.now {
		border-color: var(--by);
		background: white;
	}
	:global(.dark) .player.now {
		background: var(--color-gray-800);
	}
	.score {
		display: grid;
		justify-items: center;
		line-height: 1.05;
	}
	.name,
	.turn {
		max-width: 100%;
		font-size: 0.75rem;
	}
	.now .name {
		font-weight: 700;
	}
	.tag {
		font-size: 0.625rem;
		font-weight: 600;
		white-space: nowrap;
	}
	.bar {
		position: absolute;
		inset: auto 0.4rem 0.2rem;
		height: 4px;
		overflow: hidden;
		border-radius: 2px;
		background: color-mix(in srgb, var(--by) 25%, transparent);
	}
	.bar span {
		display: block;
		height: 100%;
		background: var(--by);
		transform-origin: left;
	}

	/* How much fits depends on the number of players and on the screen */
	@container (max-width: 4.75rem) {
		.player {
			align-content: start;
			padding-top: 1px;
		}
		.name {
			display: none;
		}
		.bar {
			inset: auto 0.2rem 1px;
			height: 3px;
		}
		.face {
			zoom: 0.86;
		}
		.turn {
			font-size: 0.6875rem;
		}
	}
	@container (min-width: 4.75rem) and (max-width: 8.5rem) {
		.player {
			grid-template-columns: auto auto;
			justify-content: center;
			column-gap: 0.35rem;
		}
		.name,
		.turn {
			grid-column: 1 / -1;
		}
		.name {
			grid-row: 2;
		}
		.turn {
			min-height: 0.875rem;
		}
		b {
			font-size: 1.1rem;
		}
	}
	@container (min-width: 8.5rem) {
		.player {
			grid-template-columns: auto minmax(0, 1fr) auto;
			column-gap: 0.5rem;
			justify-items: start;
			padding: 0 0.6rem;
		}
		.face {
			grid-row: 1 / 3;
		}
		.name {
			font-size: 0.95rem;
		}
		.turn {
			grid-area: 2 / 2;
			min-height: 1rem;
			font-size: 0.875rem;
		}
		.score {
			grid-area: 1 / 3 / 3;
		}
		b {
			font-size: 1.25rem;
		}
		.tag {
			font-size: 0.75rem;
		}
	}

	.done {
		opacity: 0.55;
	}
	.out {
		opacity: 0.45;
		filter: grayscale(1);
	}
	.player[aria-pressed='true'] {
		background: color-mix(in srgb, var(--by) 26%, transparent);
	}

	@media (prefers-reduced-motion: no-preference) {
		.hop {
			animation: hop 480ms ease-out;
		}
		.shake {
			animation: shake 460ms ease-out;
		}
	}
	@keyframes hop {
		30% {
			transform: translateY(-7px) scale(1.05);
		}
		62% {
			transform: none;
		}
		80% {
			transform: translateY(-2px);
		}
	}
	@keyframes shake {
		20% {
			transform: translateX(-8px);
		}
		45% {
			transform: translateX(6px);
		}
		70% {
			transform: translateX(-4px);
		}
		88% {
			transform: translateX(2px);
		}
	}
</style>
