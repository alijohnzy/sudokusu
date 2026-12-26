<!--
@component
Shown once after a release to players who were here before. The text is in src/lib/news.ts.
-->
<script lang="ts">
	import { markNewsRead } from '#lib/news.ts';
	import BottomBar from './BottomBar.svelte';
	import Dialog from './Dialog.svelte';

	let { news, onClose }: { news: string[][]; onClose: () => void } = $props();
</script>

<Dialog label="What's new">
	<h1 class="mb-6 text-2xl font-bold">What's new</h1>
	<dl class="space-y-3 text-left">
		{#each news as [title, text] (title)}
			<div>
				<dt class="font-bold">{title}</dt>
				<dd class="text-gray-600 dark:text-gray-300">{text}</dd>
			</div>
		{/each}
	</dl>
	<BottomBar isInWindow>
		<button
			class="w-full rounded-lg bg-blue-500 px-6 py-3 text-white hover:bg-blue-600"
			onclick={() => {
				markNewsRead();
				onClose();
			}}
		>
			Got it
		</button>
	</BottomBar>
</Dialog>
