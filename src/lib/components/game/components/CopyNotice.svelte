<!--
@component
Says that a link was copied, or shows it when the browser does not allow that. Nothing until then.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { LevelPath } from '#lib/rules/level.ts';
	import type { MatchPath } from '#lib/rules/matchSettings.ts';
	import { linkTo, wasCopied } from '../utils/share.svelte.ts';

	let { path, children }: { path: LevelPath | MatchPath; children: Snippet } = $props();

	const link = $derived(linkTo(path));
	const isCopied = $derived(wasCopied(link));
</script>

<div role="status" class="text-sm">
	{#if isCopied}
		<p class="mt-2">{@render children()}</p>
	{:else if isCopied === false}
		<p class="mt-2">Copy this link:</p>
		<input
			class="mt-1 w-full rounded border px-2 py-1 dark:border-gray-600 dark:bg-gray-700"
			aria-label="Link"
			readonly
			value={link}
			onfocus={(event) => event.currentTarget.select()}
		/>
	{/if}
</div>
