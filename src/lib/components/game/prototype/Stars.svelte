<script lang="ts">
let { n, class: cls = "" }: { n: number; class?: string } = $props()
</script>

<span class="whitespace-nowrap {cls}" role="img" aria-label="{n} of 4 Stars"
	><span class="text-yellow-500 dark:text-yellow-400">{"★".repeat(n)}</span><span class="text-gray-300 dark:text-gray-600">{"★".repeat(4 - n)}</span></span
>
