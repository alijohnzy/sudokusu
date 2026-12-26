<!--
@component
"How a Match works": only the rules of this Match, each with a small picture. For a Dialog.
-->
<script lang="ts">
	import { KINDS, matchName, type MatchSettings } from '#lib/rules/matchSettings.ts';
	import { readingOf, setOf, SYMBOLS } from '#lib/rules/symbols.ts';
	import { isColourful } from '../symbols/drawings.ts';
	import { timeName } from '../utils/matchWords.ts';
	import RulePicture, { type Rule } from './RulePicture.svelte';

	let { settings, onClose }: { settings: MatchSettings; onClose: () => void } = $props();

	const { size, lives, hasOpenMarks, hasHints, symbols, seconds } = $derived(settings);
	const rules = $derived.by(() => {
		const all: { rule: Rule; name: string; text: string }[] = [
			{
				rule: 'turns',
				name: 'Turns',
				text: 'Whoever has the frame enters one number. With 3 or more players, every Round has a new order, and “next” shows who follows.'
			},
			{
				rule: 'score',
				name: 'Score',
				text: '+1 for every right number, −1 for a wrong one. When the board is full, the highest Score wins, and the biggest Combo decides a tie.'
			}
		];
		if (lives)
			all.push({
				rule: 'lives',
				name: 'Lives',
				text: 'A wrong number also costs a Life. Without Lives you are out, and the last one left wins.'
			});
		all.push(
			{
				rule: 'combo',
				name: 'Combo',
				text: 'The last empty cell of a row, column or box opens by itself. That is a point for you too.'
			},
			{
				rule: 'extra',
				name: 'Extra Move',
				text: 'After 2 right numbers you can fill 2 cells in one Turn. Pick the second cell first. If your first number is wrong, the second one is lost.'
			},
			hasOpenMarks
				? {
						rule: 'marks',
						name: 'Open Pencil Marks',
						text: 'Everyone sees them, and they take your Turn. Your next Turn has to be a number.'
					}
				: {
						rule: 'marks',
						name: 'Pencil Marks',
						text: 'Only you see yours. Write them at any time.'
					}
		);
		if (hasHints)
			all.push({
				rule: 'hints',
				name: 'Hints',
				text: 'Stuck in your Turn? Do nothing for 10 seconds, and a cell where only one number fits will blink.'
			});
		if (symbols)
			all.push({
				rule: 'symbols',
				name: SYMBOLS[setOf(symbols)].text,
				text: `${size} of them stand for 1 to ${size}. The keys show them all${readingOf(symbols, 1) ? ', and how to read them' : ''}.${isColourful(symbols) ? ' A corner has the colour of the player who entered the picture.' : ''}`
			});
		all.push({
			rule: 'time',
			name: 'Time',
			text: `${timeName(seconds)} per Turn. If you miss 2 Turns in a row, you are out.${lives ? '' : ' The last one left wins.'}`
		});
		return all;
	});
</script>

<h2 class="text-xl font-bold">How a Match works</h2>
<p class="text-sm text-gray-600 dark:text-gray-400">
	{matchName(settings)}. {KINDS[settings.kind].text}.
</p>

<ul class="mt-4 space-y-4 text-left">
	{#each rules as { rule, name, text } (rule)}
		<li class="flex items-center gap-4">
			<RulePicture {rule} {settings} />
			<div class="min-w-0 flex-1">
				<h3 class="font-bold first-letter:uppercase">{name}</h3>
				<p class="text-sm">{text}</p>
			</div>
		</li>
	{/each}
</ul>

<div
	class="sticky bottom-0 -mx-6 -mb-6 bg-linear-to-t from-yellow-50 from-70% p-6 pt-8 dark:from-gray-800"
>
	<button
		class="w-full rounded-lg bg-blue-600 px-6 py-3 font-bold text-white hover:bg-blue-700"
		onclick={onClose}
	>
		Close
	</button>
</div>
