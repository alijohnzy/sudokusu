import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { findSolution } from '../lib/rules/board.ts';
import { comboAfter } from '../lib/rules/combo.ts';
import { canBe, type Match, type Move } from '../lib/rules/match.ts';
import { FIRST_SETTINGS } from '../lib/rules/matchSettings.ts';
import { api, internal } from './_generated/api';
import { join, pass, signIn, startBackend, type Backend, type Player } from './spec.setup';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime('2026-12-24T12:00:00Z');
});
afterEach(() => vi.useRealTimers());

const NAMES = ['Ada', 'Ben', 'Cem', 'Dia'];

/** A running Match on a 6×6 with 1 day per Turn, unless the settings say something else */
async function start(count = 3, change: object = {}) {
	const backend = startBackend();
	const players: Player[] = [];
	for (const name of NAMES.slice(0, count)) players.push(await join(backend, name));
	const settings = { ...FIRST_SETTINGS, size: 6 as const, ...change };
	const answer = await players[0].mutation(api.matches.create, { settings });
	const code = answer.code ?? expect.fail(answer.problem);
	for (const player of players.slice(1)) await player.mutation(api.matches.join, { code });
	await players[0].mutation(api.matches.start, { code, players: count });

	const board = async (player = players[0]) =>
		(await player.query(api.turns.board, { code })) ?? expect.fail('This player sees nothing');
	const solution = findSolution(6, (await board()).game.cells)!;
	const show = (player = players[0]) => player.query(api.matches.show, { code });
	const list = (player = players[0]) => player.query(api.turns.list, { code });
	const play = async (
		player: number,
		move: Exclude<Move, { type: 'time up' | 'leave' }>,
		turn?: number
	) =>
		players[player].mutation(api.turns.play, {
			code,
			turn: turn ?? (await board()).game.turn,
			move
		});
	/** The number of the player whose Turn it is */
	const current = async () => (await board()).game.toPlay[0];
	return {
		backend,
		players,
		code,
		solution,
		board,
		show,
		list,
		play,
		current,
		/** How many rows there are */
		rows: (table: 'matchSolutions' | 'matchMarks' | 'matchSteps' | 'matchGames' | 'matchPlaces') =>
			backend.run(async (ctx) => (await ctx.db.query(table).collect()).length),
		ranking: () => backend.run((ctx) => ctx.db.query('matchRankings').collect()),
		/** What the player's own rows say: ahead and behind by opponent, and all their Matches */
		counted: async (player: number) =>
			backend.run(async (ctx) => {
				const { id } = players[player];
				const rows = await ctx.db.query('headToHeads').collect();
				const known = await ctx.db.get('players', ctx.db.normalizeId('players', id)!);
				return {
					...known?.matches,
					against: rows
						.filter((row) => row.player === id)
						.map(({ opponent, ahead, behind }) => [
							players.findIndex(({ id }) => id === opponent),
							ahead,
							behind
						])
						.sort()
				};
			}),
		/** Whoever's Turn it is enters a correct number, or a wrong one */
		enter: async (isCorrect = true) => {
			const { game } = await board();
			const cell = game.cells.indexOf(0);
			const number = isCorrect ? solution[cell] : wrongFor(game, solution);
			const at = isCorrect ? cell : wrongCell(game, solution);
			return play(game.toPlay[0], { type: 'number', cell: at, number });
		},
		watch: async (player: number) =>
			players[player].mutation(api.turns.watched, { code, steps: (await board()).steps }),
		leave: (player: number) => players[player].mutation(api.matches.leave, { code })
	};
}

/** A cell that looks as if a wrong number could be right */
function wrongCell(game: Match, solution: number[]): number {
	return game.cells.findIndex((_, i) => options(game, i, solution).length > 0);
}
const wrongFor = (game: Match, solution: number[]) =>
	options(game, wrongCell(game, solution), solution)[0];
const options = (game: Match, cell: number, solution: number[]) =>
	[1, 2, 3, 4, 5, 6].filter((number) => number !== solution[cell] && canBe(game, cell, number));

