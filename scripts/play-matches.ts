// Simulated players play whole Matches against "bun run backend", over real connections. They move at
// the same moment, lose their connection, miss Turns, leave, and delete their account. Every Match has
// to end, and everyone has to see the same end. It also counts the calls that a Match needs.
//
//   bun scripts/play-matches.ts [how many Matches] [seconds per Turn]
import { ConvexClient, ConvexHttpClient } from 'convex/browser';
import type { FunctionReturnType } from 'convex/server';
import { api } from '../src/convex/_generated/api.js';
import { findSolution, shuffle, type Cells } from '../src/lib/rules/board.ts';
import {
	canBe,
	hasExtraMove,
	momentsOf,
	MOST_PLAYERS,
	placesIn,
	type Match,
	type Move
} from '../src/lib/rules/match.ts';
import { FIRST_SETTINGS, KINDS, MATCH_SIZES } from '../src/lib/rules/matchSettings.ts';

const [MATCHES = 30, SECONDS = 2] = process.argv.slice(2).map(Number);
/** A Match that takes longer than this hangs, in seconds */
const PATIENCE = 100;

const url = process.env.PUBLIC_CONVEX_URL;
if (!url?.includes('127.0.0.1')) throw new Error('Only for the backend on this computer');

type Board = NonNullable<FunctionReturnType<typeof api.turns.board>>;

const run = Date.now().toString(36).slice(-5);
const chance = (share: number) => Math.random() < share;
const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)];
const wait = (seconds: number) => new Promise((done) => setTimeout(done, seconds * 1000));
const problems: string[] = [];
const counts = { steps: 0, late: 0, mistakes: 0, missed: 0, out: 0, reconnected: 0, deleted: 0 };

/** Somebody with the page of a Match open */
class Player {
	calls = 0;
	board: Board | null = null;
	state = '';
	isGone = false;
	#client: ConvexClient | null = null;
	#token = '';
	#isBusy = false;
	/** So that they think once about each number */
	#handled = '';

	constructor(
		private name: string,
		private code: () => string,
		private solution: () => Cells
	) {}

