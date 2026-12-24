// PROTOTYPE, never merge. What it brings to let the time of a Turn run out on purpose.
// Everything, under a minute: bun missing.ts > results-missing.txt
// One part: bun missing.ts one 9 4
const PARTS = ['one', 'free', 'everyone', 'survival'].flatMap((name) => ['6 2', '6 4', '9 2', '9 4', '9 8'].map((p) => name + ' ' + p));
const TITLES: Record<string, string> = {
	one: 'One player misses a Turn whenever a number leaves the next player that much more than it earns, never twice in a row',
	free: 'The same, as often in a row as they like',
	everyone: 'Everyone does it, or writes Open Pencil Marks instead whenever that is allowed',
	survival: 'Survival with 1 Life: one player misses a Turn instead of guessing'
};
const [, , section, s, p] = process.argv;
if (!section) {
	// The longest ones start first, at most 8 at a time
	const waiting = [...PARTS].sort((a, b) => +b.startsWith('everyone') - +a.startsWith('everyone'));
	const results: Record<string, any[]> = {};
	await Promise.all(Array.from({ length: 8 }, async () => {
		for (let part; (part = waiting.shift()); ) results[part] = JSON.parse(await new Response(Bun.spawn(['bun', import.meta.path, ...part.split(' '), 'json']).stdout).text());
	}));
	for (const [name, title] of Object.entries(TITLES)) {
		console.log('\n# ' + title);
		console.table(PARTS.filter((part) => part.startsWith(name + ' ')).flatMap((part) => results[part]));
	}
	process.exit();
}

const page = await Bun.file(import.meta.dir + '/match.html').text();
let source = page.match(/<script id="engine">([\s\S]*?)<\/script>/)![1];
/** Adds what the page cannot do, and fails when the page has changed too much. */
function patch(from: string, to: string) {
	if (source.split(from).length !== 2) throw new Error('Not there once: ' + from.slice(0, 60));
	source = source.replace(from, () => to);
}
patch('const MAX_TURNS = 3000;', 'const MAX_TURNS = 400;');
// order: the same all the time, 'random' every Round, or 'agreed': random, nobody twice in a row, two players alternate
patch(
	`do match.turn = (match.turn + 1) % match.players.length;
		while (match.players[match.turn].out);`,
	`const isIn = (i) => !match.players[i].out;
		const last = match.turn;
		if (!rulesOrder(match)) { do match.turn = (match.turn + 1) % match.players.length; while (!isIn(match.turn)); }
		else do {
			if (!match.queue.length) {
				const all = match.players.map((_, i) => i);
				do match.queue = shuffle([...all]);
				while (match.rules.order === 'agreed' && all.filter(isIn).length > 1 && match.queue.find(isIn) === last);
			}
			match.turn = match.queue.shift();
		} while (!isIn(match.turn));`
);
patch('function endTurn(', `const rulesOrder = (match) => match.players.length > 2 && match.rules.order;
	function endTurn(`);
patch('log: [],', 'log: [], queue: names.map((_, i) => i).slice(1),');
// limit 'own': after a Turn with marks, that player's next Turn has to be a number
patch('match.lastWasMarks = isMarks;', 'match.lastWasMarks = isMarks; match.players[match.turn].wroteLast = isMarks;');
patch(`if (limit === 'relay') return !match.lastWasMarks;`, `if (limit === 'relay') return !match.lastWasMarks;
		if (limit === 'own') return !match.players[match.turn].wroteLast;`);
// waits: writes marks when a number would give the next player more than it earns
patch('stalls = false })', 'stalls = false, waits = false })');
patch(
	`if (mayDeclare(match)) {
				// Uses`,
	`if (waits && mayMark(match) && worth(match, choice.cell) < leaves(match, choice.cell))
				return { action: { type: 'marks', cell: markCell ?? closest(false), numbers: [] }, seconds: 5, kind: 'wait' };
			if (mayDeclare(match)) {
				// Uses`
);
// misses: lets the time run out when a number leaves the next player at least this much more than it earns
// skipsGuess: lets the time run out instead of guessing
// inARow: how many missed Turns in a row are possible without being out
patch('stalls = false, waits = false })', 'stalls = false, waits = false, misses, skipsGuess = false })');
patch('match.log.push(event);', `match.log.push(event);
		if (action.type === 'stop') player.missed = (player.missed ?? 0) + 1;
		else if (action.type !== 'declare') player.missed = 0;`);