describe('a move', () => {
	test('is seen by everyone in the Match, and starts the next Turn', async () => {
		const { board, players, solution, play, current, list } = await start();
		const player = await current();
		const cell = (await board()).game.cells.indexOf(0);
		expect(await play(player, { type: 'number', cell, number: solution[cell] })).toBeNull();

		for (const viewer of players) {
			const { game, steps, last } = await board(viewer);
			expect(game.cells[cell]).toBe(solution[cell]);
			expect(game).toMatchObject({ turn: 2, last: player });
			expect(game.toPlay[0]).not.toBe(player);
			expect(steps).toBe(1);
			expect(last).toMatchObject({ type: 'number', player, cell, isCorrect: true });
		}
		expect((await list())!.steps).toEqual([(await board()).last]);
	});

	test('only counts in the own Turn, and once', async () => {
		const { board, solution, play, current } = await start();
		const player = await current();
		const { cells } = (await board()).game;
		const cell = cells.indexOf(0);
		const other = cells.indexOf(0, cell + 1);
		const right = (cell: number) => ({ type: 'number' as const, cell, number: solution[cell] });

		expect(await play((player + 1) % 3, right(cell), 1)).toBe('NOT_POSSIBLE');
		// Two taps, or two devices, at the same moment
		const answers = await Promise.all([
			play(player, right(cell), 1),
			play(player, right(other), 1)
		]);
		expect(answers.sort()).toEqual(['TOO_LATE', null]);
		expect((await board()).steps).toBe(1);
		expect(await play(player, right(other), 2)).toBe('NOT_POSSIBLE');
	});

	test('of somebody else does not work, and tells them nothing', async () => {
		const { backend, code, players } = await start(2);
		const cem = await join(backend, 'Cem');
		for (const outsider of [cem, backend]) {
			expect(await outsider.query(api.turns.board, { code })).toBeNull();
			expect(await outsider.query(api.turns.list, { code })).toBeNull();
		}
		const move = { type: 'number' as const, cell: 0, number: 1 };
		const play = (player: Pick<Player, 'mutation'>) =>
			player.mutation(api.turns.play, { code, turn: 1, move });
		await expect(play(cem)).rejects.toThrow('NOT_IN_MATCH');
		await expect(play(backend)).rejects.toThrow('NOT_SIGNED_IN');
		await expect(cem.mutation(api.turns.watched, { code, steps: 1 })).rejects.toThrow();
		expect(await players[1].query(api.turns.board, { code })).not.toBeNull();
	});
});

describe('secrets', () => {
	test('no player can ask for the solution', async () => {
		const { players, code, solution, show, enter } = await start(2);
		await enter(false);
		const everything = JSON.stringify([
			await show(),
			await players[0].query(api.turns.board, { code }),
			await players[0].query(api.turns.list, { code }),
			await players[0].mutation(api.turns.visit, { code })
		]);
		expect(everything).not.toContain(solution.join());
		expect(everything).not.toContain('solution');
	});

	test('Secret Pencil Marks are only for their player, on every device', async () => {
		const { backend, players, code, rows } = await start(2);
		const [ada, ben] = players;
		const save = (player: Pick<Player, 'mutation'>, cell: number, ...numbers: number[]) =>
			player.mutation(api.turns.saveMarks, { code, changed: [{ cell, numbers }] });
		const read = async (player: Pick<Player, 'mutation'>) =>
			(await player.mutation(api.turns.visit, { code }))?.marks;
		for (const [cell, number] of [
			[36, 1],
			[-1, 1],
			[0.5, 1],
			[0, 7],
			[0, 0]
		])
			await expect(save(ada, cell, number)).rejects.toThrow('BROKEN');
		const onPhone = await signIn(backend, 'Ada');
		await save(ada, 3, 1, 4);
		await save(ada, 4, 5);
		// Each device only sends what has changed there
		await save(onPhone, 5, 6);
		await save(onPhone, 4);

		const marks = Array.from({ length: 36 }, (_, i) => ({ 3: [1, 4], 5: [6] })[i] ?? []);
		expect(await read(ada)).toEqual(marks);
		expect(await read(onPhone)).toEqual(marks);
		expect(await read(ben)).toBeNull();
		expect(await rows('matchMarks')).toBe(1);
	});

	test('there are none in a Match with Open Pencil Marks', async () => {
		const { players, code, play, current, board } = await start(2, { hasOpenMarks: true });
		await expect(players[0].mutation(api.turns.saveMarks, { code, changed: [] })).rejects.toThrow(
			'BROKEN'
		);
		const player = await current();
		const { game } = await board();
		const cell = game.cells.indexOf(0);
		const number = [1, 2, 3, 4, 5, 6].find((number) => canBe(game, cell, number))!;
		expect(await play(player, { type: 'marks', cell, numbers: [number] })).toBeNull();
		expect((await board(players[1])).game.marks[cell]).toEqual([{ number, by: player }]);
	});
});

