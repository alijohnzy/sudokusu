<script lang="ts">
	import LevelPage from '#lib/components/game/components/LevelPage.svelte';
	import { getPlayer } from '#lib/components/game/ts/index.ts';

	let { data } = $props();

	const player = getPlayer();
</script>

{#if !player.isLoading}
	{#key data.level.path}
		<LevelPage level={data.level} />
	{/key}
{/if}
