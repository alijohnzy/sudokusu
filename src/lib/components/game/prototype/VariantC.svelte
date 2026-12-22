<script lang="ts">
// C: Board first. No menu and no dialogs. The board is always on screen, its cover does the talking,
// a strip on top switches boards, and lists live in a panel beside it (below it on a phone).
import Account from "./Account.svelte"
import Board from "./Board.svelte"
import Icon from "./Icon.svelte"
import ListTable from "./ListTable.svelte"
import Pad from "./Pad.svelte"
import Stars from "./Stars.svelte"
import Steps from "./Steps.svelte"
import { clock, LEVEL_COLUMNS, ordinal, SIZES, starsFor, type Play, type Proto } from "./proto.svelte"
let { p }: { p: Proto } = $props()
const q = $derived(p.current)
const nums = $derived(p.numbers(q))
const running = $derived(q.state === "running")
let picking = $state(false)
let panelId = $derived(p.view === "ranking" ? "now" : p.view === "account" ? "me" : p.view === "home" && !nums ? "now" : "level")
const lists = $derived(p.modes.flatMap((m) => m.lists.map((l) => ({ ...l, title: p.modes.length > 1 ? `${m.name}, ${l.title.toLowerCase()}` : l.title }))))
const list = $derived(lists.find((l) => l.id === panelId))
const strip = $derived([...p.today, ...p.plays.filter((x) => x.kind !== "daily")])
const old = $derived(p.yesterday.find((y) => y.size === q.size))
function pick(id: string) {
	picking = false
	p.open(id, "level")
}
const mark = (x: Play) => (x.result ? "★".repeat(x.result.stars) : x.state === "paused" ? clock(x.ms / 1000, false) : x.kind === "daily" ? "today" : "new")
</script>