describe('the time per Turn', () => {
	test('ends it, and a second Missed Turn puts the player out', async () => {
		const { backend, board, current, enter } = await start();
		const player = await current();
		await pass(backend, DAY - MINUTE);
		expect((await board()).game.turn).toBe(1);
		await pass(backend, 2 * MINUTE);
		const { game, last } = await board();
		expect(last).toMatchObject({ type: 'missed', player });
		expect(game).toMatchObject({ turn: 2, cells: expect.anything() });
		expect(game.players[player]).toMatchObject({ missedLast: true, out: null, score: 0 });

		while ((await current()) !== player) await enter();
		await pass(backend, DAY + MINUTE);
		expect((await board()).game.players[player].out).toMatchObject({ why: 'missed', place: 3 });
	});

	test('begins again with every Turn', async () => {
		const { backend, board, enter } = await start();
		await pass(backend, DAY - HOUR);
		await enter();
		await pass(backend, DAY - HOUR);
		const { game, began, until } = await board();
		expect(game.turn).toBe(2);
		expect(until! - began).toBe(DAY * 1000);
		await pass(backend, 2 * HOUR);
		expect((await board()).game.turn).toBe(3);
	});

	test('of a quick Match begins after 3 seconds', async () => {
		const { backend, board } = await start(2, { seconds: MINUTE });
		const { began, until } = await board();
		expect((began - Date.now()) / 1000).toBeCloseTo(3, 1);
		expect(until! - began).toBe(MINUTE * 1000);
		await pass(backend, 62);
		expect((await board()).game.turn).toBe(1);
		await pass(backend, 2);
		expect((await board()).game.turn).toBe(2);
	});

	test('does not get shorter when somebody is faster than the countdown', async () => {
		const { board, enter } = await start(2, { seconds: MINUTE });
		const first = await board();
		await enter();
		const second = await board();
		expect(second.game.turn).toBe(2);
		expect(second.began).toBe(first.began);
	});

	test('ends a Match that everyone has left alone, and nobody wins', async () => {
		const { backend, show, board, rows, counted, watch } = await start(3, { seconds: 5 * MINUTE });
		await pass(backend, 40 * MINUTE);
		expect(await show()).toMatchObject({ state: 'over' });
		const { game, until } = await board();
		expect(game.winners).toEqual([]);
		expect(until).toBeNull();
		expect(await rows('matchSolutions')).toBe(0);
		for (const player of [0, 1, 2]) {
			await watch(player);
			expect(await counted(player)).toEqual({ against: [] });
		}
	});

	test('starts again when the backend was away as it ran out', async () => {
		const { backend, board } = await start();
		// The clock goes on, but no timer runs
		vi.setSystemTime(Date.now() + 2 * DAY * 1000);
		await pass(backend, DAY);
		const { game, steps, began, until } = await board();
		expect([game.turn, steps]).toEqual([1, 0]);
		expect(until! - began).toBe(DAY * 1000);
		await pass(backend, DAY + MINUTE);
		expect((await board()).last).toMatchObject({ type: 'missed' });
	});

	test('is left to its timer after a short break, which knows how late it is', async () => {
		const { backend, board } = await start();
		await pass(backend, DAY - MINUTE);
		vi.setSystemTime(Date.now() + 3 * MINUTE * 1000);
		await backend.mutation(internal.matches.keepUp);
		await pass(backend, 2 * MINUTE);
		expect((await board()).steps).toBe(0);
		await pass(backend, DAY);
		expect((await board()).steps).toBe(1);
	});

	test('needs one timer for each Match, and none after the end', async () => {
		const { backend, enter, leave } = await start(2);
		const timers = () =>
			backend.run(async (ctx) => {
				const all = await ctx.db.system.query('_scheduled_functions').collect();
				return all.filter(({ name, state }) => state.kind === 'pending' && name.includes('timeUp'))
					.length;
			});
		for (let i = 0; i < 3; i++) await enter();
		expect(await timers()).toBe(1);
		await leave(0);
		expect(await timers()).toBe(0);
	});

	test('is not cut short by a timer from before going back to a backup', async () => {
		const { backend, board, enter } = await start();
		await pass(backend, HOUR);
		// The backup has the Match as it is now, but the backend keeps this timer
		const old = await backend.run((ctx) => ctx.db.query('matchGames').first());
		await enter();
		await pass(backend, 20 * HOUR);
		const { match, until } = old!;
		await backend.mutation(internal.turns.timeUp, { match, until: until! });
		expect((await board()).steps).toBe(1);
		await pass(backend, 5 * HOUR);
		expect((await board()).steps).toBe(2);
	});

	test('also ends when its timer got lost, like after going back to a backup', async () => {
		const { backend, board } = await start();
		const loseTimers = () =>
			backend.run(async (ctx) => {
				for (const { _id } of await ctx.db.system.query('_scheduled_functions').collect())
					await ctx.scheduler.cancel(_id);
			});
		await loseTimers();
		await pass(backend, DAY - MINUTE);
		await backend.mutation(internal.matches.keepUp);
		expect((await board()).steps).toBe(0);
		await pass(backend, 5 * MINUTE);
		expect((await board()).steps).toBe(0);
		await backend.mutation(internal.matches.keepUp);
		expect((await board()).last).toMatchObject({ type: 'missed' });

		// A backup of last week
		await loseTimers();
		await pass(backend, 7 * DAY);
		await backend.mutation(internal.matches.keepUp);
		expect((await board()).steps).toBe(1);
		await pass(backend, DAY + MINUTE);
		expect((await board()).steps).toBe(2);
	});
});

