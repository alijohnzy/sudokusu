// PROTOTYPE, never merge. When does a new player meet each thing in their first Match?
// Run: bun src/lib/rules/prototype/first-match.ts
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('./watching.html', import.meta.url), 'utf8');
const source = html.split('<script id="engine">')[1].split('</script>')[0];
const Engine = new Function(`${source}; return Engine;`)();

const GAMES = 400;
const THINGS = ['a new Round', 'own Combo', "somebody's Combo", 'own Mistake', "somebody's Mistake", 'Extra Move ready', 'Extra Move used'] as const;
const middle = (list: number[]) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];
for (const [size, count, slip] of [[6, 2, 0.1], [6, 4, 0.1], [9, 2, 0.1], [9, 4, 0.1], [9, 8, 0.1]]) {
	const first = new Map(THINGS.map((thing) => [thing, [] as number[]]));
	const turns: number[] = [];
	const before: number[] = [];
	const atOnce: number[] = [];
	for (let game = 0; game < GAMES; game++) {
		Engine.seed(game * 7919 + size * 31 + count);
		const match = Engine.newMatch({ kind: 'score', size, lives: 1, marks: 'secret', seconds: 60 }, Array.from({ length: count }, (_, i) => `P${i}`));
		const me = 0;
		let mine = 0, all = 0;
		const met = new Set<string>();
		const perTurn = new Map<number, number>();
		const meet = (thing: (typeof THINGS)[number]) => {
			if (met.has(thing)) return;
			met.add(thing);
			first.get(thing)!.push(mine);
			perTurn.set(all, (perTurn.get(all) ?? 0) + 1);
		};
		while (!match.winners) {
			const isMine = match.turn === me;
			if (isMine && match.second === null) { if (!mine) before.push(all); mine++; }
			if (match.round > 1) meet('a new Round');
			if (isMine && match.players[me].charge >= 2) meet('Extra Move ready');
			const event = Engine.play(match, Engine.think(match, slip));
			all++;
			if (event.isSecond && isMine) meet('Extra Move used');
			if (event.opened?.length) { meet("somebody's Combo"); if (isMine) meet('own Combo'); }
			if (event.earned < 0) { meet("somebody's Mistake"); if (isMine) meet('own Mistake'); }
		}
		turns.push(mine);
		atOnce.push(Math.max(...perTurn.values()));
	}
	console.log(`\n${size}×${size}, ${count} players: ${middle(turns)} own Turns, ${middle(before)} Turns of others before the first one (at most ${Math.max(...before)})`);
	for (const [thing, list] of first) console.log(`  ${thing.padEnd(20)} in ${String(Math.round((100 * list.length) / GAMES)).padStart(3)}% of the Matches, usually ${list.length ? `around own Turn ${middle(list)}` : '-'}`);
	console.log(`  most new things in one Turn: ${middle(atOnce)}, at worst ${Math.max(...atOnce)}`);
}
