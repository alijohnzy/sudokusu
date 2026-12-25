<!--
@component
The players of a Match in the order of their Turns. Whoever plays is in front, then come the others of
this Round. After the sign for a new order stand those who have played, and those who are out. At the
end it is the final ranking.
-->
<script lang="ts">
	import { placesIn, type Standing } from '#lib/rules/match.ts';
	import type { MatchGame } from '../ts/matchGame.svelte.ts';
	import { leftName, livesName } from '../utils/matchWords.ts';
	import { glide } from '../utils/motion';
	import Face from './Face.svelte';

	let { game }: { game: MatchGame } = $props();

	const { now, players, me, current, last, news, clock, film } = $derived(game);
	/** In a quick film there is no time for jumping. */
	const isCalm = $derived(film.isPlaying && film.pace < 400);
	const NEW_ORDER = -1;
	const isFew = $derived(players.length <= 4);
	const line = $derived.by(() => {
		const all = [...players.keys()];
		if (current !== null) {
			const out = all.filter((i) => now.players[i].out);
			return [...now.toPlay, NEW_ORDER, ...now.played, ...out];
		}
		const places = placesIn(now);
		return all.sort((a, b) => places[a] - places[b]);
	});

	const WHY = { lives: 'No Lives', missed: 'Away', left: 'Left' };

	function describe(i: number): string {
		const { score, lives, missedLast, out } = now.players[i];
		return [
			game.nameOf(i),
			i === current && 'plays now',
			i === current && film.at === null && clock.left !== null && `${leftName(clock.left)} left`,
			`Score ${score}`,
			out ? WHY[out.why] : lives && livesName(lives),
			!out && missedLast && 'missed the last Turn'
		]
			.filter(Boolean)
			.join(', ');
	}
	const isGood = $derived(last?.type === 'marks' || (last?.type === 'number' && last.isCorrect));
</script>

<ol class="flex h-18 items-stretch gap-0.75" class:few={isFew} aria-label="Players">
	{#each line as i (i)}
		<li
			class="grid {i === current ? 'front min-w-0 flex-1' : 'flex-none'}"
			animate:glide={{ longest: film.isPlaying ? film.pace : undefined }}
		>
			{#if i === NEW_ORDER}
				<svg
					class="w-4 self-center text-gray-500 dark:text-gray-400"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2.5"
					stroke-linecap="round"
					stroke-linejoin="round"
					role="img"
					aria-label="Then a new order"
				>
					<path d="M2 6h4c6 0 6 12 12 12h3M2 18h4c6 0 6-12 12-12h3M18 3l3 3-3 3M18 15l3 3-3 3" />
				</svg>
			{:else}
				{@const standing = now.players[i]}
				{@const hasPlayed = last?.player === i && !isCalm && news}
				<button
					class="player"
					class:now={i === current}
					class:earlier={film.at !== null}
					class:done={now.played.includes(i)}
					class:out={standing.out}
					style:--by={game.colorOf(i)}
					aria-label={describe(i)}
					aria-pressed={game.person === i}
					onclick={() => (game.person = game.person === i ? null : i)}
				>
					{#key hasPlayed}
						<span class="face" class:hop={hasPlayed && isGood} class:shake={hasPlayed && !isGood}>
							<Face
								player={players[i]}
								isMe={i === me}
								size={i === current && players.length < 7 ? 34 : 28}
							/>
						</span>
					{/key}
					<span class="name truncate">{game.nameOf(i)}</span>
					{#if i === current && film.at === null}
						<span class="time tabular-nums">{clock.left === null ? '' : leftName(clock.left)}</span>
					{/if}
					<span class="score">
						<b class="tabular-nums">{standing.score}</b>
						{@render state(standing)}
					</span>
					{#if i === current && film.at === null}
						<span class="bar"><span style:transform="scaleX({clock.part})"></span></span>
					{/if}
				</button>
			{/if}
		</li>
	{/each}
</ol>

{#snippet state({ out, lives, missedLast }: Standing)}
	{#if out}
		<span class="tag">{isFew || out.why !== 'lives' ? WHY[out.why] : 'Out'}</span>
	{:else}
		{#if missedLast}<span class="tag missed">{isFew ? 'missed 1' : 'missed'}</span>{/if}
		{#if lives}
			<span class="tag tracking-tighter text-red-600 dark:text-red-400">{'♥'.repeat(lives)}</span>
		{/if}
	{/if}
{/snippet}

<style>
	.player {
		display: grid;
		width: 2rem;
		align-content: start;
		justify-items: center;
		padding-top: 0.2rem;
		border-radius: 0.6rem;
		line-height: 1.15;
	}
	.few .player {
		width: 3.875rem;
	}
	.name,
	.tag {
		max-width: 100%;
		font-size: 0.75rem;
	}
	.tag {
		font-weight: 600;
		white-space: nowrap;
	}
	ol:not(.few) .player:not(.now) .tag {
		font-size: 0.625rem;
	}
	.player:not(.now) .name {
		display: none;
	}
	.few .player:not(.now) .name {
		display: block;
	}
	.score {
		display: grid;
		justify-items: center;
		line-height: 1.05;
	}
	.few .score {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		column-gap: 0.2rem;
	}

	.player.now {
		width: 100%;
		grid-template-columns: auto minmax(0, 1fr) auto;
		column-gap: 0.4rem;
		align-items: center;
		justify-items: start;
		align-content: center;
		padding: 0.2rem 0.5rem;
		border: 2px solid var(--by);
		background: white;
	}
	:global(.dark) .player.now {
		background: var(--color-gray-800);
	}
	.now .face {
		grid-row: 1 / 3;
	}
	.now .name {
		font-size: 0.95rem;
		font-weight: 700;
	}
	/* There is no time in a film */
	.now.earlier .name {
		grid-row: 1 / 3;
	}
	.now .time {
		grid-area: 2 / 2;
		font-size: 0.875rem;
	}
	.now .score {
		display: grid;
		grid-area: 1 / 3 / 3;
	}
	.now b {
		font-size: 1.25rem;
	}
	.bar {
		grid-column: 1 / -1;
		width: 100%;
		height: 4px;
		margin-top: 0.15rem;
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

	.front {
		container-type: inline-size;
	}
	/* With 7 or 8 players on a phone, the time goes below the Score */
	@container (max-width: 8rem) {
		.now .name,
		.now .missed {
			display: none;
		}
		.player.now {
			grid-template-columns: auto minmax(0, 1fr);
			column-gap: 0.2rem;
			padding: 0.15rem 0.25rem;
		}
		.now .face {
			grid-row: 1;
		}
		.now .score {
			grid-area: 1 / 2;
			justify-self: center;
		}
		.now b {
			font-size: 1rem;
		}
		.now .tag {
			font-size: 0.625rem;
		}
		.now .time {
			grid-area: 2 / 1 / 3 / 3;
			justify-self: center;
			font-size: 0.8rem;
			white-space: nowrap;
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
