// PROTOTYPE, never merge. Lets simulated players play thousands of Matches.
// All sections side by side, under a minute: bun simulate.ts
// One section: bun simulate.ts stalling
const here = import.meta.dir;
const section = process.argv[2];
const SECTIONS = ['length4', 'length6', 'length8', 'length9', 'one6', 'one9', 'boards4', 'boards6', 'boards9', 'stalling', 'score6', 'score9', 'seats6', 'seats9', 'flow'];
if (!section) {
	// At most 8 at a time, to leave the computer usable
	// The longest ones start first
	const waiting = ['boards9', 'boards6', 'boards4', 'score9', 'seats9', ...SECTIONS].filter((name, i, all) => all.indexOf(name) === i);
	const texts: Record<string, string> = {};
	await Promise.all(Array.from({ length: 8 }, async () => {
		for (let name; (name = waiting.shift()); ) texts[name] = await new Response(Bun.spawn(['bun', import.meta.path, name]).stdout).text();
	}));
	for (const name of SECTIONS) console.log(texts[name]);
	process.exit();
}

const page = await Bun.file(here + '/match.html').text().catch(() => '');
const source = page.match(/<script id="engine">([\s\S]*?)<\/script>/)?.[1] ?? (await Bun.file(here + '/engine.js').text());
const Engine = new Function(source + '\nreturn Engine')();

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const share = (a: boolean[]) => Math.round((100 * a.filter(Boolean).length) / a.length) + '%';
const f = (n: number, d = 1) => n.toFixed(d);
const pools: Record<string, any[]> = {};
function boards(size: number, givens: string) {
	const pool = (pools[size + givens] ??= Array.from({ length: 300 }, () => Engine.makeBoard(size, givens)));
	return () => pool[Math.floor(Math.random() * pool.length)];
}
const MIX: Record<number, string[]> = {
	2: ['average', 'average'],
	4: ['strong', 'average', 'average', 'beginner'],
	8: ['strong', 'strong', 'average', 'average', 'average', 'average', 'beginner', 'beginner']
};
const shuffled = (a: any[]) => a.map((x) => [Math.random(), x]).sort((x: any, y: any) => x[0] - y[0]).map((x) => x[1]);
const base = { kind: 'score', size: 9, givens: 'normal', lives: 3, numbers: 1, marks: 'open', limit: 'three', seconds: 0, full: 'lives', points: 'one', penalty: 1, where: 'any', equal: true };
function run(rules: any, seats: any[] | number, count = 500, mix = true) {
	const all = { ...base, ...rules };
	const next = boards(all.size, all.givens);
	return Array.from({ length: count }, () => {
		const players = typeof seats === 'number' ? MIX[seats].map((skill) => ({ skill })) : seats;
		const order = mix ? shuffled(players) : players;
		return { ...Engine.simulate(all, order, next), order };
	});
}
const turnsOf = (r: any) => r.match.turns;
const minutes = (r: any) => r.seconds / 60;
const wins = (r: any, i: number) => (r.winners.includes(i) ? 1 / r.winners.length : 0);
const winsBy = (runs: any[], test: (seat: any) => boolean) => f(100 * mean(runs.map((r) => r.order.reduce((s: number, seat: any, i: number) => s + (test(seat) ? wins(r, i) : 0), 0))), 0) + '%';
const mistakes = (r: any) => r.match.players.reduce((s: number, p: any) => s + p.mistakes, 0);
const size = +section.at(-1)!;
const rows: any[] = [];
let title = '';

