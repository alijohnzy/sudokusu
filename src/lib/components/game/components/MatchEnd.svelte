<!--
@component
The end of a Match: who won, the final ranking, and the way to the next one.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { placesIn, type Standing } from '#lib/rules/match.ts';
	import type { MatchGame } from '../ts/matchGame.svelte.ts';
	import { endName, headToHeadName, livesName } from '../utils/matchWords.ts';
	import { ordinal } from '../utils/ordinal.ts';
	import { travel } from '../utils/travel';
	import { Wish } from '../utils/wish.svelte.ts';
	import Confetti from './Confetti.svelte';
	import Face from './Face.svelte';
	import PlayAgain from './PlayAgain.svelte';
	import PlayerBadge from './PlayerBadge.svelte';
	import ProgressNews from './ProgressNews.svelte';
	import WishWindow from './WishWindow.svelte';

	let { game }: { game: MatchGame } = $props();

	const { match, now, players, me, next } = $derived(game);
	const winners = $derived(now.winners ?? []);
	const ranking = $derived.by(() => {
		const places = placesIn(now);
		return [...players.keys()]
			.map((player) => ({ player, place: places[player] }))
			.sort((a, b) => a.place - b.place);
	});

	/** Why it is over before the board is full */
	const why = $derived.by(() => {
		if (!winners.length) return 'Everybody stopped playing.';
		return now.cells.every(Boolean) ? '' : 'Everyone else is out.';
	});

	const WHY = { lives: 'No Lives left', missed: 'Stopped playing', left: 'Left' };
	const describe = ({ out }: Standing) => (out ? `${WHY[out.why]}, Turn ${out.turn}` : '');

	/** With two players, there is room for the Head-to-Head. */
	const other = $derived(game.isDuel ? 1 - me : null);
	const headToHead = $derived(other === null ? null : game.headToHead(other));

	const open = (code: string) => travel(`/match/${code}`);
	// Somebody can have hidden their name since the start
	const wish = untrack(() => new Wish(match.account, () => match.playAgain(open)));

	const wide = 'w-full rounded-lg px-6 py-3 disabled:opacity-60';
	const blue = `${wide} bg-blue-600 font-bold text-white hover:bg-blue-700`;
	const outlined = `${wide} border border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-800`;
</script>

<section class="mt-4 text-center" aria-label="Final ranking">
	{#if game.isNewEnd && winners.length}
		<Confetti colours={winners.map(game.colorOf)} isBig={winners.includes(me)} />
	{/if}
	<h2 class="text-2xl font-bold wrap-anywhere">{endName(winners.map(game.nameOf))}</h2>
	{#if why}<p class="text-gray-600 dark:text-gray-400">{why}</p>{/if}

	<div class="mt-4 space-y-3">
		{#if next?.isIn}
			<p class="font-bold">You are in the next Match.</p>
			<button class={blue} onclick={() => open(next.code)}>Go to the next Match</button>
		{:else if next?.isOpen && next.isAsked}
			<PlayAgain by={next.by} isBusy={match.isBusy} onJoin={wish.make} onRefuse={match.sayNo} />
		{:else if !next || next.isOpen}
			<button class={blue} disabled={match.isBusy} onclick={wish.make}>Play again</button>
		{:else}
			<button class={blue} onclick={() => travel('/match/new')}>New Match</button>
		{/if}
	</div>

	<ol class="mt-5 space-y-1 text-left">
		{#each ranking as { player, place } (player)}
			{@const standing = now.players[player]}
			<li>
				<button
					class="row"
					class:mine={player === me}
					style:--by={game.colorOf(player)}
					aria-pressed={game.person === player}
					onclick={() => (game.person = game.person === player ? null : player)}
				>
					<span class="w-5 flex-none text-center font-bold" aria-hidden="true">{place}</span>
					<Face player={players[player]} isMe={player === me} size={28} />
					<span class="min-w-0 flex-1 leading-tight">
						<span class="sr-only">{ordinal(place)}:</span>
						<span class="flex items-center gap-1.5">
							<b class="truncate">{game.nameOf(player)}</b>
							<PlayerBadge level={players[player].playerLevel} />
						</span>
						{#if standing.out}
							<span class="block text-xs text-gray-600 dark:text-gray-400">
								{describe(standing)}
							</span>
						{/if}
					</span>
					<span class="text-right text-xs leading-tight text-gray-600 dark:text-gray-400">
						{#if standing.lives && !standing.out}
							<span class="block text-red-600 dark:text-red-400" aria-hidden="true">
								{'♥'.repeat(standing.lives)}
							</span>
							<span class="sr-only">{livesName(standing.lives)},</span>
						{/if}
						{#if standing.biggestCombo}Combo {standing.biggestCombo}{/if}
					</span>
					<span class="sr-only">Score</span>
					<b class="w-8 text-right text-lg tabular-nums">{standing.score}</b>
				</button>
			</li>
		{/each}
	</ol>

	{#if other !== null}
		<!-- It comes a moment later, and nothing moves then -->
		<p class="mt-4 min-h-6 font-bold wrap-anywhere">
			{headToHead && headToHeadName(headToHead, game.nameOf(other))}
		</p>
	{/if}

	<button class="{outlined} mt-5" onclick={game.watchAll}>Watch the whole Match</button>
</section>

<WishWindow {wish} />
<ProgressNews />

<style>
	.row {
		display: flex;
		width: 100%;
		min-height: 2.75rem;
		align-items: center;
		gap: 0.6rem;
		padding: 0.25rem 0.6rem;
		border-radius: 0.6rem;
		text-align: left;
	}
	.mine {
		background: white;
	}
	:global(.dark) .mine {
		background: var(--color-gray-800);
	}
	.row[aria-pressed='true'] {
		background: color-mix(in srgb, var(--by) 26%, transparent);
	}
</style>
