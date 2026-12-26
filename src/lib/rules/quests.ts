import type { Size } from './board.ts';
import { addDays } from './daily.ts';
import { LEVEL_SIZES } from './level.ts';
import { starsFor } from './stars.ts';
import { SYMBOL_SETS } from './symbols.ts';

export const QUEST_XP = 100;
/** For finishing all three, on top */
export const ALL_QUESTS_XP = 50;

/** What only gets counted. The game says so itself, so nothing but quests may depend on it. */
export interface Counts {
	/** Finished games on 6×6 or bigger */
	bigGames: number;
	/** Finished games on 9×9 */
	nines: number;
	/** Finished games with Symbols */
	symbolGames: number;
	/** Letters and pictures that the player has placed */
	signs: number;
	matches: number;
}
export const NOTHING: Counts = { bigGames: 0, nines: 0, symbolGames: 0, signs: 0, matches: 0 };

/** What a player did since Monday */
export interface Week {
	/** On Daily Levels */
	results: { day: string; size: Size; mistakes: number }[];
	counts: Counts;
}

export interface Quest {
	/** Stays the same forever, because the backend remembers which ones a player has finished */
	id: string;
	text: string;
	goal: number;
	/** How far somebody is, which can be more than the goal */
	count: (week: Week) => number;
}

const quest = (id: string, goal: number, text: string, count: Quest['count']): Quest => ({
	id,
	goal,
	text,
	count
});

const levels = ({ results }: Week) => results.length;
const perfect = ({ results }: Week) => results.filter(({ mistakes }) => !mistakes).length;
const stars = ({ results }: Week) =>
	results.reduce((sum, { mistakes }) => sum + starsFor(mistakes), 0);
const perfectOn = (size: Size) => (week: Week) =>
	perfect({ ...week, results: week.results.filter((result) => result.size === size) });
/** Days with at least that many */
const daysWith =
	(least: number) =>
	({ results }: Week) =>
		[...new Set(results.map(({ day }) => day))].filter(
			(day) => results.filter((result) => result.day === day).length >= least
		).length;
const all = LEVEL_SIZES.length;

/**
 * Easy, medium and hard, for three kinds of playing. All of them can be done alone, and still be begun
 * a few days into the week.
 */
const QUESTS: [easy: Quest[], medium: Quest[], hard: Quest[]][] = [
	// Playing Daily Levels
	[
		[
			quest('days-3', 3, 'Finish a Daily Level on 3 days', daysWith(1)),
			quest('levels-5', 5, 'Finish 5 Daily Levels', levels)
		],
		[
			quest('days-5', 5, 'Finish a Daily Level on 5 days', daysWith(1)),
			quest('all-1', 1, 'Finish all four Daily Levels on one day', daysWith(all)),
			quest('levels-10', 10, 'Finish 10 Daily Levels', levels)
		],
		[
			quest('levels-16', 16, 'Finish 16 Daily Levels', levels),
			quest('all-3', 3, 'Finish all four Daily Levels on 3 days', daysWith(all))
		]
	],
	// Playing them well
	[
		[
			quest('perfect-2', 2, 'Finish 2 Daily Levels without a Mistake', perfect),
			quest('stars-12', 12, 'Get 12 Stars on Daily Levels', stars)
		],
		[
			quest('perfect-5', 5, 'Finish 5 Daily Levels without a Mistake', perfect),
			quest('stars-30', 30, 'Get 30 Stars on Daily Levels', stars),
			quest('perfect-8x8', 1, 'Finish a Daily 8×8 without a Mistake', perfectOn(8))
		],
		[
			quest('perfect-9x9', 1, 'Finish a Daily 9×9 without a Mistake', perfectOn(9)),
			quest('perfect-10', 10, 'Finish 10 Daily Levels without a Mistake', perfect)
		]
	],
	// Playing anything
	[
		[
			quest('symbols-2', 2, 'Finish 2 games with Symbols', ({ counts }) => counts.symbolGames),
			quest('signs-40', 40, 'Place 40 letters or pictures', ({ counts }) => counts.signs)
		],
		[
			quest('big-8', 8, 'Finish 8 games on 6×6 or bigger', ({ counts }) => counts.bigGames),
			quest('signs-120', 120, 'Place 120 letters or pictures', ({ counts }) => counts.signs),
			quest('symbols-6', 6, 'Finish 6 games with Symbols', ({ counts }) => counts.symbolGames)
		],
		[
			quest('nines-4', 4, 'Finish 4 games on 9×9', ({ counts }) => counts.nines),
			quest('signs-300', 300, 'Place 300 letters or pictures', ({ counts }) => counts.signs)
		]
	]
];

/** An extra for those who play with others */
const MATCH_QUESTS = [1, 2, 3].map((goal) =>
	quest(
		`matches-${goal}`,
		goal,
		goal === 1 ? 'Finish a Match' : `Finish ${goal} Matches`,
		({ counts }) => counts.matches
	)
);

/** The Monday of the week that this day is in. Weeks have no other name. */
export const weekOf = (day: string) =>
	addDays(day, -((new Date(Date.parse(day)).getUTCDay() + 6) % 7));
export const lastDayOfWeek = (week: string) => addDays(week, 6);

const WEEK = 7 * 24 * 60 * 60 * 1000;

/**
 * Everyone gets the same ones, which come from the week alone. Each of the three is about another kind of
 * playing, and none comes back for six weeks. Changing the lists above changes the running week too, so
 * only do that when it is over, or let it begin with a later week.
 */
export function questsOf(week: string): { main: Quest[]; extra: Quest } {
	const number = Math.floor(Date.parse(week) / WEEK);
	const main = [0, 1, 2].map((difficulty) => {
		const quests = QUESTS[(number + difficulty) % QUESTS.length][difficulty];
		return quests[Math.floor(number / QUESTS.length) % quests.length];
	});
	return { main, extra: MATCH_QUESTS[number % MATCH_QUESTS.length] };
}

interface Statistics {
	modes: Record<string, { gamesWon: number }>;
	collection?: Record<string, number>;
}

/** What somebody did between two states of their statistics */
export function countGames(before: Statistics, now: Statistics): Omit<Counts, 'matches'> {
	const news = Object.entries(now.modes).map(([key, { gamesWon }]) => ({
		size: Number(key.split('-').at(-1)),
		hasSymbols: SYMBOL_SETS.some((set) => key.startsWith(`${set}-`)),
		games: more(before.modes[key]?.gamesWon, gamesWon)
	}));
	const sum = (which: (mode: (typeof news)[number]) => boolean) =>
		news.filter(which).reduce((sum, { games }) => sum + games, 0);
	return {
		bigGames: sum(({ size }) => size >= 6),
		nines: sum(({ size }) => size === 9),
		symbolGames: sum(({ hasSymbols }) => hasSymbols),
		signs: Object.entries(now.collection ?? {}).reduce(
			(sum, [sign, count]) => sum + more(before.collection?.[sign], count),
			0
		)
	};
}

/** Never less than nothing, whatever a device says */
const more = (before = 0, now: number) => Math.max(0, now - before) || 0;