if (section.startsWith('length')) {
	title = 'Length of a Score Match, by numbers per Turn';
	for (const players of [2, 4, 8]) for (const numbers of [1, 3, 'any']) {
		const runs = run({ size, numbers }, players);
		rows.push({ size, players, 'numbers a Turn': numbers, Turns: f(mean(runs.map(turnsOf)), 0), 'Turns each': f(mean(runs.map((r) => turnsOf(r) / players))), 'live minutes': f(mean(runs.map(minutes))), 'wait between Turns, s': f(mean(runs.map((r) => (r.seconds / turnsOf(r)) * (players - 1))), 0), 'filled by one player': f(mean(runs.map((r) => 100 * Math.max(...r.match.players.map((p: any) => p.correct)) / r.match.givens.filter((n: number) => !n).length)), 0) + '%' });
	}
}
const PRESSURE: [string, any][] = [['as planned', {}], ['few Givens', { givens: 'few' }], ['15 s', { seconds: 15 }], ['near the last number', { where: 'near' }], ['box picked by the last player', { where: 'sent' }], ['picked box, 30 s', { where: 'sent', seconds: 30 }], ['picked box, 30 s, few Givens', { where: 'sent', seconds: 30, givens: 'few' }]];
if (section.startsWith('one')) {
	title = 'Survival on one board: is it decided before the board is full?';
	for (const players of [2, 4, 8]) for (const lives of [1, 3]) for (const [name, extra] of PRESSURE) {
		const runs = run({ kind: 'survival', size, lives, ...extra }, players, 300);
		rows.push({ size, players, lives, rules: name, decided: share(runs.map((r) => !r.aliveAtFull)), 'nobody out': share(runs.map((r) => r.aliveAtFull === players)), 'alive at the end': f(mean(runs.map((r) => r.aliveAtFull ?? 1))), 'shared win': share(runs.map((r) => r.winners.length > 1)), 'Mistakes per 100 Turns': f(100 * mean(runs.map((r) => mistakes(r) / turnsOf(r)))) });
	}
}
if (section.startsWith('boards')) {
	title = 'Survival that goes on with new boards until one is left';
	for (const players of [2, 4, 8]) for (const lives of [1, 2, 3]) for (const [name, extra] of [...PRESSURE.filter(([n]) => ['as planned', 'near the last number', 'picked box, 30 s', 'picked box, 30 s, few Givens'].includes(n)), ['faster every board', { seconds: 'faster' }], ['picked box, faster', { where: 'sent', seconds: 'faster' }]] as any) {
		const runs = run({ kind: 'survival', size, lives, full: 'board', ...extra }, players, 120);
		rows.push({ size, players, lives, rules: name, boards: f(mean(runs.map((r) => r.match.boards))), Turns: f(mean(runs.map(turnsOf)), 0), 'live minutes': f(mean(runs.map(minutes)), 0), 'longest 10%': f(runs.map(minutes).sort((a, b) => a - b)[108], 0), 'first one out after': f(100 * mean(runs.map((r) => Math.min(...r.match.players.filter((p: any) => p.out).map((p: any) => p.outAt)) / turnsOf(r))), 0) + '%', 'strong wins': players > 2 ? winsBy(runs, (s) => s.skill === 'strong') : '-', 'beginner wins': players > 2 ? winsBy(runs, (s) => s.skill === 'beginner') : '-' });
	}
}
if (section === 'stalling') {
	title = 'Stalling, 4 equal players on 6×6: some write Open Pencil Marks whenever they may';
	for (const kind of ['survival', 'score']) for (const limit of ['none', 'relay', 'three', 'one']) for (const count of [0, 1, 4]) {
		const seats = Array.from({ length: 4 }, (_, i) => ({ skill: 'average', stalls: i < count, isFirst: i === 0 }));
		const runs = run({ kind, limit, size: 6, lives: 2, full: 'board', where: 'any' }, seats, 300);
		rows.push({ kind, limit, stallers: count, Turns: f(mean(runs.map(turnsOf)), 0), 'Turns with marks': f(100 * mean(runs.map((r) => r.match.players.reduce((s: number, p: any) => s + p.markTurns, 0) / turnsOf(r))), 0) + '%', 'staller wins (fair: 25%)': count === 1 ? winsBy(runs, (s) => s.isFirst) : '-' });
	}
}
if (section.startsWith('score')) {
	title = 'Score Match: shared wins, when it is decided, luck of the order, and skill';
	for (const players of [2, 4]) for (const points of ['one', 'lines', 'box']) for (const [name, extra] of [['order as it comes', { equal: false }], ['equal Turns', {}], ['equal Turns, Mistake costs 0', { penalty: 0 }], ['equal Turns, one bonus a number', { oneBonus: true }], ['equal Turns, picked box', { where: 'sent' }], ['equal Turns, picked box, one bonus', { where: 'sent', oneBonus: true }], ['equal Turns, 3 numbers', { numbers: 3 }]] as any) {
		const equal = run({ size, points, ...extra }, Array.from({ length: players }, () => ({ skill: 'average' })), 500, false);
		const mixed = run({ size, points, ...extra }, players === 2 ? [{ skill: 'strong' }, { skill: 'beginner' }] : 4);
		rows.push({ size, players, points, rules: name, 'shared win': share(equal.map((r) => r.winners.length > 1)), 'decided after': f(100 * mean(equal.filter((r) => r.winners.length === 1).map((r) => r.decided)), 0) + '%', 'wins by seat': Array.from({ length: players }, (_, i) => f(100 * mean(equal.map((r) => wins(r, i))), 0)).join('/'), 'strong wins': winsBy(mixed, (s) => s.skill === 'strong'), 'beginner wins': winsBy(mixed, (s) => s.skill === 'beginner') });
	}
}
if (section.startsWith('seats')) {
	title = 'Helping the next player: does it matter who sits before you? Wins by seat';
	for (const [name, rules] of [['score, 1 each', {}], ['score, lines', { points: 'lines' }], ['score, lines, picked box', { points: 'lines', where: 'sent' }], ['survival, 2 Lives, new boards', { kind: 'survival', lives: 2, full: 'board' }], ['survival, 2 Lives, new boards, picked box', { kind: 'survival', lives: 2, full: 'board', where: 'sent', seconds: 30 }]] as any) {
		const seats = (skills: string[]) => { const runs = run({ size, ...rules }, skills.map((skill) => ({ skill })), 600, false); return skills.map((_, i) => f(100 * mean(runs.map((r) => wins(r, i))), 0)).join(' / '); };
		rows.push({ size, rules: name, 'four average': seats(['average', 'average', 'average', 'average']), 'beginner, then 3 average': seats(['beginner', 'average', 'average', 'average']), 'strong, then 3 average': seats(['strong', 'average', 'average', 'average']) });
	}
}
if (section === 'flow') {
	title = 'How many certain numbers can the player choose from?';
	for (const givens of ['normal', 'few']) for (const where of ['any', 'near', 'sent']) for (const size of [4, 6, 8, 9]) {
		const runs = run({ size, givens, where, marks: 'secret' }, 4, 200);
		const at = (part: number) => f(mean(runs.map((r) => r.choices[Math.floor(part * (r.choices.length - 1))])));
		const turns = (test: (c: number) => boolean) => f(100 * mean(runs.map((r) => mean(r.choices.map((c: number) => (test(c) ? 1 : 0))))), 0) + '%';
		rows.push({ size, givens, where, start: at(0), halfway: at(0.5), 'near the end': at(0.8), 'Turns with none': turns((c) => !c), 'Turns with 1 or 2': turns((c) => c > 0 && c < 3) });
	}
}
console.log(`\n# ${title}`);
console.table(rows);