{#snippet cover()}
	<div class="w-full max-w-72">
		{#if p.sheet}
			<div class="text-left"><Steps {p} /></div>
		{:else if picking}
			<p class="mb-3 font-bold">A new board, just for you</p>
			<div class="grid grid-cols-2 gap-2">{#each SIZES as s (s)}<button class="btn-main py-4 text-xl" onclick={() => { picking = false; p.newGame(s) }}>{s}×{s}</button>{/each}</div>
			<button class="btn-text mt-3" onclick={() => (picking = false)}>Never mind</button>
		{:else if q.state === "done" && q.replay}
			<p class="text-sm font-bold text-violet-600 dark:text-violet-400">Replay, just for fun</p>
			<p class="text-4xl font-bold tabular-nums">{clock(q.replayTime ?? 0)}</p>
			{#if q.result}<p class="text-(--p-mute)">Your Result stays {clock(q.result.time)}</p>{/if}
			<button class="btn-line mt-4 w-full" onclick={() => p.replay()}>Again</button>
		{:else if q.result}
			<Stars n={q.result.stars} class="text-4xl" />
			<p class="text-4xl font-bold tabular-nums">{clock(q.result.time)}</p>
			<p class="text-(--p-mute)">{#if nums}{p.visible ? `${ordinal(p.place(q))} of ${nums.finished}` : `Would be ${ordinal(p.place(q))}`}{:else}Nobody else has played it yet{/if}</p>
			{#if !p.signedIn}<button class="btn-main mt-4 w-full" onclick={() => p.signIn()}>Sign in to take your place</button>{/if}
			<div class="mt-2 grid grid-cols-2 gap-2"><button class="btn-line" onclick={() => (p.sheet = "share")}>Share</button><button class="btn-line" onclick={() => p.replay()}>Replay for fun</button></div>
		{:else if q.state === "paused"}
			<p class="text-(--p-mute)">Halfway</p>
			<p class="mb-3 text-4xl font-bold tabular-nums">{clock(q.ms / 1000, false)}</p>
			<button class="btn-main w-full py-3 text-lg" onclick={() => p.start()}>Resume</button>
		{:else}
			<p class="text-(--p-mute)">{q.kind === "shared" ? "Someone sent you this Level" : q.day === "yesterday" ? "Yesterday's Level, closed" : `${p.timeLeft} left`}</p>
			<p class="mb-3 text-5xl font-bold">{q.size}×{q.size}</p>
			{#if q.day === "yesterday"}<button class="btn-line w-full py-3 text-lg" onclick={() => p.replay()}>Play for fun</button>
			{:else}<button class="btn-main w-full py-3 text-lg" onclick={() => p.start()}>Start</button>{/if}
			{#if nums}<p class="mt-3 text-sm text-(--p-mute)">{nums.finished} finished, {nums.perfect} perfect<br />Fastest {clock(nums.fastest)}, average {clock(nums.average, false)}</p>{/if}
		{/if}
	</div>
{/snippet}

<div class="mx-auto w-full max-w-5xl px-4 pb-6">
	<nav class="-mx-4 flex items-stretch gap-2 overflow-x-auto px-4 py-3 {running ? 'max-md:hidden' : ''}" aria-label="Boards">
		{#each strip as x (x.id)}
			<button aria-current={x.id === q.id ? "true" : undefined} class="min-w-16 shrink-0 rounded-lg px-3 py-1.5 text-center leading-tight {x.id === q.id ? 'bg-blue-600 text-white' : 'border border-(--p-line) bg-(--p-card)'}" onclick={() => pick(x.id)}>
				<b class="block">{x.size}×{x.size}</b><span class="text-xs {x.id === q.id ? '' : 'text-(--p-mute)'}">{x.kind === "shared" ? "link" : x.kind === "normal" ? `mine ${x.state === "paused" ? clock(x.ms / 1000, false) : ""}` : mark(x)}</span>
			</button>
		{/each}
		<button class="btn-icon shrink-0 self-center" aria-label="New game" onclick={() => { p.pause(); picking = true }}><Icon name="plus" /></button>
	</nav>

	<div class="grid gap-6 md:grid-cols-[minmax(0,500px)_minmax(0,1fr)]">
		<div>
			<div class="flex items-center gap-2 py-2">
				<div class="flex-1 text-sm">{#if running}<b class="text-lg tabular-nums">{clock(q.ms / 1000)}</b> <Stars n={starsFor(q.mistakes)} class="ml-2" />{#if q.replay}<span class="ml-2 rounded bg-violet-600 px-2 py-0.5 text-xs text-white">Replay</span>{/if}{:else}<b>{p.title(q)}</b>{#if p.signedIn}<span class="ml-2 text-(--p-mute)">{p.streak}-day streak</span>{/if}{/if}</div>
				{#if running}<button class="btn-icon" aria-label="Pause" onclick={() => p.pause()}><Icon name="pause" /></button>
				{:else}<button class="btn-icon" aria-label="Share" onclick={() => (p.sheet = "share")}><Icon name="share" /></button>{/if}
			</div>
			<Board {p} cover={running && !p.sheet && !picking ? undefined : cover} />
			{#if running}<Pad {p} />{/if}
		</div>

		<aside class={running ? "max-md:hidden" : ""}>
			<div class="flex gap-4 overflow-x-auto border-b border-(--p-line) text-sm">
				{#each [...(nums ? [{ id: "level", title: "This Level" }] : []), ...lists, { id: "me", title: p.signedIn ? (p.nickname ?? "Hidden") : "Sign in" }] as t (t.id)}
					<button class="-mb-px shrink-0 border-b-2 py-2 {panelId === t.id ? 'border-blue-500 font-bold' : 'border-transparent text-(--p-mute)'}" onclick={() => (panelId = t.id)}>{t.title}</button>
				{/each}
			</div>
			{#if panelId === "me"}
				<div class="pt-3"><Account {p} /></div>
			{:else if list}
				<ListTable columns={list.columns} rows={list.rows(p)} />
				<p class="pt-3 text-sm text-(--p-mute)">{list.note}</p>
			{:else if nums}
				<ListTable columns={LEVEL_COLUMNS} rows={p.level(q)} top={8} />
				{#if q.day === "today" && old}<button class="btn-text mt-3 text-sm" onclick={() => pick(old.id)}>Yesterday's {old.size}×{old.size}{old.result ? `: you were ${ordinal(p.place(old))}` : ""}</button>{/if}
			{/if}
		</aside>
	</div>
</div>
