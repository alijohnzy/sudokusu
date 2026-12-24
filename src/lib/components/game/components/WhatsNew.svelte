<!--
@component
Shown once after a release to players who were here before. For a new text, also raise the release in
src/lib/news.ts.
-->
<script lang="ts">
	import { markNewsRead } from '#lib/news.ts';
	import Dialog from './Dialog.svelte';

	let { onClose }: { onClose: () => void } = $props();

	const news = [
		['New address', 'SudokuSu now lives at sudokusu.app.'],
		['Fair boards', 'Every new board has exactly one solution.'],
		['Real time', 'The clock is exact, and it stops when you leave the game.'],
		['Mistakes', 'Entering the same wrong number again no longer counts twice.'],
		['New look', 'Everything moves more smoothly, and dark mode works.'],
		['Offline', 'After one visit, the game opens without a connection.']
	];
</script>

<Dialog label="What's new">
	<h1 class="mb-6 text-2xl font-bold">What's new</h1>
	<dl class="mb-6 space-y-3 text-left">
		{#each news as [title, text] (title)}
			<div>
				<dt class="font-bold">{title}</dt>
				<dd class="text-gray-600 dark:text-gray-300">{text}</dd>
			</div>
		{/each}
	</dl>
	<button
		class="w-full rounded-lg bg-blue-500 px-6 py-3 text-white hover:bg-blue-600"
		onclick={() => {
			markNewsRead();
			onClose();
		}}
	>
		Got it
	</button>
</Dialog>
