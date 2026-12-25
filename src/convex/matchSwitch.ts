// Whether players can play Matches now, and how much Matches may cost in a month. The owner changes
// this with owner:setMatches, without a new version, and open pages follow at once.
import { v, type Infer } from 'convex/values';
import { dayOf } from '../lib/rules/daily.ts';
import { isQuick, type MatchSettings } from '../lib/rules/matchSettings.ts';
import { monthOf } from '../lib/rules/points.ts';
import { env, type MutationCtx, type QueryCtx } from './_generated/server';
import type { vSwitch } from './matchShapes';

type Switch = Infer<typeof vSwitch>;

/** What the free plan of Convex has room for in a month, next to everything else */
const MOST_CALLS = 600_000;
/** What a Match needs for each of its players. The backend cannot count its own calls. */
const QUICK_CALLS = 200;
const SLOW_CALLS = 50;

export const vNoNew = v.union(
	v.literal('PAUSED'),
	v.literal('NO_NEW'),
	/** The Matches of this month have used up their calls */
	v.literal('MONTH_IS_FULL')
);

export async function readSwitch(ctx: QueryCtx) {
	const row = await ctx.db.query('matchSwitch').first();
	// Players see nothing of Matches until the owner opens them
	const state: Switch = env.TEST_PLAYERS === 'yes' ? 'open' : 'closed';
	return {
		state,
		resumed: 0,
		mostCalls: MOST_CALLS,
		quickCalls: QUICK_CALLS,
		slowCalls: SLOW_CALLS,
		...row
	};
}

/** Whether players can move, and Turns end */
export const isRunning = (state: Switch) => state === 'open' || state === 'no new';

/** Why nobody can create or start a Match now, or null */
export async function whyNoNew(ctx: QueryCtx): Promise<Infer<typeof vNoNew> | null> {
	const { state, mostCalls } = await readSwitch(ctx);
	if (!isRunning(state)) return 'PAUSED';
	if (state === 'no new') return 'NO_NEW';
	return ((await findMonth(ctx))?.calls ?? 0) < mostCalls ? null : 'MONTH_IS_FULL';
}

/** For a Match that starts now */
export async function countCalls(
	ctx: MutationCtx,
	settings: Pick<MatchSettings, 'seconds'>,
	players: number
): Promise<void> {
	const { quickCalls, slowCalls } = await readSwitch(ctx);
	const calls = players * (isQuick(settings) ? quickCalls : slowCalls);
	const known = await findMonth(ctx);
	if (known) await ctx.db.patch('matchCalls', known._id, { calls: known.calls + calls });
	else await ctx.db.insert('matchCalls', { month: thisMonth(), calls });
}

const thisMonth = () => monthOf(dayOf(Date.now()));

const findMonth = (ctx: QueryCtx) =>
	ctx.db
		.query('matchCalls')
		.withIndex('by_month', (q) => q.eq('month', thisMonth()))
		.unique();
