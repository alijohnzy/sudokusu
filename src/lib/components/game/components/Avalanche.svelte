<!--
@component
The snow at one edge of a board breaks off and falls down beside it. It never comes in front of the numbers.
-->
<script module lang="ts">
	export interface Edge {
		/** 1 for the right side of the board, -1 for the left one */
		side: 1 | -1;
		/** The corner of the board, in pixels on the screen */
		x: number;
		y: number;
		/** Between the board and the edge of the screen */
		room: number;
		/** What breaks off, in pixels */
		length: number;
		height: number;
		/** Between it and the corner */
		gap: number;
	}
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import { STEP, tipOver, wayDown } from '../utils/fall';
	import type { Weather } from '../utils/weather';

	let { weather, edge, onEnd }: { weather: Weather; edge: Edge; onEnd: () => void } = $props();

	// It begins only once, and nothing changes on the way down
	const { side, x, y, room, length, height, gap } = untrack(() => edge);
	const { block, crumb, heap } = untrack(() => weather);
	const between = (from: number, to: number) => from + Math.random() * (to - from);

	const slab = tipOver(length, gap);
	// Far enough that nothing stops where somebody can see it
	const drop = innerHeight - y + 130;
	/** Everything stays next to the board, also when there is little room on a phone */
	const aside = (from: number, to: number) => between(from, to) * Math.min(room, 80);

	const wayOfBlock = wayDown(slab, {
		along: 0,
		above: height / 2,
		breaks: 1,
		aside: aside(0.45, 0.6),
		spin: between(1, 4),
		drop
	});
	const crumbs = Array.from({ length: block ? 4 : 7 }, (_, i) => ({
		width: between(0.5, 1) * crumb.width,
		colour: crumb.colours[i % crumb.colours.length],
		/** Leaves lie on their side at first */
		lies: block ? 0 : between(1, 2.1),
		way: wayDown(slab, {
			along: between(-0.4, 0.5) * length,
			above: between(0.1, 0.8) * height,
			breaks: between(0.6, 1),
			aside: aside(0.2, 0.9),
			spin: between(-6, 6),
			drop,
			fastest: block ? undefined : between(260, 620)
		})
	}));

	/** A browser takes long to read many positions, and between them it moves everything evenly */
	const EVERY = 3;
	let left = crumbs.length + (block ? 1 : 0);
	/** `isInside` says that nobody sees it before it breaks off */
	const falls =
		(way: ReturnType<typeof wayDown>, lies = 0, isInside = false) =>
		(node: Element) => {
			const frames = way.filter((_, i) => i % EVERY === 0);
			const animation = node.animate(
				frames.map(({ x, y, turn, isFree }) => ({
					transform: `translate(-50%, -50%) translate(${(side * x).toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(side * turn + lies).toFixed(2)}rad) scale(${isInside && !isFree ? 0 : 1})`
				})),
				{ duration: 1000 * STEP * EVERY * (frames.length - 1), fill: 'both' }
			);
			animation.onfinish = () => {
				if (!--left) onEnd();
			};
		};
</script>

<div
	class="pointer-events-none fixed inset-0 -z-20 overflow-hidden contain-strict"
	aria-hidden="true"
	data-avalanche
>
	{#each crumbs as { width, colour, lies, way }, i (i)}
		<div
			style:left="{x}px"
			style:top="{y}px"
			style:width="{width}px"
			{@attach falls(way, lies, !!block)}
		>
			<svg viewBox="0 0 24 24" style={colour}><path d={crumb.d} /></svg>
		</div>
	{/each}
	{#if block}
		<div style:left="{x}px" style:top="{y}px" style:width="{length}px" {@attach falls(wayOfBlock)}>
			<svg viewBox="0 0 28 16" preserveAspectRatio="none" {height}>
				{#each heap.parts as { colour }, i (i)}
					<path class={{ edge: !i }} d={block} style={colour} />
				{/each}
			</svg>
		</div>
	{/if}
</div>

<style>
	div > div {
		position: absolute;
	}
	svg {
		display: block;
		width: 100%;
		overflow: visible;
	}
	path {
		--colour: var(--day);
		fill: var(--colour);
	}
	:global(.dark) path {
		--colour: var(--night);
	}
	/* Behind the block, so that only the outer half of the line is there */
	.edge {
		stroke: var(--colour);
		stroke-width: 2px;
		vector-effect: non-scaling-stroke;
	}
</style>