describe('a pause by the owner', () => {
	test('stops every move and every clock, and then gives the full time again', async () => {
		const { backend, board, enter, show, leave, current } = await start();
		const set = (state: 'paused' | 'open') =>
			backend.mutation(internal.owner.setMatches, { state });
		await enter();
		await pass(backend, DAY / 2);
		await set('paused');
		expect(await show()).toMatchObject({ isPaused: true });
		expect(await enter()).toBe('PAUSED');
		await pass(backend, 3 * DAY);
		await backend.mutation(internal.matches.keepUp);
		expect((await board()).steps).toBe(1);

		// Leaving still works, and so does the next Turn afterwards
		await leave(await current());
		expect((await board()).game.turn).toBe(3);
		await pass(backend, HOUR);
		await set('open');
		await pass(backend, 1);
		expect(await show()).toMatchObject({ isPaused: false });
		await pass(backend, DAY - MINUTE);
		expect((await board()).steps).toBe(2);
		await pass(backend, 2 * MINUTE);
		expect((await board()).last).toMatchObject({ type: 'missed' });
	});

	test('gives it to every Match, also when there are many', async () => {
		const { backend, players } = await start(4);
		const settings = { ...FIRST_SETTINGS, size: 6 as const };
		// Each pair of these players can have 9 more
		for (const [one, two] of [players.slice(0, 2), players.slice(2)]) {
			for (let i = 0; i < 9; i++) {
				const answer = await one.mutation(api.matches.create, { settings });
				const code = answer.code ?? expect.fail(answer.problem);
				await two.mutation(api.matches.join, { code });
				await one.mutation(api.matches.start, { code, players: 2 });
			}
		}
		await pass(backend, DAY - HOUR);
		const set = (state: 'paused' | 'open') =>
			backend.mutation(internal.owner.setMatches, { state });
		await set('paused');
		await set('open');
		const opened = Date.now();
		await pass(backend, 1);
		const running = await backend.run((ctx) => ctx.db.query('matchGames').collect());
		expect(running).toHaveLength(19);
		expect(running.every(({ began }) => began >= opened)).toBe(true);
		await pass(backend, 2 * HOUR);
		const steps = await backend.run((ctx) => ctx.db.query('matchSteps').collect());
		expect(steps).toEqual([]);
	});

	test('gives the full time to a Turn that did not run out in it', async () => {
		const { backend, board } = await start();
		await pass(backend, DAY - HOUR);
		await backend.mutation(internal.owner.setMatches, { state: 'paused' });
		await pass(backend, MINUTE);
		await backend.mutation(internal.owner.setMatches, { state: 'no new' });
		await pass(backend, DAY - HOUR);
		expect((await board()).steps).toBe(0);
		await pass(backend, 2 * HOUR);
		expect((await board()).steps).toBe(1);
	});
});

describe('leaving', () => {
	test('is possible at any time, and for good', async () => {
		const { board, current, leave, play, solution, show, code, players } = await start();
		const turn = await current();
		const leaver = (turn + 1) % 3;
		await leave(leaver);
		const { game, last } = await board();
		expect(last).toMatchObject({ type: 'left', player: leaver });
		expect(game).toMatchObject({ turn: 1, toPlay: expect.not.arrayContaining([leaver]) });
		// They can still watch
		expect((await board(players[leaver])).game).toEqual(game);
		await leave(leaver);
		expect((await board()).steps).toBe(1);
		const cell = game.cells.indexOf(0);
		expect(await play(leaver, { type: 'number', cell, number: solution[cell] })).toBe(
			'NOT_POSSIBLE'
		);
		expect(await players[leaver].mutation(api.matches.join, { code })).toBeNull();
		expect(await show(players[leaver])).toMatchObject({ state: 'running', me: leaver });

		// It is none of their 10 Matches any more
		const settings = { ...FIRST_SETTINGS };
		const create = () => players[leaver].mutation(api.matches.create, { settings });
		for (let i = 0; i < 10; i++) expect(await create()).toHaveProperty('code');
		expect(await create()).toEqual({ problem: 'TOO_MANY' });
	});

	test('makes the last one win at once', async () => {
		const { board, leave, show, current, enter, play } = await start(2);
		await enter();
		const leaver = await current();
		await leave(leaver);
		expect(await show()).toMatchObject({ state: 'over' });
		expect((await board()).game.winners).toEqual([1 - leaver]);
		expect(await play(1 - leaver, { type: 'number', cell: 0, number: 1 })).toBe('TOO_LATE');
	});

	test('is what happens when somebody deletes their account', async () => {
		const { board, current, players, show, enter, ranking, rows } = await start(3);
		await enter();
		const gone = await current();
		const viewer = players[(gone + 1) % 3];
		await players[gone].mutation(api.players.deleteAccount);
		const shown = (await show(viewer))!;
		expect(shown.players?.[gone]).toMatchObject({
			nickname: null,
			isDeleted: true
		});
		expect((await board(viewer)).last).toMatchObject({ type: 'left', player: gone });
		expect(await rows('matchPlaces')).toBe(2);

		// The other two go on until one of them deletes their account too
		await viewer.mutation(api.players.deleteAccount);
		const winner = players[(gone + 2) % 3];
		expect((await board(winner)).game.winners).toEqual([(gone + 2) % 3]);
		expect((await ranking()).map(({ player }) => player).filter(Boolean)).toEqual([winner.id]);
	});
});

