// PROTOTYPE, throwaway. Pretend data and state. See README.md.
import { flushSync } from "svelte"
import { BOX, dig, TODAY } from "./generator.js"
import { motion } from "./motion.svelte"

export type Size = 4 | 6 | 8 | 9
export type Result = { stars: number; time: number; mistakes: number }
export type Play = {
	id: string
	kind: "daily" | "shared" | "normal"
	size: Size
	day?: "today" | "yesterday"
	given: number[]
	solution: number[]
	vals: number[]
	notes: number[][]
	mistakes: number
	ms: number
	state: "new" | "paused" | "running" | "done"
	result: Result | null // the Attempt that counts
	replay: boolean
	replayTime: number | null
}
export type View = "home" | "level" | "play" | "win" | "ranking" | "account" | "new"
export type Sheet = null | "google" | "nickname" | "share"
export type Row = { name: string; place: string; me?: boolean; ghost?: boolean; [key: string]: unknown }
export type Column = { label: string; show: (row: Row) => string; stars?: boolean; wide?: boolean }
export type List = { id: string; title: string; columns: Column[]; note: string; rows: (p: Proto) => Row[] }
export type Mode = { id: string; name: string; lists: List[] }

export const SIZES: Size[] = [4, 6, 8, 9]
export const WEIGHT: Record<Size, number> = { 4: 1, 6: 2, 8: 3, 9: 4 }
export const starsFor = (m: number) => (m === 0 ? 4 : m <= 2 ? 3 : m <= 4 ? 2 : 1)

export function clock(sec: number, tenths = true) {
	const t = Math.floor(sec * 10) / 10
	const m = Math.floor(t / 60)
	const s = Math.floor(t % 60).toString().padStart(2, "0")
	return `${m}:${s}${tenths ? `.${Math.floor((t * 10) % 10)}` : ""}`
}
export const ordinal = (n: number) =>
	`${n}${n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`

