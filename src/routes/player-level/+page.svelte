<script lang="ts">
	import PlayerLevelPage from '#lib/components/game/components/PlayerLevelPage.svelte';

	let { data } = $props();
</script>

<PlayerLevelPage account={data.account} />