describe('coming back', () => {
	test('brings what a player has missed, and nothing when that is nothing', async () => {
		const { players, code, enter, board, current, list, watch } = await start();
		const visit = async (player: number) =>
			(await players[player].mutation(api.turns.visit, { code }))!;
		const seat = await current();
		expect(await visit(seat)).toMatchObject({ seen: 0, history: null });

		// Whoever plays has seen it
		await enter();
		expect(await visit(seat)).toMatchObject({ seen: 1, history: null });
		const next = await current();
		expect(await visit(next)).toMatchObject({ seen: 0, history: await list() });
		await watch(next);
		expect(await visit(next)).toMatchObject({ seen: 1, history: null });

		await enter();
		await enter();
		const { seen, history } = await visit(seat);
		expect(seen).toBeLessThan(3);
		expect(history?.steps).toHaveLength(3);
		expect(history!.steps.at(-1)).toEqual((await board()).last);
	});
});

describe('playing again', () => {
	/** Survival with 1 Life, over after the last of them had bad luck */
	async function finish(count = 3, change = {}) {
		const match = await start(count, { kind: 'survival', lives: 1, seconds: 3 * DAY, ...change });
		while (!(await match.board()).game.winners) await match.enter(false);
		const again = (player: number) =>
			match.players[player].mutation(api.matches.playAgain, { code: match.code });
		const next = async (player: number) => {
			const shown = await match.show(match.players[player]);
			return shown?.players ? shown.next : expect.fail('They see nothing');
		};
		return { ...match, again, next };
	}

	test('draws other letters of the same alphabet', async () => {
		const { again, players, code } = await finish(2, { symbols: 'japanese' });
		const answer = await again(0);
		const other = answer.code ? answer.code : expect.fail(answer.problem);
		const settingsOf = async (code: string) => {
			const shown = await players[0].query(api.matches.show, { code });
			return shown?.players ? shown.settings : expect.fail('They see nothing');
		};
		const [before, after] = [await settingsOf(code), await settingsOf(other)];
		expect(after).toEqual({ ...before, letters: expect.any(String) });
		expect(after.letters).not.toBe(before.letters);
	});

	test('asks everyone, and leads all of them to the same new Match', async () => {
		const { again, next, players, code, show } = await finish();
		expect(await next(0)).toBeNull();
		const answer = await again(1);
		const { code: other } = answer.code ? answer : expect.fail(answer.problem);
		expect(other).not.toBe(code);
		expect(await next(1)).toMatchObject({ code: other, isIn: true, isOpen: false });
		expect(await next(0)).toEqual({
			code: other,
			by: 'Ben',
			isIn: false,
			isOpen: true,
			isAsked: true
		});

		expect(await again(0)).toEqual({ code: other });
		expect(await again(0)).toEqual({ code: other });
		const shown = await players[0].query(api.matches.show, { code: other });
		const before = await show();
		expect(shown).toMatchObject({
			state: 'invite',
			settings: before!.settings,
			players: [{ nickname: 'Ben' }, { nickname: 'Ada' }]
		});
	});

	test('asks nobody again who said no, but they can still join', async () => {
		const { again, next, players, code } = await finish();
		await again(0);
		await players[1].mutation(api.matches.sayNo, { code });
		expect(await next(1)).toMatchObject({ isAsked: false, isOpen: true });
		expect(await next(2)).toMatchObject({ isAsked: true });
		expect(await again(1)).toEqual({ code: (await next(0))!.code });
	});

	test('asks nobody who left on purpose, but whoever stopped playing', async () => {
		const { backend, leave, enter, current, board, players, code, show } = await start(4);
		const [first, second] = [await current(), (await board()).game.toPlay[1]];
		await leave(first);
		// Everyone but one player lets the time run out
		while (!(await board()).game.winners) {
			if ((await current()) === second) await enter();
			else await pass(backend, DAY + 1);
		}
		expect((await board()).game.winners).toEqual([second]);
		await players[second].mutation(api.matches.playAgain, { code });
		for (const player of [0, 1, 2, 3].filter((player) => player !== second)) {
			const shown = await show(players[player]);
			expect(shown).toMatchObject({ next: { isAsked: player !== first, isOpen: true } });
		}
	});

	test('is over once the next Match has started or is closed', async () => {
		const { again, next, players } = await finish();
		await again(0);
		await again(1);
		const { code: other } = (await next(0))!;
		await players[0].mutation(api.matches.start, { code: other, players: 2 });
		expect(await next(2)).toMatchObject({ isIn: false, isOpen: false });
		expect(await again(2)).toEqual({ problem: 'STARTED' });
		expect(await next(1)).toMatchObject({ isIn: true });
	});

	test('is only for those who played, and only after the end', async () => {
		const { again, backend, code, next, players } = await finish(2);
		const cem = await join(backend, 'Cem');
		await expect(cem.mutation(api.matches.playAgain, { code })).rejects.toThrow('NOT_IN_MATCH');
		await expect(cem.mutation(api.matches.sayNo, { code })).rejects.toThrow('NOT_IN_MATCH');
		await again(0);
		const { code: other } = (await next(0))!;
		await expect(players[0].mutation(api.matches.playAgain, { code: other })).rejects.toThrow(
			'NOT_IN_MATCH'
		);
		expect(await cem.query(api.matches.show, { code })).toEqual({ state: 'started' });
	});
});

