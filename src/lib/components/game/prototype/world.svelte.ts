// PROTOTYPE, never merge. A pretended backend: Matches, other players and time, all in memory.
import { flushSync, tick } from 'svelte';

export const ME = 'Lemon Otter';
export const MINUTE = 60;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export interface Person {
	name: string;
	colour: number;
	/** Has the waiting page open */
	isHere: boolean;
}
export interface Settings {
	kind: 'score' | 'survival';
	size: 6 | 8 | 9;
	symbols: string;
	marks: 'secret' | 'open';
	seconds: number;
	lives: number;
}
export interface Match extends Settings {
	code: string;
	creator: string;
	people: Person[];
	state: 'open' | 'running' | 'finished' | 'closed';
	/** Whose Turn it is */
	turn: string;
	/** When the Turn ends, or the Invite closes */
	end: number;
	/** How many Turns the player has not seen yet */
	news: number;
	/** The player missed their last Turn */
	hasMissed: boolean;
	/** Who wants to play again */
	askedBy: string | null;
	removed: string[];
}

export const FIRST: Settings = {
	kind: 'score',
	size: 9,
	symbols: 'Numbers',
	marks: 'secret',
	seconds: DAY,
	lives: 1
};

export const KINDS = [
	{ value: 'score', name: 'Score Match', text: 'The highest Score wins' },
	{ value: 'survival', name: 'Survival', text: 'Out without Lives' }
] as const;
export const SIZES = [
	{ value: 6, name: '6×6', text: '2 to 4 players' },
	{ value: 8, name: '8×8', text: '2 to 8 players' },
	{ value: 9, name: '9×9', text: '2 to 8 players' }
] as const;
/** Only examples. Which ones come first is a ticket of its own. */
export const SYMBOLS = [
	{ value: 'Numbers', name: '1 2 3', text: 'Numbers' },
	{ value: 'Letters', name: 'A B C', text: 'Letters' },
	{ value: 'Greek', name: 'α β γ', text: 'Greek' },
	{ value: 'Shapes', name: '▲ ● ■', text: 'Shapes' }
] as const;
export const MARKS = [
	{ value: 'secret', name: 'Secret', text: 'Only you see yours' },
	{ value: 'open', name: 'Open', text: 'Everyone sees them, and they take a Turn' }
] as const;
export const TIMES = [
	{ value: MINUTE, name: '1 minute' },
	{ value: 5 * MINUTE, name: '5 minutes' },
	{ value: DAY, name: '1 day' },
	{ value: 3 * DAY, name: '3 days' }
] as const;

export const isQuick = (match: Settings) => match.seconds < DAY;
export const mostPlayers = (match: Settings) => (match.size === 6 ? 4 : 8);
export const kindName = (match: Settings) => (match.kind === 'score' ? 'Score Match' : 'Survival');
export const titleOf = (match: Settings) => `${match.size}×${match.size} ${kindName(match)}`;
export const timeName = (seconds: number) => TIMES.find(({ value }) => value === seconds)!.name;
export const livesName = (lives: number) => (lives === 1 ? '1 Life' : `${lives} Lives`);
export const marksName = (match: Settings) =>
	match.marks === 'secret' ? 'Secret Pencil Marks' : 'Open Pencil Marks';

