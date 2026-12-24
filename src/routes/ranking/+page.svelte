<script lang="ts">
	import RankingPage from '#lib/components/game/components/RankingPage.svelte';

	let { data } = $props();
</script>

<RankingPage account={data.account} />