	async signIn() {
		const http = new ConvexHttpClient(url!);
		this.#token = (await http.mutation(api.testPlayers.signIn, { name: this.name })).accessToken;
		http.setAuth(this.#token);
		const problem = await http.mutation(api.players.setNickname, { nickname: this.name });
		if (problem) throw new Error(`${this.name}: ${problem}`);
		this.#client = this.#connect();
	}

	#connect(): ConvexClient {
		const client = new ConvexClient(url!);
		client.setAuth(async () => this.#token);
		return client;
	}

	/** Every call that Convex would count */
	call: ConvexClient['mutation'] = async (mutation, args) => {
		this.calls++;
		return this.#client!.mutation(mutation, args);
	};

	openPage() {
		const args = { code: this.code() };
		this.#client!.onUpdate(api.matches.show, args, (shown) => {
			this.calls++;
			this.state = shown?.state ?? 'none';
		});
		this.#client!.onUpdate(api.turns.board, args, (board) => {
			this.calls++;
			this.board = board;
			void this.#think();
		});
	}

	async #loseConnection() {
		counts.reconnected++;
		await this.#client!.close();
		await wait(Math.random() * 2 * SECONDS);
		this.#client = this.#connect();
		this.openPage();
	}

	async #think(): Promise<void> {
		if (this.#isBusy || this.isGone || !this.board) return;
		const { game } = this.board;
		const { code, me } = { code: this.code(), me: this.number };
		const now = `${game.turn} ${game.second}`;
		if (game.winners || game.players[me].out || this.#handled === now) return;
		const isMyTurn = game.toPlay[0] === me;
		if (!isMyTurn && !chance(0.05)) return;

		this.#handled = now;
		this.#isBusy = true;
		try {
			await wait(Math.random() * 0.15);
			if (isMyTurn && game.second === null) {
				if (chance(0.05)) return await this.#loseConnection();
				if (chance(0.01)) return void (await this.call(api.matches.leave, { code }));
				if (chance(0.005)) {
					counts.deleted++;
					this.isGone = true;
					await this.call(api.players.deleteAccount, {});
					return void (await this.#client!.close());
				}
				// Lets the time run out
				if (chance(0.04)) return;
			}
			const moves = [this.#choose(game)];
			// Two taps, or two devices, at the same moment
			if (chance(0.2)) moves.push(this.#choose(game));
			const { turn } = game;
			const answers = await Promise.all(
				moves.map((move) => this.call(api.turns.play, { code, turn, move }))
			);
			const accepted = answers.filter((answer) => answer === null).length;
			if (!isMyTurn && accepted) problems.push(`${code}: ${this.name} moved out of turn`);
			// With an Extra Move, both can count: the first number, and then its second
			if (accepted > 1 && !('second' in moves[0]) && !('second' in moves[1]))
				problems.push(`${code}: two moves of ${this.name} counted in Turn ${turn}`);
			if (isMyTurn && !accepted) {
				if (answers.includes('TOO_LATE')) counts.late++;
				else problems.push(`${code}: ${this.name} got ${answers} for ${JSON.stringify(moves)}`);
			}
		} catch (error) {
			if (!this.isGone) problems.push(`${code}: ${this.name}: ${error}`);
		} finally {
			this.#isBusy = false;
			// Something can have happened meanwhile
			void this.#think();
		}
	}

	number = 0;

	#choose(game: Match): Exclude<Move, { type: 'time up' | 'leave' }> {
		const empty = shuffle(game.cells.flatMap((value, i) => (value ? [] : i)));
		const me = game.players[this.number];
		const solution = this.solution();
		const right = (cell: number) => ({ type: 'number' as const, cell, number: solution[cell] });
		if (game.second !== null) return right(game.second);
		const options = (cell: number) =>
			[...solution.keys()].slice(1, game.size + 1).filter((number) => canBe(game, cell, number));

		if (game.hasOpenMarks && !me.owesNumber && chance(0.2)) {
			const cell = empty.find((cell) => !game.marks[cell].length && options(cell).length > 1);
			if (cell !== undefined) return { type: 'marks', cell, numbers: options(cell) };
		}
		if (chance(0.12)) {
			const isWrong = (cell: number) => (number: number) => number !== solution[cell];
			const cell = empty.find((cell) => options(cell).some(isWrong(cell)));
			if (cell !== undefined)
				return { type: 'number', cell, number: options(cell).find(isWrong(cell))! };
		}
		const [cell, second] = empty;
		return hasExtraMove(me) && second !== undefined ? { ...right(cell), second } : right(cell);
	}

	/** Questions that the real page asks only once, or not at all */
	ask: ConvexClient['query'] = (query, args) => this.#client!.query(query, args);
	close = () => this.#client!.close();
}

/** Whether the account of this player still exists */
const shownAt = (list: FunctionReturnType<typeof api.finishedMatches.list>, player: number) =>
	!list?.page[0]?.players[player].isDeleted;

async function playMatch(id: number): Promise<{ calls: number; players: number; steps: number }> {
	const size = pick(MATCH_SIZES);
	const count = 2 + Math.floor(Math.random() * (MOST_PLAYERS[size] - 1));
	const kind = pick(['score', 'survival'] as const);
	const settings = {
		...FIRST_SETTINGS,
		kind,
		size,
		lives: pick(KINDS[kind].lives),
		hasOpenMarks: chance(0.5),
		hasHints: chance(0.5),
		seconds: 60
	};
	let code = '';
	let solution: Cells = [];
	const players = Array.from(
		{ length: count },
		(_, i) =>
			new Player(
				`P${run} ${id}-${i}`,
				() => code,
				() => solution
			)
	);
	const [creator, ...others] = players;
	await Promise.all(players.map((player) => player.signIn()));

	const answer = await creator.call(api.matches.create, { settings });
	if (!answer.code) throw new Error(answer.problem);
	code = answer.code;
	const joined = await Promise.all(
		others.map((player) => player.call(api.matches.join, { code, colour: 3 }))
	);
	if (joined.some(Boolean)) throw new Error(`${code}: ${joined}`);
	await creator.call(api.testPlayers.hurry, { code, seconds: SECONDS });
	const problem = await creator.call(api.matches.start, { code, players: count });
	if (problem) throw new Error(`${code}: ${problem}`);

	// The others joined at the same moment, so only the Match knows the order
	const shown = await Promise.all(players.map((player) => player.ask(api.matches.show, { code })));
	for (const [i, player] of players.entries()) {
		const page = shown[i];
		if (typeof page?.me !== 'number') throw new Error(`${code}: not in it`);
		player.number = page.me;
	}
	const first = (await creator.ask(api.turns.board, { code }))!;
	solution = findSolution(size, first.game.cells)!;
	for (const player of players) player.openPage();

	const began = Date.now();
	const stay = () => players.filter(({ isGone }) => !isGone);
	while (!stay().every(({ state, board }) => state === 'over' && board?.game.winners)) {
		if (Date.now() - began > PATIENCE * 1000) {
			const states = stay().map(({ state, board }) => `${state} ${board?.game.turn}`);
			throw new Error(`${code} hangs: ${states}`);
		}
		await wait(0.1);
	}
	await wait(0.2);

	const [one, ...rest] = stay();
	const end = JSON.stringify(one.board);
	if (rest.some(({ board }) => JSON.stringify(board) !== end))
		problems.push(`${code}: not everyone sees the same end`);
	const { game, steps } = one.board!;
	const history = (await one.ask(api.turns.list, { code }))!;
	// What the Recap shows has to lead to the same end
	const replayed = momentsOf(game, history.order, history.steps);
	if (!Bun.deepEquals(replayed[0].cells, first.game.cells))
		problems.push(`${code}: the Recap begins differently`);
	if (!Bun.deepEquals(replayed.at(-1), game)) problems.push(`${code}: the Recap ends differently`);
	if (game.cells.every(Boolean) && !Bun.deepEquals(game.cells, solution))
		problems.push(`${code}: the board is wrong`);
	counts.steps += steps;
	counts.mistakes += history.steps.filter((s) => s.type === 'number' && !s.isCorrect).length;
	counts.missed += history.steps.filter(({ type }) => type === 'missed').length;
	counts.out += game.players.filter(({ out }) => out).length;

	// The Matches page has it until its player has seen the end, but not for those who left on purpose
	const checkList = (isSeen: boolean) =>
		Promise.all(
			stay().map(async (player) => {
				const { matches } = (await player.ask(api.matches.mine, {}))!;
				const hasLeft = game.players[player.number].out?.why === 'left';
				const isRight = isSeen || hasLeft ? !matches.length : matches[0]?.state === 'over';
				if (!isRight || (await player.ask(api.matches.waiting, {})))
					problems.push(`${code}: the Matches page of ${player.number} is wrong`);
			})
		);
	await checkList(false);
	await Promise.all(stay().map((player) => player.call(api.turns.watched, { code, steps })));
	await checkList(true);
	await Promise.all(
		stay().map(async (player) => {
			const paginationOpts = { numItems: 1, cursor: null };
			const finished = await player.ask(api.finishedMatches.list, { paginationOpts });
			const between = (await player.ask(api.finishedMatches.headToHeads, { code }))!;
			const mine = placesIn(game)[player.number];
			// It is the first Match of everyone here
			const isRight = placesIn(game).every((place, i) => {
				const isKnown = i !== player.number && game.winners!.length && shownAt(finished, i);
				const counted = { ahead: Number(mine < place), behind: Number(mine > place) };
				return Bun.deepEquals(between[i], isKnown ? counted : null);
			});
			if (!isRight || !Bun.deepEquals(finished!.page[0]?.winners, game.winners))
				problems.push(`${code}: ${player.number} reads something wrong about the end`);
		})
	);
	await Promise.all(stay().map((player) => player.close()));
	const calls = players.reduce((sum, player) => sum + player.calls, 0);
	return { calls, players: count, steps };
}

const began = Date.now();
const results = await Promise.allSettled(
	Array.from({ length: MATCHES }, async (_, i) => {
		await wait(i * 0.2);
		return playMatch(i);
	})
);
const ended = results.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
for (const result of results)
	if (result.status === 'rejected') problems.push(String(result.reason));
const players = ended.reduce((sum, { players }) => sum + players, 0);
const calls = ended.reduce((sum, { calls }) => sum + calls, 0);
console.log(
	`${ended.length} of ${MATCHES} Matches ended after ${((Date.now() - began) / 1000).toFixed(0)} s,`,
	`with ${players} players.`
);
console.log(counts);
console.log(`Calls for each player and Match, without timers: ${(calls / players).toFixed(0)}`);
for (const problem of problems) console.log('✘', problem);
process.exit(problems.length ? 1 : 0);
