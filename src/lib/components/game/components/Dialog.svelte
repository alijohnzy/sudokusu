<!--
@component
A window over the game. It rises in and glides to its new height when its content changes.
While it closes, taps already reach the board: Svelte makes elements that are leaving inert.
Its transitions must not be global. They would keep the old page alive after going to another one.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fade } from 'svelte/transition';
	import { fadeTime, rise } from '../utils/motion';

	let {
		label,
		growsDown = false,
		children
	}: {
		label: string;
		/** For a window where more arrives at its end: what is above stays where it is */
		growsDown?: boolean;
		children: Snippet;
	} = $props();

	let height = $state(0);
</script>

<div
	transition:fade={{ duration: fadeTime(200) }}
	class="fixed inset-0 z-50 overflow-y-auto bg-black/50 dark:bg-black/70"
>
	<div
		class="grid min-h-full justify-center p-4 {growsDown
			? 'content-start sm:pt-8'
			: 'content-center'}"
	>
		<div
			role="dialog"
			aria-modal="true"
			aria-label={label}
			transition:rise
			class="content w-[min(28rem,100vw-2rem)] rounded-xl bg-yellow-50 text-center shadow-2xl dark:bg-gray-800 dark:text-white"
			style:height={height ? `${height}px` : 'auto'}
		>
			<div class="p-6" bind:offsetHeight={height}>{@render children()}</div>
		</div>
	</div>
</div>

<style>
	.content {
		overflow: clip;
	}
	@media (prefers-reduced-motion: no-preference) {
		.content {
			transition: height 300ms var(--glide);
		}
	}
</style>