/** Such as "Ada, Ben and 2 others" */
export function list(names: string[], most = 3) {
	if (names.length > most)
		names = [...names.slice(0, most - 1), `${names.length - most + 1} others`];
	return names.length < 2
		? (names[0] ?? '')
		: `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}
export const othersIn = (match: Match) =>
	match.people.filter(({ name }) => name !== ME).map(({ name }) => name);
export const isIn = (match: Match) => match.people.some(({ name }) => name === ME);

type Page = 'start' | 'matches' | 'create' | 'invite' | 'match';
type Window =
	'sign-in' | 'nickname' | 'code' | 'together' | 'limit' | 'missing' | 'remove' | 'leave' | null;
export type Look = 'A' | 'B' | 'C';

class World {
	now = $state(Date.now());
	page = $state<Page>('start');
	window = $state<Window>(null);
	/** What the player wanted before signing in */
	wish: (() => void) | null = null;
	/** Who the creator is about to remove */
	person = $state('');
	/** Words of the prototype itself */
	note = $state<string | null>(null);
	countdown = $state(0);
	/** The button that the page grows out of */
	shared = $state<string | null>(null);

	isSignedIn = $state(true);
	/** Null for a hidden player */
	nickname = $state<string | null>(ME);
	colour = 0;
	isOnline = $state(true);
	isIPhone = $state(false);
	/** Playing alone: whether this device has unfinished games */
	hasPlayed = $state(true);

	matches = $state<Match[]>([]);
	code = $state('');
	settings = $state<Settings>({ ...FIRST });

	look = $state<{ start: Look; create: Look; invite: Look }>({
		start: 'B',
		create: 'B',
		invite: 'A'
	});
	waysIn = $state<'two' | 'one'>('two');

	current = $derived(this.matches.find(({ code }) => code === this.code));
	/** Only the ones on the player's list */
	mine = $derived(
		this.matches
			.filter((match) => (match.askedBy ? true : isIn(match)) && match.state !== 'closed')
			.map((match) => ({ match, ...stateOf(match) }))
			.sort((a, b) => a.rank - b.rank || a.match.end - b.match.end)
	);
	/** What counts for the limit */
	active = $derived(
		this.mine.filter(({ match }) => isIn(match) && match.state !== 'finished').length
	);

	#timers: ReturnType<typeof setTimeout>[] = [];
	#arriving: string[] = [];

	constructor() {
		setInterval(() => (this.now = Date.now()), 250);
	}
	later(ms: number, action: () => void) {
		this.#timers.push(setTimeout(action, ms));
	}
	clear() {
		this.#timers.forEach(clearTimeout);
		this.#timers = [];
		this.#arriving = [];
		this.window = this.note = this.wish = this.shared = null;
		this.countdown = 0;
	}
	say(note: string) {
		this.note = note;
	}

	/** Changes the page the way the game does: the button grows into it */
	async go(page: Page, shared: string | null = this.shared) {
		const change = () => {
			this.page = page;
			this.window = null;
			this.note = null;
			flushSync();
			document.getElementById('scroller')?.scrollTo(0, 0);
		};
		if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches)
			return change();
		this.shared = shared;
		await tick();
		document.startViewTransition(change);
	}

	open(match: Match) {
		this.code = match.code;
		this.go(match.state === 'open' || match.askedBy ? 'invite' : 'match', match.code);
	}

	// ---------- Signing in ----------

	/** Everything in a Match needs an account and a Nickname */
	need(wish: () => void) {
		this.wish = wish;
		if (!this.isSignedIn) this.window = 'sign-in';
		else if (!this.nickname) this.window = 'nickname';
		else {
			this.window = this.wish = null;
			wish();
		}
	}
	google() {
		this.window = null;
		this.note =
			'Google asks which account to use. Then the page loads again, and the game still knows what you wanted.';
		this.later(2600, () => {
			this.note = null;
			this.isSignedIn = true;
			this.need(this.wish ?? (() => {}));
		});
	}

	// ---------- Creating and joining ----------

	/** From the start page to the settings */
	newMatch() {
		if (this.active >= 10) this.window = 'limit';
		else this.go('create', 'new-match');
	}
	create() {
		this.need(() => {
			const code = 'K7RM4P';
			this.matches = this.matches.filter((match) => match.code !== code);
			this.matches.push(make({ ...$state.snapshot(this.settings), code, creator: ME }, []));
			this.code = code;
			this.go('invite');
		});
	}
	/** False when there is no such Match */
	enter(text: string) {
		const code = text
			.toUpperCase()
			.replace(/.*\/MATCH\//, '')
			.replace(/[^A-Z0-9]/g, '');
		const match = this.matches.find((m) => m.code === code);
		if (!match) return false;
		this.code = code;
		this.go(isIn(match) && match.state !== 'open' ? 'match' : 'invite', 'enter-code');
		return true;
	}
	join(colour?: number) {
		this.need(() => {
			const match = this.current!;
			if (isIn(match)) return;
			if (this.active >= 10) return (this.window = 'limit');
			const taken = match.people.map((person) => person.colour);
			const free = [colour ?? this.colour, 0, 1, 2, 3, 4, 5, 6, 7].find((c) => !taken.includes(c))!;
			match.people.push({ name: ME, colour: free, isHere: true });
			match.askedBy = null;
		});
	}
	/** Says yes to "Play again". At the limit, the page stays and says why. */
	accept(match: Match) {
		this.code = match.code;
		this.join();
		if (isIn(match)) this.go('invite', match.code);
	}
	refuse(match: Match) {
		this.matches = this.matches.filter((m) => m !== match);
	}
	pick(colour: number) {
		const person = this.current!.people.find(({ name }) => name === ME);
		if (!person) return this.join(colour);
		this.colour = person.colour = colour;
	}
	leave() {
		const match = this.current!;
		if (match.creator === ME) {
			this.matches = this.matches.filter((m) => m !== match);
			return this.go('start');
		}
		match.people = match.people.filter(({ name }) => name !== ME);
		this.window = null;
	}
	remove() {
		const match = this.current!;
		match.people = match.people.filter(({ name }) => name !== this.person);
		match.removed.push(this.person);
		this.window = null;
	}
	share(what: 'link' | 'code') {
		const match = this.current!;
		navigator.clipboard
			?.writeText(what === 'code' ? match.code : `https://sudokusu.app/match/${match.code}`)
			.catch(() => {});
		this.note =
			what === 'code'
				? `${match.code} is copied.`
				: `The phone asks where to send it: “Join my ${titleOf(match)} on SudokuSu: sudokusu.app/match/${match.code}”. Soon the first ones join.`;
		this.later(4500, () => (this.note = null));
		if (what === 'link') this.arrive(['Ada', 'Ben', 'Zoe']);
	}
	/** Others join one after the other */
	arrive(names: string[], first = 2500) {
		const match = this.current!;
		names = names.filter(
			(name) => !this.#arriving.includes(name) && !match.people.some((p) => p.name === name)
		);
		this.#arriving.push(...names);
		names.forEach((name, i) =>
			this.later(first + i * 2200, () => {
				const taken = match.people.map(({ colour }) => colour);
				if (taken.length >= mostPlayers(match) || match.state !== 'open') return;
				match.people.push({
					name,
					colour: [1, 2, 3, 4, 5, 6, 7, 0].find((c) => !taken.includes(c))!,
					isHere: true
				});
			})
		);
	}

	// ---------- Starting ----------

	start() {
		const match = this.current!;
		if (isQuick(match) && match.people.some(({ isHere }) => !isHere)) this.window = 'missing';
		else this.begin();
	}
	begin() {
		const match = this.current!;
		this.window = null;
		if (isQuick(match)) match.people = match.people.filter(({ isHere }) => isHere);
		if (match.people.length < 2) return;
		const run = () => {
			this.countdown = 0;
			match.state = 'running';
			match.turn = match.people.at(-1)!.name;
			match.end = Date.now() + match.seconds * 1000;
			this.go('match');
		};
		if (!isQuick(match)) return run();
		const step = (n: number) => {
			this.countdown = n;
			this.later(1000, () => (n > 1 ? step(n - 1) : run()));
		};
		step(3);
	}
	/** The player takes their Turn, and the next one follows */
	play() {
		const match = this.current!;
		match.turn = othersIn(match)[0];
		match.end = Date.now() + match.seconds * 1000;
		match.news = 0;
		match.hasMissed = false;
		this.go('start');
	}
}