describe('the Matches page', () => {
	const listOf = async (player: Player) =>
		(await player.query(api.matches.mine)) ?? expect.fail('There are no Matches');
	/** The Matches page of a player who is in only one Match */
	const mine = async (player: Player) => (await listOf(player)).matches[0];
	const waiting = (players: Player[]) =>
		Promise.all(players.map((player) => player.query(api.matches.waiting)));
	/** The own places of players in this order */
	const onlyFor = (seat: number, count = 3) =>
		Array.from({ length: count }, (_, i) => Number(i === seat));
	/** How many places are on the page of anybody, also those that it leaves out */
	const countListed = (backend: Backend) =>
		backend.run(async (ctx) => {
			const places = await ctx.db.query('matchPlaces').collect();
			return places.filter(({ isListed }) => isListed).length;
		});

	test('says whose Turn it is, how long it takes and what is new', async () => {
		const { players, enter, current, board, watch, code } = await start();
		const first = await current();
		const shown = await mine(players[first]);
		expect(shown).toEqual({
			code,
			settings: { ...FIRST_SETTINGS, size: 6 },
			players: ['Ada', 'Ben', 'Cem'].map((nickname, colour) => ({
				...{ nickname, colour },
				...{ playerLevel: 1, isDeleted: false, isHere: false }
			})),
			me: first,
			state: 'running',
			current: first,
			until: (await board()).until,
			newTurns: 0,
			hasMissed: false,
			isOut: false
		});
		expect(await waiting(players)).toEqual(onlyFor(first));

		await enter();
		await enter(false);
		const third = await current();
		expect(await mine(players[third])).toMatchObject({ current: third, newTurns: 2 });
		// Whoever plays has seen everything before it
		expect(await mine(players[first])).toMatchObject({ current: third, newTurns: 1 });
		expect(await waiting(players)).toEqual(onlyFor(third));
		await watch(first);
		expect(await mine(players[first])).toMatchObject({ newTurns: 0 });
	});

	test('counts an Extra Move as one Turn', async () => {
		const { players, enter, current, board, play, solution, watch } = await start(2);
		for (let turn = 0; turn < 4; turn++) await enter();
		const player = await current();
		const { game } = await board();
		const other = players[1 - player];
		await watch(1 - player);
		const empty = game.cells.flatMap((number, i) => (number ? [] : i));
		const isQuiet = (cell: number) =>
			!comboAfter(6, game.cells.with(cell, solution[cell]), cell).length;
		const cell = empty.find(isQuiet)!;
		const second = empty.find((other) => other !== cell)!;
		await play(player, { type: 'number', cell, number: solution[cell], second });
		expect(await current()).toBe(player);
		expect(await mine(other)).toMatchObject({ newTurns: 1, current: player });
		expect(await waiting(players)).toEqual(onlyFor(player, 2));
		await play(player, { type: 'number', cell: second, number: solution[second] });
		expect(await mine(other)).toMatchObject({ newTurns: 1, current: 1 - player });
	});

	test('warns after a Missed Turn, and stays until the end for those who are out', async () => {
		const { backend, players, current, enter, board, watch, leave } = await start();
		const first = await current();
		await pass(backend, DAY + 1);
		expect(await mine(players[first])).toMatchObject({ hasMissed: true, isOut: false });
		while ((await current()) !== first) await enter();
		await pass(backend, DAY + 1);
		expect(await mine(players[first])).toMatchObject({ hasMissed: true, isOut: true });
		expect((await waiting(players))[first]).toBe(0);

		// The last one but one leaves, and does not want to hear about it again
		const next = await current();
		await leave(next);
		expect((await board()).game.winners).toHaveLength(1);
		expect((await listOf(players[next])).matches).toEqual([]);
		expect(await waiting(players)).toEqual([0, 0, 0]);
		const { state, ...rest } = await mine(players[first]);
		expect(state).toBe('over');
		expect(Object.keys(rest).sort()).toEqual(['code', 'me', 'players', 'settings']);
		await watch(first);
		expect((await listOf(players[first])).matches).toEqual([]);
	});

	test('shows an Invite until it starts or closes', async () => {
		const { backend, players, code } = await start();
		const [ada, ben] = players;
		const answer = await ada.mutation(api.matches.create, { settings: FIRST_SETTINGS });
		const { code: other } = answer.code ? answer : expect.fail(answer.problem);
		await ben.mutation(api.matches.join, { code: other });
		const listed = (await listOf(ben)).matches;
		// The newest one comes first
		expect(listed.map(({ code }) => code)).toEqual([other, code]);
		expect(listed[0]).toMatchObject({
			state: 'invite',
			me: 1,
			until: expect.any(Number)
		});
		expect(await countListed(backend)).toBe(5);
		await ada.mutation(api.matches.leave, { code: other });
		for (const player of [ada, ben])
			expect((await listOf(player)).matches.map(({ code }) => code)).toEqual([code]);
	});

	test('asks to play again, for as long as that is possible', async () => {
		const survival = { kind: 'survival', lives: 1 };
		const { backend, players, enter, board, watch, code } = await start(4, survival);
		while (!(await board()).game.winners) await enter(false);
		const [ada, ben, cem, dia] = players;
		for (const player of [0, 1, 2]) await watch(player);
		expect((await listOf(ben)).matches).toEqual([]);

		await ada.mutation(api.matches.playAgain, { code });
		const [next] = (await listOf(ada)).matches;
		expect(next).toMatchObject({ state: 'invite' });
		for (const player of [ben, cem])
			expect((await listOf(player)).matches).toMatchObject([{ code, state: 'again', by: 'Ada' }]);
		// Not before they have seen the end, but then at once
		expect(await mine(dia)).toMatchObject({ code, state: 'over' });
		await watch(3);
		expect(await mine(dia)).toMatchObject({ code, state: 'again', by: 'Ada' });

		await ben.mutation(api.matches.sayNo, { code });
		expect((await listOf(ben)).matches).toEqual([]);
		await cem.mutation(api.matches.playAgain, { code });
		expect((await listOf(cem)).matches).toMatchObject([{ code: next.code, state: 'invite' }]);
		await ada.mutation(api.matches.start, { code: next.code, players: 2 });
		expect((await listOf(dia)).matches).toEqual([]);
		// Dia never answered, and only the new Match is left
		expect(await countListed(backend)).toBe(2);
	});

	test('forgets the question when the next Match closes, but not an end', async () => {
		const { backend, players, enter, board, watch, code } = await start(3, {
			kind: 'survival',
			lives: 1
		});
		while (!(await board()).game.winners) await enter(false);
		const [ada, ben, cem] = players;
		await watch(0);
		await watch(1);
		const answer = await ada.mutation(api.matches.playAgain, { code });
		const next = answer.code ?? expect.fail(answer.problem);
		expect(await mine(ben)).toMatchObject({ state: 'again' });
		await ada.mutation(api.matches.leave, { code: next });
		expect((await listOf(ben)).matches).toEqual([]);
		expect(await mine(cem)).toMatchObject({ code, state: 'over' });
		expect(await countListed(backend)).toBe(1);
		await watch(2);
		expect(await countListed(backend)).toBe(0);
	});

	test('hides the names of hidden players, and nothing else about them', async () => {
		const { players, enter, board, watch, code } = await start(2, { kind: 'survival', lives: 1 });
		const [ada, ben] = players;
		await ada.mutation(api.players.setNickname, { nickname: null });
		const hidden = { nickname: null, playerLevel: null, isDeleted: false, colour: 0 };
		expect(await mine(ben)).toMatchObject({ players: [hidden, { nickname: 'Ben' }], me: 1 });
		expect(await mine(ada)).toMatchObject({ players: [hidden, { nickname: 'Ben' }], me: 0 });
		while (!(await board()).game.winners) await enter(false);
		await watch(1);

		// They need a Nickname for the next one, and can hide it again
		expect(await ada.mutation(api.matches.playAgain, { code })).toEqual({ problem: 'NO_NICKNAME' });
		await ada.mutation(api.players.setNickname, { nickname: 'Ada' });
		await ada.mutation(api.matches.playAgain, { code });
		await ada.mutation(api.players.setNickname, { nickname: null });
		expect(await mine(ben)).toMatchObject({ state: 'again', by: null });
	});

	test('has no Match that a player was taken out of', async () => {
		const { backend, players, code } = await start(2);
		const [ada, ben] = players;
		const cem = await join(backend, 'Cem');
		const invite = async (seconds: number) => {
			const settings = { ...FIRST_SETTINGS, seconds };
			const answer = await ada.mutation(api.matches.create, { settings });
			const { code: other } = answer.code ? answer : expect.fail(answer.problem);
			for (const player of [ben, cem]) await player.mutation(api.matches.join, { code: other });
			return other;
		};
		const codes = async () => (await listOf(ben)).matches.map(({ code }) => code);

		const slow = await invite(DAY);
		expect(await codes()).toEqual([slow, code]);
		await ada.mutation(api.matches.remove, { code: slow, colour: 1, nickname: 'Ben' });
		expect(await codes()).toEqual([code]);

		// Ben closes the page, and the quick Match starts without him
		const quick = await invite(MINUTE);
		expect(await codes()).toEqual([quick, code]);
		for (let wait = 0; wait < 40; wait += 10) {
			for (const player of [ada, cem]) await player.mutation(api.matches.here, { code: quick });
			await pass(backend, 10);
		}
		expect(await ada.mutation(api.matches.start, { code: quick, players: 2 })).toBeNull();
		expect(await codes()).toEqual([code]);

		await backend.mutation(internal.owner.closeMatch, { code });
		expect(await codes()).toEqual([]);
		expect(await waiting([ben])).toEqual([0]);
	});
});

