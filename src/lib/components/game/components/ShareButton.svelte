<!--
@component
Shares the board of this page. That turns a normal game into a Level, with an address of its own.
Not at the old address, because Levels would be left behind when the player moves.
-->
<script lang="ts">
	import { page } from '$app/state';
	import { levelPath } from '#lib/rules/level.ts';
	import type { Size } from '#lib/rules/board.ts';
	import { isOldAddress } from '#lib/moving.ts';
	import { getPlayer, getSudokusuContent } from '../ts';
	import { shareLevel } from '../utils/share.svelte.ts';
	import { open } from '../utils/travel';
	import CopyNotice from './CopyNotice.svelte';

	let { class: classes }: { class: string } = $props();

	const player = getPlayer();
	const game = getSudokusuContent();
	const path = game.path ?? levelPath(game.size as Size, game.givens, game.symbols);

	async function share() {
		player.share(game);
		const isShared = shareLevel(path);
		// A finished game stays where it is, with its finish screen
		if (game.path && page.url.pathname !== path) await open(path, { replaceState: true });
		await isShared;
	}
</script>

{#if game.canBeShared && !isOldAddress}
	<div>
		<button class="w-full {classes}" onclick={share}>Share this board</button>
		<CopyNotice {path}>Link copied. A friend who opens it gets the same board.</CopyNotice>
	</div>
{/if}
