<script lang="ts">
const PATHS = {
	back: "M15 5l-7 7 7 7",
	share: "M12 15V4m0 0L8 8m4-4l4 4M5 13v6h14v-6",
	trophy: "M8 4h8v6a4 4 0 01-8 0V4zM8 6H5v1a3 3 0 003 3M16 6h3v1a3 3 0 01-3 3M12 14v4m-4 2h8",
	today: "M5 6h14v13H5zM5 10h14M9 4v4m6-4v4",
	board: "M4 4h16v16H4zM4 12h16M12 4v16",
	person: "M12 12a4 4 0 100-8 4 4 0 000 8zM5 20a7 7 0 0114 0",
	pause: "M9 6v12M15 6v12",
	play: "M8 5l11 7-11 7z",
	plus: "M12 5v14M5 12h14",
	close: "M6 6l12 12M18 6L6 18",
}
let { name, size = 20 }: { name: keyof typeof PATHS; size?: number } = $props()
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
