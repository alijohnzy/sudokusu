<script lang="ts">
	import CollectionPage from '#lib/components/game/components/CollectionPage.svelte';
	import { getPlayer } from '#lib/components/game/ts/index.ts';

	const player = getPlayer();
</script>

{#if !player.isLoading}
	<CollectionPage />
{/if}