// --- pretend players -------------------------------------------------------
function rng(seed: string) {
	let h = 2166136261
	for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
	return () => {
		h += 0x6d2b79f5
		let t = Math.imul(h ^ (h >>> 15), 1 | h)
		t ^= t + Math.imul(t ^ (t >>> 7), 61 | t)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}
const FIRST = ["Quiet", "Copper", "Lemon", "Night", "Paper", "Salt", "Slow", "Tiny", "Mint", "Old", "Rainy", "Küçük", "Blue", "Late", "Spare", "Loud"]
const SECOND = ["Otter", "Owl", "Fox", "Tram", "Crane", "Harbor", "Comet", "Volcano", "Badger", "Lantern", "Tuesday", "Martı", "Kettle", "Train", "Button", "Radish"]
const NAMES = FIRST.flatMap((a) => SECOND.map((b) => `${a} ${b}`))
function names(r: () => number, n: number) {
	const pool = NAMES.slice()
	for (let i = pool.length - 1; i > 0; i--) {
		const j = Math.floor(r() * (i + 1))
		;[pool[i], pool[j]] = [pool[j], pool[i]]
	}
	return pool.slice(0, n)
}
export const suggestName = () => `${NAMES[Math.floor(Math.random() * NAMES.length)]} ${Math.floor(Math.random() * 90 + 10)}`

const BASE: Record<Size, number> = { 4: 34, 6: 120, 8: 330, 9: 470 }
const COUNT: Record<string, number> = { "today-4": 214, "today-6": 163, "today-8": 71, "today-9": 128, "yesterday-4": 240, "yesterday-6": 171, "yesterday-8": 88, "yesterday-9": 139, link: 6 }
type Entry = Result & { name: string }
const entryCache = new Map<string, Entry[]>()
function others(play: Play): Entry[] {
	const n = COUNT[play.id] ?? 0
	const hit = entryCache.get(play.id)
	if (hit) return hit
	const r = rng(play.id + "s")
	const list = names(r, n).map((name) => {
		const roll = r()
		const mistakes = roll < 0.28 ? 0 : roll < 0.66 ? 1 + Math.floor(r() * 2) : roll < 0.86 ? 3 + Math.floor(r() * 2) : 5 + Math.floor(r() * 6)
		const time = Math.round(BASE[play.size] * (0.75 + r() * 0.8 + r() * r() * 1.6) * 10) / 10
		return { name, mistakes, stars: starsFor(mistakes), time }
	})
	entryCache.set(play.id, list)
	return list
}
const better = (a: Result, b: Result) => b.stars - a.stars || a.time - b.time || a.mistakes - b.mistakes

function placed<T extends { name: string }>(list: T[], cmp: (a: T, b: T) => number): (T & Row)[] {
	const sorted = list.slice().sort(cmp)
	let place = 0
	return sorted.map((row, i) => {
		if (i === 0 || cmp(sorted[i - 1], row) !== 0) place = i + 1
		return { ...row, place: String(place) }
	})
}

type MonthEntry = { name: string; points: number; games: number; wins: number; streak: number; time: number }
const monthCache = new Map<string, MonthEntry>()
function month(name: string, days: number, busy: number): MonthEntry {
	const key = `${name}|${days}`
	const hit = monthCache.get(key)
	if (hit) return hit
	const r = rng(key)
	const plays = SIZES.map(() => (r() < 0.7 ? r() * busy : 0))
	const skill = 0.2 + r() * 0.7
	const e: MonthEntry = { name, points: 0, games: 0, wins: 0, streak: 0, time: 0 }
	for (let d = 0; d < days; d++) {
		let any = false
		SIZES.forEach((size, i) => {
			if (r() >= plays[i]) return
			any = true
			const stars = r() < skill ? 4 : r() < 0.7 ? 3 : r() < 0.6 ? 2 : 1
			e.points += stars * WEIGHT[size]
			e.games++
			e.time += BASE[size]
			if (stars > 2) e.wins++
		})
		e.streak = any ? e.streak + 1 : 0
	}
	monthCache.set(key, e)
	return e
}
const byPoints = (a: MonthEntry, b: MonthEntry) => b.points - a.points || a.time - b.time
const dayOfMonth = new Date().getUTCDate()

// --- lists: a new game mode only adds an entry to MODES ---------------------
export const LEVEL_COLUMNS: Column[] = [
	{ label: "Stars", stars: true, show: (r) => String(r.stars) },
	{ label: "Time", show: (r) => clock(r.time as number) },
	{ label: "Mistakes", wide: true, show: (r) => String(r.mistakes) },
]
const MONTH_COLUMNS: Column[] = [
	{ label: "Points", show: (r) => String(r.points) },
	{ label: "Games", wide: true, show: (r) => String(r.games) },
	{ label: "Wins", show: (r) => `${r.games ? Math.round((100 * (r.wins as number)) / (r.games as number)) : 0}%` },
	{ label: "Streak", wide: true, show: (r) => `${r.streak} d` },
]
const CLASSIC: Mode = {
	id: "classic",
	name: "Classic",
	lists: [
		{ id: "now", title: "This month", columns: MONTH_COLUMNS, note: "Points from daily Levels: Stars × 1 (4×4), 2 (6×6), 3 (8×8), 4 (9×9). Restarts on the 1st.", rows: (p) => p.monthRows("now") },
		{ id: "last", title: "Last month", columns: MONTH_COLUMNS, note: "Final ranking.", rows: (p) => p.monthRows("last") },
	],
}
const EXAMPLE_MODE: Mode = {
	id: "rush",
	name: "Rush (example)",
	lists: [
		{
			id: "rush-today",
			title: "Today",
			note: "Made-up future mode: most 4×4 boards solved in 5 minutes. It brings its own columns and its own order.",
			columns: [
				{ label: "Boards", show: (r) => String(r.boards) },
				{ label: "Mistakes", show: (r) => String(r.mistakes) },
			],
			rows: () => {
				const r = rng("rush")
				return placed(names(r, 24).map((name) => ({ name, boards: 3 + Math.floor(r() * 12), mistakes: Math.floor(r() * 9) })), (a, b) => b.boards - a.boards || a.mistakes - b.mistakes)
			},
		},
	],
}

// --- boards ------------------------------------------------------------------
type Board = { given: number[]; solution: number[] }
const boards = new Map<string, Board>()
function board(id: string, size: Size): Board {
	let b = boards.get(id)
	if (!b) {
		const made = dig(size, (TODAY as Record<number, number>)[size])
		b = { given: made.giv, solution: made.sol }
		boards.set(id, b)
	}
	return b
}
function play(id: string, kind: Play["kind"], size: Size, more: Partial<Play> = {}): Play {
	const { given, solution } = board(id, size)
	return { id, kind, size, given, solution, vals: given.slice(), notes: given.map(() => []), mistakes: 0, ms: 0, state: "new", result: null, replay: false, replayTime: null, ...more }
}
function halfway(q: Play, mistakes: number, seconds: number): Play {
	const empty = q.vals.flatMap((v, i) => (v ? [] : [i]))
	for (const i of empty.slice(0, Math.floor(empty.length / 2))) q.vals[i] = q.solution[i]
	return { ...q, mistakes, ms: seconds * 1000, state: "paused" }
}
function finished(q: Play, mistakes: number, seconds: number): Play {
	return { ...q, vals: q.solution.slice(), mistakes, ms: seconds * 1000, state: "done", result: { stars: starsFor(mistakes), time: seconds, mistakes } }
}

// --- where a cell sits ---------------------------------------------------------
export const boxOf = (i: number, n: number) => {
	const [w, h] = (BOX as Record<number, number[]>)[n]
	return Math.floor(Math.floor(i / n) / h) * n + Math.floor((i % n) / w)
}
export const apart = (a: number, b: number, n: number) => Math.hypot((a % n) - (b % n), Math.floor(a / n) - Math.floor(b / n))
const AUTO_PAUSE = 60_000 // same as the real game

export const SCENES: [string, string][] = [
	["regular", "Regular player opens the game"],
	["first", "First visit, signed out"],
	["link", "Opens a friend's link"],
	["reopen", "Comes back to a half-played Level"],
	["playing", "In the middle of a Level"],
	["win-in", "Just finished, signed in"],
	["win-out", "Just finished, signed out"],
	["nickname", "Picks a Nickname"],
	["replay", "Opens a Level already finished"],
	["ranking", "Monthly Ranking"],
	["account", "Account and sync"],
]

export class Proto {
	view = $state<View>("home")
	sheet = $state<Sheet>(null)
	plays = $state<Play[]>([])
	currentId = $state("today-9")
	signedIn = $state(false)
	nickname = $state<string | null>(null)
	veteran = $state(false)
	online = $state(true)
	extraMode = $state(false)
	sel = $state(-1)
	noteMode = $state(false)
	now = $state(Date.now())
	copied = $state(false)
	mark = $state(0) // the highlighted number, as in the real game
	reveal = $state(false) // the board is being shown: its numbers appear one after another
	glow = $state.raw<{ id: number; cells: Map<number, number> }>({ id: 0, cells: new Map() })
	ending = $state(false) // last number placed, on the way to the finish screen
	arriving = $state(false) // the new Result still has to enter the Leaderboard
	pressed = $state(0) // the New game button that turns into the board
	settled = $state(false) // the start page has been left once, so it no longer builds up
	touched = Date.now()

	current = $derived(this.plays.find((q) => q.id === this.currentId) ?? this.plays[0])
	today = $derived(this.plays.filter((q) => q.day === "today"))
	yesterday = $derived(this.plays.filter((q) => q.day === "yesterday"))
	unfinished = $derived(this.plays.filter((q) => q.state === "paused" || q.state === "running"))
	modes = $derived(this.extraMode ? [CLASSIC, EXAMPLE_MODE] : [CLASSIC])
	visible = $derived(this.signedIn && !!this.nickname)
	streak = $derived.by(() => {
		if (!this.signedIn) return 0
		return (this.veteran ? 6 : 0) + (this.today.some((q) => q.result) ? 1 : 0)
	})
	longest = $derived(Math.max(this.veteran ? 11 : 0, this.streak))
	syncText = $derived(!this.signedIn ? "Saved on this device only" : this.online ? "Synced just now" : "Offline, will sync later")
	timeLeft = $derived.by(() => {
		const d = new Date(this.now)
		const min = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) - this.now) / 60000)
		return `${Math.floor(min / 60)} h ${min % 60} min`
	})

	load(scene: string) {
		const s = new Set(["regular", "win-in", "replay", "ranking", "account", "reopen", "playing"])
		this.sheet = null
		this.sel = -1
		this.mark = 0
		this.pressed = 0
		this.ending = this.arriving = this.reveal = this.settled = false
		this.touched = Date.now()
		this.noteMode = false
		this.copied = false
		this.online = true
		this.signedIn = s.has(scene) || scene === "nickname"
		this.veteran = s.has(scene)
		this.nickname = s.has(scene) ? "Lemon Otter" : null
		const all = SIZES.map((size) => play(`today-${size}`, "daily", size, { day: "today" }))
		const past = SIZES.map((size) => play(`yesterday-${size}`, "daily", size, { day: "yesterday" }))
		const link = play("link", "shared", 6)
		const normal = play("normal", "normal", 8)
		this.plays = [...all, ...past, link, normal]
		const set = (id: string, q: Play) => (this.plays = this.plays.map((x) => (x.id === id ? q : x)))
		const get = (id: string) => this.plays.find((x) => x.id === id)!
		if (this.veteran) {
			set("today-4", finished(get("today-4"), 0, 31.4))
			set("yesterday-4", finished(get("yesterday-4"), 0, 35.9))
			set("yesterday-6", finished(get("yesterday-6"), 1, 141.2))
			set("yesterday-9", finished(get("yesterday-9"), 3, 688.7))
			set("today-6", halfway(get("today-6"), 1, 72))
		}
		if (scene !== "first") set("normal", halfway(get("normal"), 2, 254))
		this.currentId = "today-9"
		this.view = "home"
		if (scene === "first") this.plays = this.plays.filter((q) => q.id !== "normal" && q.id !== "link")
		if (["regular", "ranking", "account"].includes(scene)) this.plays = this.plays.filter((q) => q.id !== "link")
		if (scene === "regular") this.currentId = "today-6"
		if (scene === "ranking") this.view = "ranking"
		if (scene === "account") this.view = "account"
		if (scene === "link") Object.assign(this, { currentId: "link", view: "level" })
		if (scene === "reopen") Object.assign(this, { currentId: "today-6", view: "play" })
		if (scene === "playing") {
			set("today-9", { ...halfway(get("today-9"), 1, 291), state: "running" })
			this.view = "play"
		}
		if (scene === "replay") {
			set("link", finished(get("link"), 0, 133.8))
			Object.assign(this, { currentId: "link", view: "level" })
		}
		if (["win-in", "win-out", "nickname"].includes(scene)) {
			set("today-9", finished(get("today-9"), 0, 497.2))
			this.view = "win"
		}
		if (scene === "nickname") this.sheet = "nickname"
	}

	// --- lists
	level(q: Play, withMe = true): Row[] {
		const mine = q.result && withMe ? [{ ...q.result, name: this.visible ? this.nickname! : "You", me: true }] : []
		if (this.visible || !mine.length) return placed([...others(q), ...mine], better)
		// Signed out or hidden: the row is only visible to the player and pushes nobody down
		const rows: Row[] = placed(others(q), better)
		const at = others(q).filter((o) => better(o, mine[0]) < 0).length
		rows.splice(at, 0, { ...mine[0], place: `(${at + 1})`, ghost: true })
		return rows
	}
	place(q: Play) {
		return Number((this.level(q).find((r) => r.me)?.place ?? "0").replace(/\D/g, ""))
	}
	numbers(q: Play) {
		const all: Result[] = [...others(q), ...(this.visible && q.result ? [q.result] : [])]
		if (!all.length) return null
		return {
			finished: all.length,
			perfect: all.filter((o) => o.stars === 4).length,
			fastest: Math.min(...all.map((o) => o.time)),
			average: all.reduce((s, o) => s + o.time, 0) / all.length,
		}
	}
	monthRows(which: "now" | "last"): Row[] {
		const days = which === "now" ? Math.max(dayOfMonth, 3) : 30
		const r = rng(which)
		const list: (MonthEntry & { me?: boolean })[] = names(r, 58).map((n) => month(n, days, 1.1))
		if (this.visible) {
			const base = this.veteran ? month("Lemon Otter me", days - 1, 1) : { name: "", points: 0, games: 0, wins: 0, streak: 0, time: 0 }
			const mine = { ...base, name: this.nickname!, me: true, streak: this.streak }
			if (which === "now")
				for (const q of this.today)
					if (q.result) {
						mine.points += q.result.stars * WEIGHT[q.size]
						mine.games++
						if (q.result.stars > 2) mine.wins++
					}
			if (mine.games) list.push(mine)
		}
		return placed(list, byPoints)
	}

	// --- text
	title(q: Play) {
		if (q.kind === "daily") return `${q.size}×${q.size}, ${q.day}`
		return q.kind === "shared" ? `${q.size}×${q.size} from a link` : `Your ${q.size}×${q.size} game`
	}
	status(q: Play) {
		if (q.replay && q.state !== "done") return `Replay, ${clock(q.ms / 1000, false)}`
		if (q.result) return clock(q.result.time)
		if (q.state === "new") return q.day === "yesterday" ? "Not played" : "Not started"
		return `Halfway, ${clock(q.ms / 1000, false)}`
	}

	// --- actions
	go(view: View) {
		const from = this.view
		const way = view !== "home" ? "in" : from === "ranking" || from === "account" ? "back" : "shrink"
		motion.travel(way, () => {
			if (view !== "play") this.pause()
			this.leave()
			this.view = view
		})
	}
	open(id: string, view: View = "level") {
		const set = () => {
			this.pause()
			this.leave()
			this.currentId = id
			this.sel = -1
			this.mark = 0
		}
		const fromHome = this.view === "home"
		if (fromHome) flushSync(set) // the pressed card must be the one that grows
		motion.travel(fromHome ? "grow" : "swap", () => {
			if (!fromHome) set()
			this.view = view
		})
	}
	leave() {
		this.sheet = null
		this.noteMode = false
		this.settled = true
		this.ending = this.arriving = false
		this.pressed = 0
	}
	start(before?: () => void) {
		const run = () => {
			before?.()
			if (this.current.day === "yesterday") this.current.replay = true // closed, just for fun
			this.show()
			this.current.state = "running"
			this.touched = Date.now()
			this.sheet = null
			this.view = "play"
		}
		if (this.view === "play") run()
		else motion.travel(this.view === "home" ? "grow" : "swap", run)
	}
	#revealing = 0
	show() {
		this.reveal = true
		clearTimeout(this.#revealing)
		this.#revealing = window.setTimeout(() => (this.reveal = false), 1200)
	}
	pause() {
		const q = this.plays.find((x) => x.state === "running")
		if (q) q.state = "paused"
	}
	toggle() {
		if (this.current.state === "running") this.pause()
		else if (this.current.state === "paused") this.start()
	}
	// The clock runs from the moment the first number is visible, so pausing never gives free time to look
	tick(ms: number) {
		if (this.current.state === "running") {
			this.current.ms += ms
			if (Date.now() - this.touched > AUTO_PAUSE) this.pause()
		}
	}
	replay() {
		this.start(() => {
			const q = this.current
			Object.assign(q, { vals: q.given.slice(), notes: q.given.map(() => []), mistakes: 0, ms: 0, replay: true, replayTime: null })
			this.sel = -1
			this.mark = 0
			this.ending = this.arriving = false
		})
	}
	newGame(size: Size) {
		flushSync(() => (this.pressed = size))
		this.start(() => {
			const id = `normal-${Date.now()}`
			this.pause()
			this.plays = [...this.plays.filter((q) => q.kind !== "normal"), play(id, "normal", size)]
			this.currentId = id
			this.sel = -1
			this.mark = 0
			this.leave()
		})
	}

	// --- playing, with the rules of the real game (Sudoku.svelte)
	pick(i: number) {
		if (this.current.state !== "running") return
		this.touched = Date.now()
		this.sel = i
		if (this.current.vals[i]) this.mark = this.current.vals[i]
	}
	move(x: number, y: number) {
		const n = this.current.size
		if (this.sel < 0) return
		const cx = (this.sel % n) + x
		const cy = Math.floor(this.sel / n) + y
		if (cx >= 0 && cx < n && cy >= 0 && cy < n) this.pick(cy * n + cx)
	}
	usedInBox(num: number) {
		const q = this.current
		return this.sel >= 0 && q.vals.some((v, i) => v === num && boxOf(i, q.size) === boxOf(this.sel, q.size))
	}
	remaining(num: number) {
		const q = this.current
		return q.size - q.vals.filter((v, i) => v === num && v === q.solution[i]).length
	}
	enter(num: number) {
		const q = this.current
		const i = this.sel
		if (i < 0 || q.state !== "running") return
		this.touched = Date.now()
		if (q.vals[i] === q.solution[i]) return
		this.mark = num
		if (this.noteMode && num) {
			q.notes[i] = q.notes[i].includes(num) ? q.notes[i].filter((n) => n !== num) : [...q.notes[i], num]
			return
		}
		if (num && num !== q.solution[i] && num !== q.vals[i]) q.mistakes++
		q.vals[i] = num
		if (num !== q.solution[i]) return
		q.notes[i] = []
		q.notes.forEach((list, j) => {
			if (list.includes(num) && boxOf(j, q.size) === boxOf(i, q.size)) q.notes[j] = list.filter((n) => n !== num)
		})
		if (q.vals.every((v, j) => v === q.solution[j])) this.finish()
		else this.celebrate(i)
	}
	// A finished row, column, box or number lights up, starting at the cell that finished it
	celebrate(i: number) {
		const q = this.current
		const n = q.size
		const all = q.vals.map((_, j) => j)
		const groups = [
			all.filter((j) => Math.floor(j / n) === Math.floor(i / n)),
			all.filter((j) => j % n === i % n),
			all.filter((j) => boxOf(j, n) === boxOf(i, n)),
		].filter((g) => g.every((j) => q.vals[j] === q.solution[j]))
		if (!this.remaining(q.vals[i])) groups.push(all.filter((j) => q.vals[j] === q.vals[i]))
		if (groups.length) this.light(i, groups.flat())
	}
	light(from: number, cells: number[]) {
		this.glow = { id: this.glow.id + 1, cells: new Map(cells.map((j) => [j, apart(from, j, this.current.size)])) }
	}
	// Prototype control: leaves one number to place, so the finish can be felt by hand
	almost() {
		const q = this.current
		const last = q.vals.findLastIndex((v, i) => v !== q.solution[i])
		q.vals = q.solution.map((v, i) => (i === last ? 0 : v))
		this.pick(last)
	}
	finish() {
		const q = this.current
		const time = Math.round(q.ms / 100) / 10
		const from = Math.max(this.sel, 0)
		q.vals = q.solution.slice()
		q.state = "done"
		if (q.replay) q.replayTime = time
		else q.result = { stars: starsFor(q.mistakes), time, mistakes: q.mistakes }
		this.sel = -1
		this.mark = 0
		this.noteMode = false
		this.ending = true
		this.light(from, q.vals.map((_, j) => j))
		window.setTimeout(() => {
			if (!this.ending || this.current !== q || this.view !== "play") return // went elsewhere meanwhile
			motion.travel("swap", () => {
				this.arriving = !q.replay
				this.view = "win"
			})
			window.setTimeout(() => (this.ending = false), motion.ms(700))
		}, motion.ms(430 + 50 * Math.max(...this.glow.cells.values())))
	}
	signIn() {
		this.sheet = "google"
	}
	fromGoogle() {
		this.signedIn = true
		this.sheet = "nickname"
	}
	signOut() {
		Object.assign(this, { signedIn: false, nickname: null, veteran: false })
	}
	setNickname(name: string | null) {
		this.nickname = name
		this.sheet = null
	}
	nameProblem(name: string) {
		const n = name.trim()
		if (!/^[\p{L}\p{N} _-]*$/u.test(n)) return "Use letters, numbers, spaces, - and _ only."
		if (n.length < 3 || n.length > 20) return "Use 3 to 20 characters."
		if (NAMES.some((x) => x.toLowerCase() === n.toLowerCase())) return "Someone already has this Nickname."
		return ""
	}
}
