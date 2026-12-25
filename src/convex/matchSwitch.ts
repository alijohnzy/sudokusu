// Whether players can play Matches now, and how much Matches may cost in a month. The owner changes
// this with owner:setMatches, without a new version, and open pages follow at once.
import { v, type Infer } from 'convex/values';
import { dayOf } from '../lib/rules/daily.ts';
import { isQuick, type MatchSettings } from '../lib/rules/matchSettings.ts';
import { monthOf } from '../lib/rules/points.ts';
import { env, type MutationCtx, type QueryCtx } from './_generated/server';
import type { vSwitch } from './matchShapes';

type Switch = Infer<typeof vSwitch>;

/**
 * How much Matches may read and write in the database in a month, in megabytes. The free plan of Convex
 * has room for 1,000, for everything that is online. Its million calls would last longer.
 */
const MOST_TRAFFIC = 600;
/** About how many Turns a Match has, with some Mistakes */
const TURNS = { 6: 16, 8: 26, 9: 35 };
/**
 * What a Turn needs, in megabytes. In a quick Match everyone watches it, and in a slow one a player opens
 * the game for it. Measured with whole Matches, because the backend does not know its own traffic.
 */
const quickTurn = (players: number) => 0.008 + 0.006 * players;
const SLOW_TURN = 0.03;

export const vNoNew = v.union(
	v.literal('PAUSED'),
	v.literal('NO_NEW'),
	/** The Matches of this month have used up their traffic */
	v.literal('MONTH_IS_FULL')
);

export async function readSwitch(ctx: QueryCtx) {
	const row = await ctx.db.query('matchSwitch').first();
	// Players see nothing of Matches until the owner opens them. Tests play very many in a month.
	const isTest = env.TEST_PLAYERS === 'yes';
	const state: Switch = isTest ? 'open' : 'closed';
	const mostTraffic = isTest ? Infinity : MOST_TRAFFIC;
	return { state, resumed: 0, mostTraffic, hasExtras: isTest, ...row };
}

/** Whether players can move, and Turns end */
export const isRunning = (state: Switch) => state === 'open' || state === 'no new';

/** Why nobody can create or start a Match now, or null */
export async function whyNoNew(ctx: QueryCtx): Promise<Infer<typeof vNoNew> | null> {
	const { state, mostTraffic } = await readSwitch(ctx);
	if (!isRunning(state)) return 'PAUSED';
	if (state === 'no new') return 'NO_NEW';
	return ((await findMonth(ctx))?.traffic ?? 0) < mostTraffic ? null : 'MONTH_IS_FULL';
}

/** For a Match that starts now */
export async function countTraffic(
	ctx: MutationCtx,
	settings: Pick<MatchSettings, 'seconds' | 'size'>,
	players: number
): Promise<void> {
	const traffic = TURNS[settings.size] * (isQuick(settings) ? quickTurn(players) : SLOW_TURN);
	const known = await findMonth(ctx);
	if (known) await ctx.db.patch('matchTraffic', known._id, { traffic: known.traffic + traffic });
	else await ctx.db.insert('matchTraffic', { month: thisMonth(), traffic });
}

const thisMonth = () => monthOf(dayOf(Date.now()));

const findMonth = (ctx: QueryCtx) =>
	ctx.db
		.query('matchTraffic')
		.withIndex('by_month', (q) => q.eq('month', thisMonth()))
		.unique();
