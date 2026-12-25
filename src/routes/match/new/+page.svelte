<script lang="ts">
	import NewMatch from '#lib/components/game/components/NewMatch.svelte';

	let { data } = $props();
</script>

<NewMatch account={data.account} />
