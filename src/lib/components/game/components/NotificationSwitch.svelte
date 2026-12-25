<!--
@component
Turns notifications on and off for this device, or says why that is not possible. Nothing while it is not
known.
-->
<script lang="ts">
	import { isInstalled } from '#lib/moving.ts';
	import type { Notifications } from '#lib/notifications.svelte.ts';
	import HomeScreenWindow from './HomeScreenWindow.svelte';
	import Problem from './Problem.svelte';

	let { notifications }: { notifications: Notifications } = $props();

	const { choice, isNew } = $derived(notifications);
	const isOn = $derived(choice === 'on');
	let isExplaining = $state(false);

	$effect(() => notifications.follow());

	function toggle() {
		if (!isOn) return notifications.turnOn();
		// Whoever does not want them any more does not want the offer either
		notifications.refuse();
		notifications.turnOff().catch(console.error);
	}

	const place = isInstalled ? 'this device' : 'your browser';
	const places = isInstalled ? 'this device' : 'this device and of your browser';
	const TEXTS = {
		on: 'On this device, when it is your Turn.',
		off: 'On this device, when it is your Turn.',
		blocked: `They are blocked. Allow them for SudokuSu in the settings of ${place}.`,
		'home screen': 'They need SudokuSu on your Home Screen.',
		impossible: 'This browser cannot show them.'
	};
</script>

{#if choice}
	<section
		class="mt-8 rounded-xl border border-gray-300 bg-white p-3 dark:border-gray-700 dark:bg-gray-800"
		aria-labelledby="notifications"
	>
		<div class="flex items-center gap-3">
			<div class="flex-1">
				<h2 id="notifications" class="font-bold">Notifications</h2>
				<p id="about-notifications" class="text-sm text-gray-600 dark:text-gray-400">
					{TEXTS[choice]}
				</p>
			</div>
			{#if choice === 'on' || choice === 'off'}
				<button
					class="switch"
					role="switch"
					aria-checked={isOn}
					aria-labelledby="notifications"
					aria-describedby="about-notifications"
					disabled={notifications.isBusy}
					onclick={toggle}
				>
					<span></span>
				</button>
			{:else if choice === 'home screen'}
				<button
					class="flex-none rounded-lg border border-gray-300 px-4 py-3 dark:border-gray-600"
					onclick={() => (isExplaining = true)}
				>
					Show how
				</button>
			{/if}
		</div>
		<div role="status">
			{#if isOn && isNew}
				<p class="mt-2 text-sm">
					We have just sent you one. Nothing there? Look in the settings of {places}, under
					Notifications.
				</p>
			{/if}
		</div>
		<Problem text={notifications.problem} />
	</section>
{/if}

{#if isExplaining}<HomeScreenWindow onClose={() => (isExplaining = false)} />{/if}

<style>
	.switch {
		flex: none;
		width: 3.5rem;
		height: 2.75rem;
		padding: 0.375rem 0;
	}
	.switch span {
		display: block;
		height: 2rem;
		border-radius: 1rem;
		padding: 0.25rem;
		background: var(--color-gray-500);
	}
	.switch span::after {
		content: '';
		display: block;
		width: 1.5rem;
		height: 1.5rem;
		border-radius: 50%;
		background: white;
	}
	.switch[aria-checked='true'] span {
		background: var(--color-blue-600);
	}
	.switch[aria-checked='true'] span::after {
		transform: translateX(1.5rem);
	}
	.switch:disabled {
		opacity: 0.6;
	}
	@media (prefers-reduced-motion: no-preference) {
		.switch span::after {
			transition: transform 200ms var(--glide);
		}
	}
</style>
