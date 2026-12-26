<!--
@component
How far it is to the next Player Level.
-->
<script lang="ts">
	let {
		xp,
		needed,
		from
	}: {
		/** Of this Player Level only */
		xp: number;
		needed: number;
		/** Where the bar comes from, to show what somebody has just earned */
		from?: number;
	} = $props();
</script>

<span class="flex items-center gap-3 text-sm text-gray-600 tabular-nums dark:text-gray-400">
	<span class="h-2 flex-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
		<!-- Moving it sideways costs a phone nothing, and keeps the end round -->
		<span
			class={[
				'block h-full rounded-full bg-blue-600 dark:bg-blue-400',
				from !== undefined && 'fills'
			]}
			style:--from="{(100 * (from ?? 0)) / needed - 100}%"
			style:translate="{(100 * xp) / needed - 100}%"
		></span>
	</span>
	<span>{xp} of {needed} XP</span>
</span>

<style>
	@media (prefers-reduced-motion: no-preference) {
		.fills {
			animation: fill 700ms 500ms var(--glide) backwards;
		}
	}
	@keyframes fill {
		from {
			translate: var(--from);
		}
	}
</style>
