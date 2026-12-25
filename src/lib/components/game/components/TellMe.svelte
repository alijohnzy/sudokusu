<!--
@component
Offers notifications in the moment in which they help, or says that they are on now. Only a tap leads to
the question of the browser, because its "Block" is final. Nothing once the player does not want them.
-->
<script lang="ts">
	import type { Notifications } from '#lib/notifications.svelte.ts';
	import HomeScreenWindow from './HomeScreenWindow.svelte';

	let {
		notifications,
		space = '',
		onAsk = () => {}
	}: {
		notifications: Notifications;
		/** The margin, because most of the time there is nothing */
		space?: string;
		onAsk?: () => void;
	} = $props();

	const { problem, isBusy, isOffered, isNew } = $derived(notifications);
	let isExplaining = $state(false);

	function ask() {
		onAsk();
		if (notifications.choice === 'home screen') isExplaining = true;
		else notifications.turnOn();
	}
</script>

{#if isOffered}
	<div class="{space} flex items-center justify-center text-sm leading-tight">
		<!-- A little more than what it looks like can be tapped -->
		<button class="flex min-h-10 items-center disabled:opacity-60" disabled={isBusy} onclick={ask}>
			<span
				class="rounded-lg border px-4 py-1.5 font-bold {problem
					? 'border-red-600 text-red-600 dark:border-red-400 dark:text-red-400'
					: 'border-blue-600 text-blue-700 dark:border-blue-400 dark:text-blue-300'}"
			>
				{problem ?? 'Tell me when it is my Turn'}
			</span>
		</button>
		<button
			class="-mr-10 size-10 text-lg text-gray-600 dark:text-gray-400"
			aria-label="Do not offer this again"
			onclick={notifications.refuse}
		>
			✕
		</button>
	</div>
{:else if isNew}
	<p class="{space} text-sm" role="status">
		Notifications are on. You get one when it is your Turn.
	</p>
{/if}

{#if isExplaining}<HomeScreenWindow onClose={() => (isExplaining = false)} />{/if}
