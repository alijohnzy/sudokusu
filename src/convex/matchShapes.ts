// What a Match looks like in the backend. The words are explained in match.ts of the rules.
import { v, type Validator } from 'convex/values';

const orNull = <T extends Validator<unknown, 'required', string>>(value: T) =>
	v.union(value, v.null());
const vNumbers = v.array(v.number());
const vSize = v.union(v.literal(6), v.literal(8), v.literal(9));

/** `areSettings` in the rules says which ones are possible. */
export const vSettings = v.object({
	kind: v.string(),
	size: vSize,
	lives: orNull(v.number()),
	hasOpenMarks: v.boolean(),
	/** The time per Turn */
	seconds: v.number(),
	/** Null for numbers */
	symbols: orNull(v.string()),
	/** The ones that the Match has drawn from an alphabet. Older versions of the game show the first nine. */
	letters: v.optional(v.string()),
	/** Missing in Matches from before 26 December 2026, and from devices with an older version of the game */
	hasHints: v.optional(v.boolean())
});

/** Whether players can play Matches, see matchSwitch.ts */
export const vSwitch = v.union(
	v.literal('closed'),
	v.literal('open'),
	/** The ones that are running go on */
	v.literal('no new'),
	/** Nobody can move, and no Turn ends. */
	v.literal('paused')
);

const vMarks = v.array(v.object({ number: v.number(), by: v.number() }));

const vStanding = v.object({
	score: v.number(),
	mistakes: v.number(),
	biggestCombo: v.number(),
	lives: orNull(v.number()),
	towardsExtraMove: v.number(),
	owesNumber: v.boolean(),
	missedLast: v.boolean(),
	out: orNull(
		v.object({
			why: v.union(v.literal('lives'), v.literal('missed'), v.literal('left')),
			turn: v.number(),
			place: v.number()
		})
	)
});

const vNext = v.object({
	turn: v.number(),
	round: v.number(),
	toPlay: vNumbers,
	played: vNumbers,
	last: orNull(v.number()),
	second: orNull(v.number()),
	winners: orNull(vNumbers)
});

/** The board and the players, as everyone in the Match sees them */
export const vGame = vNext.extend({
	size: vSize,
	lives: orNull(v.number()),
	hasOpenMarks: v.boolean(),
	cells: vNumbers,
	filledBy: v.array(orNull(v.number())),
	wrong: v.array(vNumbers),
	marks: v.array(vMarks),
	players: v.array(vStanding)
});

const vFilled = v.object({ cell: v.number(), number: v.number() });
const vAnyStep = v.object({ player: v.number(), standing: vStanding, next: vNext });

/** What one move did */
export const vStep = v.union(
	vAnyStep.extend({
		type: v.literal('number'),
		...vFilled.fields,
		isCorrect: v.boolean(),
		opened: v.array(vFilled)
	}),
	vAnyStep.extend({ type: v.literal('marks'), cell: v.number(), marks: vMarks }),
	vAnyStep.extend({ type: v.literal('missed') }),
	vAnyStep.extend({ type: v.literal('late') }),
	vAnyStep.extend({ type: v.literal('left') })
);

/** What players can do in their Turn. They leave with a function of its own. */
export const vMove = v.union(
	v.object({ type: v.literal('number'), ...vFilled.fields, second: v.optional(v.number()) }),
	v.object({ type: v.literal('marks'), cell: v.number(), numbers: vNumbers })
);
