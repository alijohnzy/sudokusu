// PROTOTYPE, never merge. The figures behind the rules of Survival and of a Score Match.
// Everything, about 20 seconds: bun rules.ts > results-rules.txt
// One part: bun rules.ts lives 9 4
const PARTS = [
	...['6 2', '6 4', '8 4', '8 8', '9 2', '9 4', '9 8'].map((p) => 'extra ' + p),
	...['6 2', '6 4', '8 4', '8 8', '9 2', '9 4', '9 8'].map((p) => 'ties ' + p),
	...['6 2', '6 3', '6 4', '8 6', '8 8', '9 2', '9 4', '9 6', '9 8'].map((p) => 'order ' + p),
	...['6 2', '6 4', '9 2', '9 4'].map((p) => 'wait ' + p),
	...['6 2', '6 4', '9 2', '9 4', '9 8'].map((p) => 'lives ' + p)
];
const TITLES: Record<string, string> = {
	extra: 'After how many correct numbers does the Extra Move come?',
	ties: 'How often is the first place shared, and what still decides?',
	order: 'Does the seat decide who wins? Wins by seat, in %',
	wait: 'Writing Open Pencil Marks instead of helping the next player',
	lives: 'Survival: how often is somebody out? "fewer": whoever hits a blocked key notices the slip'
};
const [, , section, s, p] = process.argv;
if (!section) {
	const waiting = [...PARTS];
	const results: Record<string, any[]> = {};
	// At most 6 at a time, to leave the computer usable
	await Promise.all(Array.from({ length: 6 }, async () => {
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

if (section === 'extra') for (const power of [3, 2, 1]) {
	const runs = run({ power }, 1000);
	const all = runs.flatMap((r) => r.match.players);
	rows.push({ size, players, after: power, Turns: mean(runs.map((r) => r.match.turns)).toFixed(1), 'Turns each': mean(runs.map((r) => r.match.turns / players)).toFixed(1), 'Extra Moves each': mean(all.map((q) => q.extraMoves)).toFixed(2), 'players who got one': pct(mean(all.map((q) => +(q.extraMoves > 0)))) });
}
if (section === 'ties') {
	const runs = run({}, 2000);
	const best = (list: any[], value: (q: any) => number) => list.filter((q) => value(q) === Math.max(...list.map(value)));
	const biggest = (r: any) => (q: any) => Math.max(0, ...r.match.log.filter((e: any) => e.correct && r.match.players[e.player] === q).map((e: any) => e.opened.length + 1));
	const left = (value: (r: any) => (q: any) => number) => pct(mean(runs.map((r) => +(best(r.match.winners, value(r)).length > 1))));
	rows.push({ size, players, 'highest Score shared': pct(mean(runs.map(isShared))), 'then fewer Mistakes': left(() => (q) => -q.mistakes), 'then biggest Combo': left(biggest) });
}
if (section === 'order') for (const order of ['', 'random', 'agreed']) {
	const runs = run({ order }, 2000);
	const seats = Array.from({ length: players }, (_, i) => Math.round(100 * mean(runs.map((r) => wins(r, i)))));
	rows.push({ size, players, order: order || 'the same all the time', fair: Math.round(100 / players), 'wins by seat': seats.join('/'), best: Math.max(...seats), worst: Math.min(...seats) });
}
if (section === 'wait') for (const limit of ['none', 'relay', 'own']) for (const who of ['one waits', 'everyone waits', 'one only writes marks']) {
	const runs = run({ marks: 'open', limit }, 300, () =>
		Array.from({ length: players }, (_, i) => ({ skill: 'average', isFirst: !i, waits: who === 'everyone waits' || (!i && who === 'one waits'), stalls: !i && who === 'one only writes marks' }))
			.map((seat) => [Math.random(), seat] as const).sort((a, b) => a[0] - b[0]).map(([, seat]) => seat)
	);
	rows.push({ size, players, limit, who, Turns: Math.round(mean(runs.map((r) => r.match.turns))), 'not over after 400 Turns': pct(mean(runs.map((r) => +!r.match.winners))), 'that player wins': who === 'everyone waits' ? '-' : pct(mean(runs.map((r) => wins(r, r.seats.findIndex((seat: any) => seat.isFirst))))), fair: pct(1 / players) });
}
if (section === 'lives') for (const lives of [1, 2, 3]) for (const pad of ['same', 'fewer']) {
	const runs = run({ kind: 'survival', lives, pad }, 1500);
	const all = runs.flatMap((r) => r.match.players.map((q: any, i: number) => ({ ...q, skill: r.seats[i].skill, turns: r.match.turns })));
	const out = (skill: string) => pct(mean(all.filter((q) => q.skill === skill).map((q) => +q.out)));
	const score = (q: any) => q.score;
	rows.push({ size, players, lives, slips: pad, 'somebody out': pct(mean(runs.map((r) => +r.match.players.some((q: any) => q.out)))), 'strong out': out('strong'), 'average out': out('average'), 'beginner out': out('beginner'), 'only one left': pct(mean(runs.map((r) => +(r.match.players.filter((q: any) => !q.out).length === 1)))), 'only watches this part of the Match': pct(mean(all.filter((q) => q.out).map((q) => 1 - q.outAt / q.turns))), 'highest Score was out': pct(mean(runs.map((r) => +(Math.max(...r.match.players.map(score)) > Math.max(...r.match.players.filter((q: any) => !q.out).map(score)))))) });
}
if (process.argv[5]) console.log(JSON.stringify(rows));
else console.table(rows);