/** Who has the first Turn, during the countdown */
export function firstName(match: Match) {
	const { name } = match.people.at(-1)!;
	return name === ME ? 'You start' : `${name} starts`;
}

let made = 0;
/** Player names, with a ? behind those who do not have the page open */
export function make(changes: Partial<Match>, others: string[]): Match {
	const people = others.map((text, i) => ({
		name: text.replace('?', ''),
		colour: (i + 1) % 8,
		isHere: !text.endsWith('?')
	}));
	const settings = { ...FIRST, ...changes };
	const isMine = changes.creator === ME;
	if (isMine) people.unshift({ name: ME, colour: 0, isHere: true });
	return {
		code: `TEST${++made}`,
		creator: others[0],
		state: 'open',
		turn: ME,
		end: Date.now() + 6.4 * DAY * 1000,
		news: 0,
		hasMissed: false,
		askedBy: null,
		removed: [],
		...settings,
		people
	};
}
/** One that the player is in */
export function mine(changes: Partial<Match>, others: string[]): Match {
	const match = make(changes, others);
	if (!isIn(match)) match.people.push({ name: ME, colour: 0, isHere: true });
	return match;
}

export type State = 'turn' | 'ask' | 'over' | 'ready' | 'open' | 'wait';
/** What a Match on the list wants from the player. The first ones matter most. */
function stateOf(match: Match): { state: State; rank: number } {
	const states: State[] = ['turn', 'ask', 'over', 'ready', 'open', 'wait'];
	const state = ((): State => {
		if (match.askedBy) return 'ask';
		if (match.state === 'finished') return 'over';
		if (match.state === 'running') return match.turn === ME ? 'turn' : 'wait';
		return match.creator === ME && match.people.length > 1 ? 'ready' : 'open';
	})();
	return { state, rank: states.indexOf(state) };
}

export const world = new World();

/** Such as "0:42", "35 min", "5 h" or "2 days" */
export function left(match: Match) {
	const seconds = Math.max(0, Math.ceil((match.end - world.now) / 1000));
	if (seconds < 5 * MINUTE + 1 && match.seconds < DAY)
		return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
	if (seconds < 2 * HOUR) return `${Math.ceil(seconds / 60)} min`;
	return seconds < 2 * DAY
		? `${Math.floor(seconds / HOUR)} h`
		: `${Math.floor(seconds / DAY)} days`;
}
export const isLate = (match: Match) =>
	match.end - world.now < Math.min(match.seconds / 8, 3 * HOUR) * 1000;
export const news = (count: number) => (count === 1 ? '1 new Turn' : `${count} new Turns`);
