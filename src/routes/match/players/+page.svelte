<script lang="ts">
	import PlayedWith from '#lib/components/game/components/PlayedWith.svelte';

	let { data } = $props();
</script>

<PlayedWith account={data.account} />