// A missed Turn does not pay the number that is owed after Open Pencil Marks
patch('match.players[match.turn].wroteLast = isMarks;', 'if (!match.players[match.turn].missed) match.players[match.turn].wroteLast = isMarks;');
patch(
	`if (mayDeclare(match)) {
				// Uses`,
	`if (misses !== undefined && mayMiss(match) && leaves(match, choice.cell) - worth(match, choice.cell) >= misses)
				return { action: { type: 'stop' }, seconds: 5, kind: 'miss' };
			if (mayDeclare(match)) {
				// Uses`
);
patch(`if (match.entered) return { action: { type: 'stop' }`, `if (skipsGuess && mayMiss(match)) return { action: { type: 'stop' }, seconds: patience, kind: 'miss' };
		if (match.entered) return { action: { type: 'stop' }`);
patch('function endTurn(', `const mayMiss = (match) => (match.players[match.turn].missed ?? 0) < match.rules.inARow;
	function endTurn(`);
const Engine = new Function(source + '\nreturn Engine')();

const size = +s;
const players = +p;
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const pct = (n: number) => (Number.isNaN(n) ? '-' : Math.round(100 * n) + '%');
const boards = Array.from({ length: 300 }, () => Engine.makeBoard(size, 'normal'));
/** The agreed rules */
const RULES = { kind: 'score', size, givens: 'normal', lives: 1, numbers: 1, marks: 'secret', limit: 'none', seconds: 0, full: 'score', points: 'one', penalty: 1, where: 'any', equal: false, combo: true, power: 2, pad: 'same', order: 'agreed' };
/** 1 in 4 is strong, 1 in 4 a beginner */
const anyone = () => Array.from({ length: players }, () => ({ skill: Math.random() < 0.25 ? 'strong' : Math.random() < 1 / 3 ? 'beginner' : 'average' }));
const run = (rules: any, count: number, seats: () => any[] = anyone) =>
	Array.from({ length: count }, () => {
		const chosen = seats();
		return { ...Engine.simulate({ ...RULES, ...rules }, chosen, () => boards[Math.floor(Math.random() * boards.length)]), seats: chosen };
	});
const wins = (r: any, i: number) => (r.winners.includes(i) ? 1 / r.winners.length : 0);
const isShared = (r: any) => +(r.winners.length > 1);
const rows: any[] = [];
/** The first seat plays like `one`, the others like `rest`, in a random order */
const seats = (one: any, rest: any = {}) => () =>
	Array.from({ length: players }, (_, i) => ({ skill: 'average', isFirst: !i, ...(i ? rest : one) }))
		.map((seat) => [Math.random(), seat] as const).sort((a, b) => a[0] - b[0]).map(([, seat]) => seat);
const first = (r: any) => r.seats.findIndex((seat: any) => seat.isFirst);
const count = (r: any, type: string) => r.match.log.filter((e: any) => e.type === type).length;
const winsOf = (runs: any[]) => ({ 'that player wins': pct(mean(runs.map((r) => wins(r, first(r))))), fair: pct(1 / players) });

if (section === 'one' || section === 'free') for (const misses of [1, 2, 3, 5]) {
	const runs = run({ inARow: section === 'one' ? 1 : Infinity }, 1500, seats({ misses }));
	const own = (r: any) => r.match.log.filter((e: any) => e.type === 'stop' && e.player === first(r)).length / Math.max(1, r.match.players[first(r)].turns);
	rows.push({ size, players, 'leaves this much more': misses, 'misses, of their Turns': pct(mean(runs.map(own))), Turns: Math.round(mean(runs.map((r) => r.match.turns))), ...winsOf(runs) });
}
if (section === 'everyone') for (const inARow of [Infinity, 1]) for (const marks of ['secret', 'open']) {
	const all = { misses: 1, waits: marks === 'open' };
	const runs = run({ inARow, marks, limit: marks === 'open' ? 'own' : 'none' }, 300, seats(all, all));
	rows.push({ size, players, 'missed in a row': inARow === 1 ? '1, then out' : 'any number', 'Pencil Marks': marks, Turns: Math.round(mean(runs.map((r) => r.match.turns))), longest: Math.max(...runs.map((r) => r.match.turns)), 'not over after 400 Turns': pct(mean(runs.map((r) => +!r.match.winners))), 'Turns missed': pct(mean(runs.map((r) => count(r, 'stop') / r.match.turns))), 'Turns with marks': pct(mean(runs.map((r) => count(r, 'marks') / r.match.turns))) });
}
if (section === 'survival') for (const skipsGuess of [false, true]) {
	const runs = run({ kind: 'survival', inARow: 1 }, 3000, seats({ skipsGuess }));
	rows.push({ size, players, 'instead of guessing': skipsGuess ? 'misses the Turn' : 'guesses', ...winsOf(runs) });
}
if (process.argv[5]) console.log(JSON.stringify(rows));
else console.table(rows);
