// What the devices of a player share: statistics, started Levels and Results.
import { getAuthUserId } from '@convex-dev/auth/server';
import { ConvexError, v, type Infer } from 'convex/values';
import { continueStreak, dayOf, endOf, keptSince, readDaily } from '../lib/rules/daily.ts';
import { countGames, type Counts } from '../lib/rules/quests.ts';
import { cutToTenths, shortestTime } from '../lib/rules/result.ts';
import { SIGNS, STATISTICS_KEYS } from '../lib/rules/symbols.ts';
import { streakXp, xpFor } from '../lib/rules/xp.ts';
import type { Id } from './_generated/dataModel';
import { mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { findLevel } from './daily';
import { addResult, findResult } from './leaderboards';
import { limits } from './limits';
import { checkQuests } from './quests';
import { vPlace, vResult, vStatistics } from './schema';
import { signedInPlayer } from './signedIn';
import { addXp } from './xp';

type Result = Infer<typeof vResult>;
type Place = Infer<typeof vPlace>;

/** Why a Result is not the one that the device sent */
const vNote = v.union(
	/** An earlier Result of this Level counts */
	v.literal('KNOWN'),
	/** The place in the account had more time or Mistakes, so those count */
	v.literal('SAVED_PLACE'),
	/** Refused */
	v.literal('TOO_FAST'),
	/** The day of the Daily Level had ended */
	v.literal('TOO_LATE'),
	v.literal('BROKEN')
);
const vAnswer = vResult.extend({
	note: v.optional(vNote),
	/**
	 * The XP for a Daily Level, for the Streak when it is the first one of its day, and for the quests
	 * that were finished in the same step
	 */
	earned: v.optional(
		v.object({ result: v.number(), streak: v.number(), quests: v.optional(v.number()) })
	)
});
type Answer = Infer<typeof vAnswer>;

/** How many Results a device gets at once */
const BATCH = 1000;
/** Results are not always saved in the order of their time, so a device gets the last ones again. */
const OVERLAP = 60_000;

/** Everything in the account that a device needs. `known` is what it already has. */
export const changes = query({
	args: { known: v.optional(v.object({ player: v.string(), resultsUntil: v.number() })) },
	returns: v.union(
		v.object({
			player: v.id('players'),
			/** By device */
			statistics: v.record(v.string(), vStatistics),
			startedLevels: v.array(vPlace),
			/** Only the new ones, oldest first */
			results: v.array(vResult),
			resultsUntil: v.number(),
			hasMore: v.boolean()
		}),
		v.null()
	),
	handler: async (ctx, { known }) => {
		const player = await getAuthUserId<'players'>(ctx);
		if (!player) return null;

		const until = known?.player === player ? known.resultsUntil : 0;
		const [devices, places, results] = await Promise.all([
			ctx.db
				.query('deviceStatistics')
				.withIndex('by_player_device', (q) => q.eq('player', player))
				.collect(),
			ctx.db
				.query('startedLevels')
				.withIndex('by_player_level', (q) => q.eq('player', player))
				.collect(),
			ctx.db
				.query('results')
				.withIndex('by_player', (q) => q.eq('player', player).gt('_creationTime', until - OVERLAP))
				.take(BATCH)
		]);
		return {
			player,
			statistics: Object.fromEntries(devices.map(({ device, statistics }) => [device, statistics])),
			startedLevels: places.map(({ level, numbers, pencilMarks, time, mistakes, withNumbers }) => ({
				level,
				numbers,
				pencilMarks,
				time,
				mistakes,
				withNumbers
			})),
			results: results.map(({ level, time, mistakes, withNumbers }) => ({
				level,
				time,
				mistakes,
				withNumbers
			})),
			resultsUntil: Math.max(until, results.at(-1)?._creationTime ?? 0),
			hasMore: results.length === BATCH
		};
	}
});

/**
 * Saves what a device has. Sending the same again changes nothing. The answer has the Results as
 * they count now, and leaves out the ones that have to wait.
 */
export const save = mutation({
	args: {
		/** Made up by the device when somebody signs in */
		device: v.string(),
		statistics: vStatistics,
		startedLevels: v.array(vPlace),
		results: v.array(vResult)
	},
	returns: v.array(vAnswer),
	handler: async (ctx, { device, statistics, startedLevels, results }) => {
		const player = await signedInPlayer(ctx);
		const news = await saveStatistics(ctx, player, device, statistics);
		const answers: Answer[] = [];
		for (const result of results) {
			const answer = await saveResult(ctx, player, result);
			if (answer) answers.push(answer);
		}
		const last = answers.findLast(({ earned }) => earned);
		if (last || Object.values(news).some(Boolean)) {
			const quests = await checkQuests(ctx, player, news);
			if (last && quests) last.earned!.quests = quests;
		}
		for (const place of startedLevels) await savePlace(ctx, player, place);
		return answers;
	}
});

/** Returns what the player did since the last time. Nothing for a new device, which brings old games. */
async function saveStatistics(
	ctx: MutationCtx,
	player: Id<'players'>,
	device: string,
	statistics: Infer<typeof vStatistics>
): Promise<Partial<Counts>> {
	const { modes, collection = {} } = statistics;
	const isKnown =
		Object.keys(modes).every((key) => STATISTICS_KEYS.includes(key)) &&
		Object.keys(collection).every((sign) => (SIGNS as string[]).includes(sign));
	if (device.length > 36 || !isKnown) throw new ConvexError('BROKEN');
	const known = await ctx.db
		.query('deviceStatistics')
		.withIndex('by_player_device', (q) => q.eq('player', player).eq('device', device))
		.unique();
	if (known) {
		await ctx.db.patch('deviceStatistics', known._id, { statistics });
		return countGames(known.statistics, statistics);
	}
	await count(ctx, player, 'addDevice');
	await ctx.db.insert('deviceStatistics', { player, device, statistics });
	return {};
}

/** Fails when there were too many, and then nothing is saved. The device tries again later. */
async function count(
	ctx: MutationCtx,
	player: Id<'players'>,
	what: 'addDevice' | 'startLevel'
): Promise<void> {
	const { ok } = await limits.limit(ctx, what, { key: player });
	if (!ok) throw new ConvexError('TOO_MANY');
}

/**
 * Null when it has to wait: the player has finished too many in the last hour, or the clock of the
 * device was ahead, and the day of the Level has not begun.
 */
async function saveResult(
	ctx: MutationCtx,
	player: Id<'players'>,
	sent: Result
): Promise<Answer | null> {
	const { level } = sent;
	const board = await findLevel(ctx, level);
	if (!board && isYetToBegin(level)) return null;
	if (!board || !isTime(sent.time) || !isCount(sent.mistakes)) return { ...sent, note: 'BROKEN' };
	const result = { ...sent, time: cutToTenths(sent.time) };

	const known = await findResult(ctx, player, level);
	if (known) {
		const isSame = known.time === result.time && known.mistakes === result.mistakes;
		return {
			level,
			time: known.time,
			mistakes: known.mistakes,
			withNumbers: known.withNumbers,
			...(!isSame && { note: 'KNOWN' })
		};
	}
	if (sent.time < shortestTime(board.size, board.givens)) return { ...sent, note: 'TOO_FAST' };
	if (board.day && Date.now() >= endOf(board.day)) return { ...sent, note: 'TOO_LATE' };
	const { ok } = await limits.limit(ctx, 'finishLevel', { key: player });
	if (!ok) return null;

	const place = await findPlace(ctx, player, level);
	if (place) await ctx.db.delete('startedLevels', place._id);
	const time = Math.max(result.time, cutToTenths(place?.time ?? 0));
	const mistakes = Math.max(result.mistakes, place?.mistakes ?? 0);
	// On any other board there is nothing to put them in place of
	const canChoose = !!board.day && !!board.symbols;
	const withNumbers = (canChoose && (sent.withNumbers || place?.withNumbers)) || undefined;
	await addResult(ctx, { player, level, time, mistakes, withNumbers });
	const isHigher = time > result.time || mistakes > result.mistakes;
	return {
		level,
		time,
		mistakes,
		withNumbers,
		...(isHigher && { note: 'SAVED_PLACE' }),
		...(board.day && {
			earned: {
				result: xpFor(board.size, mistakes, withNumbers),
				streak: await keepStreak(ctx, player, board.day)
			}
		})
	};
}

/** Also true right after midnight, until the boards of the new day are open */
const isYetToBegin = (level: string) => (readDaily(level)?.day ?? '') >= dayOf(Date.now());

/** Returns the XP for it, which is 0 when this day already counts. */
async function keepStreak(ctx: MutationCtx, player: Id<'players'>, day: string): Promise<number> {
	const { streak } = (await ctx.db.get('players', player))!;
	if (streak?.last === day) return 0;
	const longer = continueStreak(streak, day);
	await ctx.db.patch('players', player, { streak: longer });
	const xp = streakXp(longer.days);
	await addXp(ctx, player, xp);
	return xp;
}

/** Keeps the place with more playing time. */
async function savePlace(ctx: MutationCtx, player: Id<'players'>, place: Place): Promise<void> {
	const known = await findPlace(ctx, player, place.level);
	if (known && known.time >= place.time) return;
	const board = await findLevel(ctx, place.level);
	if (!board || !isPlace(place, board.size, board.givens.length)) return;
	if (board.day && board.day < keptSince(dayOf(Date.now()))) return;
	if (await findResult(ctx, player, place.level)) return;
	const mistakes = Math.max(place.mistakes, known?.mistakes ?? 0);
	// Older versions of the game say nothing about it
	const withNumbers = place.withNumbers || known?.withNumbers;
	if (known) return ctx.db.patch('startedLevels', known._id, { ...place, mistakes, withNumbers });
	await count(ctx, player, 'startLevel');
	await ctx.db.insert('startedLevels', { ...place, player });
}

const isTime = (value: number) => Number.isFinite(value) && value >= 0;
const isCount = (value: number) => Number.isInteger(value) && value >= 0;

function isPlace(place: Place, size: number, cells: number): boolean {
	const { numbers, pencilMarks, time, mistakes } = place;
	return (
		isTime(time) &&
		isCount(mistakes) &&
		numbers.length === cells &&
		numbers.every((number) => isCount(number) && number <= size) &&
		pencilMarks.length === cells &&
		pencilMarks.every(
			(marks) =>
				marks.length <= size && marks.every((mark) => isCount(mark) && mark > 0 && mark <= size)
		)
	);
}

const findPlace = (ctx: QueryCtx, player: Id<'players'>, level: string) =>
	ctx.db
		.query('startedLevels')
		.withIndex('by_player_level', (q) => q.eq('player', player).eq('level', level))
		.unique();
