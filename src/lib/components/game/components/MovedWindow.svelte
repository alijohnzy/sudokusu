<!--
@component
Shown at the old address when the game is installed there. Only the player can move an icon.
-->
<script lang="ts">
	import { getMoveLink, isApple } from '#lib/moving.ts';
	import Dialog from './Dialog.svelte';

	let { onLater }: { onLater: () => void } = $props();

	let link = $state<string>();
	let copied = $state<'yes' | 'failed'>();

	// Made beforehand, because browsers only copy and open links right after a tap
	getMoveLink().then((value) => (link = value));

	async function copy() {
		copied = await navigator.clipboard.writeText(link!).then(
			() => 'yes',
			() => 'failed'
		);
	}

	const mainButton = 'block w-full rounded-lg bg-blue-500 px-6 py-3 text-white hover:bg-blue-600';
</script>

<Dialog label="SudokuSu has moved">
	<h1 class="mb-4 text-2xl font-bold">SudokuSu has moved</h1>
	<p class="mb-6">
		The game now lives at <strong>sudokusu.app</strong>. Your statistics, settings and unfinished
		game can come along.
	</p>

	<ol class="mb-6 list-decimal space-y-2 pl-6 text-left">
		{#if isApple}
			<li>Copy your data with the button below.</li>
			<li>Open sudokusu.app in Safari and add it from the Share menu.</li>
			<li>Open the new SudokuSu and tap "Paste my data".</li>
		{:else}
			<li>Open sudokusu.app with the button below. Your data comes along.</li>
			<li>Install the game there from the menu of your browser.</li>
		{/if}
		<li>Remove this old one.</li>
	</ol>

	<div class="flex flex-col gap-3">
		{#if isApple}
			<button class={mainButton} disabled={!link} onclick={copy}>
				{copied === 'yes' ? 'Copied' : 'Copy my data'}
			</button>
			{#if copied === 'failed'}
				<p role="alert">That did not work. Please try again.</p>
			{/if}
		{:else}
			<a class={mainButton} href={link} target="_blank" rel="external">Open sudokusu.app</a>
		{/if}
		<button
			class="px-4 py-2 text-gray-600 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
			onclick={onLater}
		>
			Not now
		</button>
	</div>
</Dialog>
