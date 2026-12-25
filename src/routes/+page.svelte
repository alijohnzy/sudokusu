<script lang="ts">
	import MenuWeather from '#lib/components/game/components/MenuWeather.svelte';
	import StartPage from '#lib/components/game/components/StartPage.svelte';
	import { getPlayer } from '#lib/components/game/ts/index.ts';

	const player = getPlayer();
</script>

<div class="isolate min-h-screen bg-yellow-50 p-4 dark:bg-gray-900">
	<MenuWeather />
	{#if !player.isLoading}
		<StartPage />
	{/if}
</div>
