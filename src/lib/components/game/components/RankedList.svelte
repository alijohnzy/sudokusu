<!--
@component
Players in their order, with the row of the player who is looking marked. That one comes below the
others when it is further down, and says so when nobody else can see it.
-->
<script
	lang="ts"
	generics="Row extends { place: number; nickname: string | null; playerLevel: number | null }"
>
	import type { Snippet } from 'svelte';
	import { flip } from 'svelte/animate';
	import { cubicOut } from 'svelte/easing';
	import { moveTime, rise } from '../utils/motion';
	import PlayerBadge from './PlayerBadge.svelte';

	let {
		rows,
		mine,
		top,
		isComplete = true,
		columns,
		numbers,
		details
	}: {
		rows: Row[];
		/** Its Nickname is null when nobody else can see it */
		mine?: Row | null;
		/** How many rows there are above the player's own */
		top: number;
		/** False leaves out the player's own row */
		isComplete?: boolean;
		/** How many of them `numbers` fills */
		columns: number;
		numbers: Snippet<[Row]>;
		/** Below the Nickname and the numbers */
		details?: Snippet<[Row]>;
	} = $props();

	const shown = $derived.by(() => {
		const others = rows
			.filter(({ nickname }) => nickname !== mine?.nickname)
			.map((row) => ({ row, key: row.nickname!, isMine: false }));
		if (!mine || !isComplete) return others.slice(0, top);
		const above = others.filter(({ row }) => row.place < mine.place);
		return [
			...above.slice(0, top),
			{ row: mine, key: '', isMine: true },
			...others.slice(above.length, Math.max(above.length, top - 1))
		];
	});
</script>

{#if shown.length}
	<ol
		class="mt-2 grid gap-x-2 text-sm tabular-nums sm:gap-x-3"
		style:grid-template-columns="auto minmax(0, 1fr) repeat({columns}, auto)"
	>
		{#each shown as { row, key, isMine }, i (key)}
			{@const isHidden = row.nickname === null}
			<li
				animate:flip={{ duration: moveTime(420), easing: cubicOut }}
				in:rise
				aria-current={isMine || undefined}
				class={[
					'col-span-full grid grid-cols-subgrid items-center rounded-md px-2 py-1.5',
					isMine && 'relative z-10 font-bold',
					isMine && !isHidden && 'bg-blue-100 dark:bg-blue-900',
					isHidden && 'bg-white outline-1 outline-blue-400 outline-dashed dark:bg-gray-800',
					// Somebody is missing between this row and the one above
					isMine &&
						row.place > i + 1 &&
						"mt-5 before:absolute before:-top-5 before:left-3 before:content-['⋯']"
				]}
			>
				<span class="text-right">{isHidden ? `(${row.place})` : row.place}</span>
				<span class="min-w-0">
					<span class="flex items-center gap-1.5">
						<span class="truncate">{row.nickname ?? 'You'}</span>
						<PlayerBadge level={row.playerLevel} />
					</span>
					{#if isHidden}
						<span class="block text-xs font-normal">Only visible to you</span>
					{/if}
				</span>
				{@render numbers(row)}
				{#if details}<span class="col-[2/-1]">{@render details(row)}</span>{/if}
			</li>
		{/each}
	</ol>
{/if}
