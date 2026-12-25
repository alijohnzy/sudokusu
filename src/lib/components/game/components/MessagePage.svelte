<!--
@component
A page that only says why there is nothing to see
-->
<script lang="ts">
	import { resolve } from '$app/paths';

	let { text }: { text: string } = $props();
</script>

<main
	class="flex min-h-screen flex-col items-center justify-center gap-4 bg-yellow-50 p-4 text-center dark:bg-gray-900 dark:text-white"
>
	<h1 class="text-2xl font-bold">
		{text}
	</h1>
	<a class="rounded-lg bg-blue-600 px-6 py-3 text-white hover:bg-blue-700" href={resolve('/')}>
		Home
	</a>
</main>