describe('the end', () => {
	test('comes with the full board, and everyone sees the same', async () => {
		const { board, enter, show, players, code, rows, ranking, solution } = await start(3);
		const saveMarks = () =>
			players[0].mutation(api.turns.saveMarks, { code, changed: [{ cell: 3, numbers: [1] }] });
		await saveMarks();
		while (!(await board()).game.winners) expect(await enter()).toBeNull();

		const end = await board();
		expect(end.game.cells).toEqual(solution);
		for (const player of players) {
			expect(await board(player)).toEqual(end);
			expect(await show(player)).toMatchObject({ state: 'over' });
		}
		// Nothing secret stays, also when the last ones arrive late
		await saveMarks();
		expect(await rows('matchSolutions')).toBe(0);
		expect(await rows('matchMarks')).toBe(0);
		const scores = end.game.players.map(({ score }) => score);
		const rankings = await ranking();
		expect(rankings.map(({ score }) => score)).toEqual(scores);
		expect(rankings.flatMap(({ hasWon }, i) => (hasWon ? [i] : []))).toEqual(end.game.winners);
		expect(rankings[0]).toMatchObject({ kind: 'score', size: 6, symbols: null });
	});

	test('counts for a player once they have seen it', async () => {
		const { backend, enter, board, leave, current, watch, counted, players, code } = await start(3);
		await enter();
		const first = await current();
		await leave(first);
		const next = await current();
		await leave(next);
		const winner = [0, 1, 2].find((player) => player !== first && player !== next)!;
		expect((await board()).game.winners).toEqual([winner]);

		// Nothing may tell them who has won
		await expect(players[next].mutation(api.turns.watched, { code, steps: NaN })).rejects.toThrow(
			'BROKEN'
		);
		await players[next].mutation(api.turns.watched, { code, steps: 2 });
		for (const player of [0, 1, 2]) expect(await counted(player)).toEqual({ against: [] });
		await watch(next);
		await watch(next);
		// Also for a quest
		const quests = await backend.run((ctx) => ctx.db.query('quests').collect());
		expect(quests).toMatchObject([{ player: players[next].id, counts: { matches: 1 } }]);
		expect(await counted(next)).toEqual({
			played: 1,
			won: 0,
			against: [
				[first, 1, 0],
				[winner, 0, 1]
			].sort()
		});
		expect(await counted(winner)).toEqual({ against: [] });
		await watch(winner);
		expect(await counted(winner)).toMatchObject({ played: 1, won: 1 });
	});

	test('30 days later only the ranking stays, and it counts for everyone', async () => {
		const { backend, leave, show, watch, counted, rows, ranking } = await start(2);
		await leave(1);
		await watch(1);
		await pass(backend, 30 * DAY - HOUR);
		await backend.mutation(internal.matches.keepUp);
		expect(await show()).toMatchObject({ state: 'over' });
		expect(await counted(0)).toEqual({ against: [] });
		await pass(backend, 2 * HOUR);
		await backend.mutation(internal.matches.keepUp);
		expect(await show()).toBeNull();
		expect(await counted(0)).toEqual({ played: 1, won: 1, against: [[1, 1, 0]] });
		expect(await counted(1)).toEqual({ played: 1, won: 0, against: [[0, 0, 1]] });
		for (const table of ['matchSteps', 'matchGames', 'matchPlaces'] as const)
			expect(await rows(table)).toBe(0);
		expect(await ranking()).toHaveLength(2);
	});

	test('a deleted account leaves only a place without a name', async () => {
		const { leave, watch, counted, players, ranking } = await start(3);
		await leave(1);
		await leave(2);
		for (const player of [0, 1, 2]) await watch(player);
		await players[1].mutation(api.players.deleteAccount);
		expect(await counted(0)).toEqual({ played: 1, won: 1, against: [[2, 1, 0]] });
		expect(await counted(1)).toEqual({ against: [] });
		expect((await ranking()).map(({ player }) => player)).toEqual([
			players[0].id,
			null,
			players[2].id
		]);
	});

	test('the owner can close a broken one, which counts for nobody', async () => {
		const { backend, code, show, enter, counted, ranking, players, rows } = await start(2);
		await enter();
		await backend.mutation(internal.owner.closeMatch, { code });
		expect(await show()).toEqual({ state: 'closed' });
		expect(await players[0].query(api.turns.board, { code })).toBeNull();
		expect(await ranking()).toEqual([]);
		expect(await counted(0)).toEqual({ against: [] });
		expect(await rows('matchSolutions')).toBe(0);
		await pass(backend, 2 * DAY);
		expect(await rows('matchSteps')).toBe(1);
		await expect(backend.mutation(internal.owner.closeMatch, { code })).rejects.toThrow();
	});
});
