<!--
@component
One line below the players: what happened last, what the player has just asked for with a tap, or a tip.
-->
<script lang="ts">
	import { notifications } from '#lib/notifications.svelte.ts';
	import type { Standing } from '#lib/rules/match.ts';
	import { isQuick } from '#lib/rules/matchSettings.ts';
	import type { MatchGame } from '../ts/matchGame.svelte.ts';
	import { endName, headToHeadName, momentName } from '../utils/matchWords.ts';
	import MatchTip from './MatchTip.svelte';
	import Sign from './Sign.svelte';
	import TellMe from './TellMe.svelte';

	/** The news of the own move comes first, in milliseconds */
	const TIME_TO_READ = 4000;

	let { game, onExplain }: { game: MatchGame; onExplain: () => void } = $props();

	const { match, settings, now, me, mine, current, last, person, asked, clock, film } =
		$derived(game);
	const { symbols } = $derived(settings);
	const tip = $derived(game.tips.shown);
	const filledBy = $derived(asked === null ? null : now.filledBy[asked]);
	/** Open Pencil Marks */
	const marks = $derived(asked === null ? [] : now.marks[asked]);
	/** What is going on now has no place in a film. */
	const isNow = $derived(film.at === null && !game.isWaiting);
	const isMyTurn = $derived(game.isMyTurn && isNow);
	const turn = $derived(asked === null ? null : film.turnOfCell(asked));

	/** Whether the player has just played and waits for the others, for hours or days */
	const waitsLong = $derived(
		!isQuick(settings) && game.isNow && game.isPlaying && !game.isMyTurn && last?.player === me
	);
	$effect(() => {
		if (waitsLong) return notifications?.follow();
	});
	/** The last Step that the player had time to read about */
	let readStep = $state(-1);
	$effect(() => {
		const { steps } = game;
		const timer = setTimeout(() => (readStep = steps), TIME_TO_READ);
		return () => clearTimeout(timer);
	});
	/** The Step after which the player said yes */
	let askedStep = $state(-1);
	const isOffering = $derived.by(() => {
		if (!waitsLong || !notifications || readStep !== game.steps || !match.isReachable) return false;
		if (tip || person !== null || filledBy !== null || marks.length) return false;
		return notifications.isOffered || (notifications.isNew && askedStep === game.steps);
	});
</script>

<div
	class="flex min-h-10 items-center justify-center text-center text-sm leading-tight text-balance"
>
	{#if match.problem}
		<p class="font-bold text-red-600 dark:text-red-400" role="alert">{match.problem}</p>
	{:else if isOffering && notifications}
		<TellMe {notifications} onAsk={() => (askedStep = game.steps)} />
	{:else}
		<p role="status" class={tip ? 'w-full' : 'min-w-0'}>
			{#if tip}
				<MatchTip {game} name={tip} {onExplain} />
			{:else if !match.isReachable}
				There is no connection, so this may be out of date.
			{:else if game.missing === 'break'}
				Matches are having a short break. This Turn starts again afterwards.
			{:else if person !== null}
				{@const headToHead = game.headToHead(person)}
				{#if headToHead}
					<!-- Two lines at most, so that the board stays where it is. The second one has the whole name. -->
					<span class="flex justify-center">
						<span class="truncate">{@render name(person)}</span>
						<span class="flex-none">: {@render numbers(now.players[person])}</span>
					</span>
					{headToHeadName(headToHead, game.nameOf(person))}
				{:else}
					{@render name(person)}: {@render numbers(now.players[person])}
				{/if}
			{:else if filledBy !== null}
				{@render name(filledBy)} entered this{turn ? ` in Turn ${turn}` : ''}
			{:else if isMyTurn && mine.missedLast}
				<b class="text-red-600 dark:text-red-400">
					You missed your last Turn. Miss this one too and you are out.
				</b>
			{:else if isMyTurn && mine.owesNumber}
				<b>Your Turn. After Pencil Marks, it has to be a number.</b>
			{:else if marks.length}
				{#each now.players.keys() as i (i)}
					{@const theirs = marks.filter(({ by }) => by === i)}
					{#if theirs.length}
						<span class="mx-1 inline-block">
							{@render name(i)}:
							{#each theirs as { number } (number)}<span class="ml-1">
									{@render sign(number)}
								</span>{/each}
						</span>
					{/if}
				{/each}
			{:else}
				{@render latest()}
				{#if isMyTurn}
					<b>Your Turn.</b>
				{:else if isNow && current !== null && !isQuick(settings) && clock.end && clock.now}
					{game.nameOf(current)} has until {momentName(clock.end, clock.now)}.
				{:else if now.winners}
					<span class="sr-only">{endName(now.winners.map(game.nameOf))}.</span>
				{/if}
			{/if}
		</p>
		{#if game.canShowAgain && match.isReachable && !tip && !(game.hasExtras && person !== null)}
			<button
				class="ml-2 min-h-10 flex-none px-1 text-blue-700 underline dark:text-blue-300"
				onclick={game.showAgain}
			>
				Show again
			</button>
		{/if}
	{/if}
</div>

{#snippet name(player: number)}
	<b class="wrap-anywhere" style:color={game.colorOf(player)}>{game.nameOf(player)}</b>
{/snippet}

{#snippet numbers({ score, biggestCombo, mistakes }: Standing)}
	Score {score}, biggest Combo {biggestCombo}, {mistakes || 'no'}
	{mistakes === 1 ? 'Mistake' : 'Mistakes'}
{/snippet}

{#snippet sign(number: number)}
	<b class="inline-flex align-middle [--sign-size:1.2em]"><Sign {number} {symbols} isPlain /></b>
{/snippet}

{#snippet latest()}
	{#if !last}
		{isQuick(settings) ? 'The first Round, in this order.' : 'The first Turn.'}
	{:else}
		{@const are = last.player === me ? 'are' : 'is'}
		{@render name(last.player)}
		{#if last.type === 'left'}
			left the Match.
		{:else if last.type === 'missed'}
			{last.standing.out ? `missed 2 Turns and ${are} out.` : 'missed a Turn.'}
		{:else if last.type === 'late'}
			had no time for the second number.
		{:else if last.type === 'marks'}
			wrote Pencil Marks.
		{:else if last.isCorrect}
			entered {@render sign(last.number)}, {last.opened.length ? 'Combo ' : ''}+{1 +
				last.opened.length}.
		{:else}
			tried a wrong {@render sign(last.number)}, −1{last.standing.out ? ` and ${are} out` : ''}.
		{/if}
	{/if}
{/snippet}
