import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

const vModeStatistics = v.object({
	gamesWon: v.number(),
	fastestWin: v.union(v.number(), v.null()),
	longestWin: v.union(v.number(), v.null()),
	totalPlayTime: v.number(),
	mistakes: v.number(),
	perfectGames: v.number(),
	threeStarGames: v.number(),
	twoStarGames: v.number(),
	oneStarGames: v.number()
});
export const vStatistics = v.object({
	/** By Size. Convex takes no field names that are numbers, so this cannot be an object. */
	modes: v.record(v.string(), vModeStatistics),
	totalMistakes: v.number(),
	totalGamesWon: v.number()
});

/** `level` is the address of the Level. Times are in seconds. */
export const vResult = v.object({ level: v.string(), time: v.number(), mistakes: v.number() });

/** Where a player stopped in a started Level */
export const vPlace = vResult.extend({
	/** Every cell in reading order, with 0 for an empty one */
	numbers: v.array(v.number()),
	pencilMarks: v.array(v.array(v.number()))
});

export const vStreak = v.object({ last: v.string(), days: v.number(), longest: v.number() });

// Everything of a player has to go in removePlayer
export default defineSchema({
	/** One for every account. Google's account number is with the sign-in, never in here. */
	players: defineTable({
		/** Null when the player stays hidden, and missing until they have chosen */
		nickname: v.optional(v.union(v.string(), v.null())),
		/** The same for "Ada" and "ADA", so that only one player has it */
		nicknameKey: v.optional(v.string()),
		/** Of days with a Daily Level, see daily.ts in the rules */
		streak: v.optional(vStreak),
		/** Only the month, such as 2026-12. Accounts that nobody uses go away. */
		lastVisit: v.string()
	})
		.index('by_nicknameKey', ['nicknameKey'])
		.index('by_lastVisit', ['lastVisit']),
	/** So that a device that was offline finds out. The id says nothing about who it was. */
	deletedPlayers: defineTable({ player: v.id('players') }).index('by_player', ['player']),
	/** Each device counts for itself. The game adds them up. */
	deviceStatistics: defineTable({
		player: v.id('players'),
		device: v.string(),
		statistics: vStatistics
	}).index('by_player_device', ['player', 'device']),
	startedLevels: defineTable(vPlace.extend({ player: v.id('players') }))
		.index('by_player_level', ['player', 'level'])
		.index('by_level', ['level']),
	/** Shared Levels are not in here, because their address has the board */
	dailyLevels: defineTable({
		/** Such as 2026-12-24 */
		day: v.string(),
		size: v.number(),
		givens: v.array(v.number()),
		/** Missing for numbers. Players cannot change it. */
		symbols: v.optional(v.string()),
		/** False until the day starts, because nobody may see the board before */
		isOpen: v.boolean()
	})
		.index('by_day_size', ['day', 'size'])
		.index('by_isOpen_day_size', ['isOpen', 'day', 'size']),
	/** Only leaderboards.ts writes in here */
	results: defineTable(
		vResult.extend({
			player: v.id('players'),
			/** What a Leaderboard sorts by, with the lowest first. Each Game Mode has its own numbers. */
			ranking: v.array(v.number()),
			/** Whether the player has a Nickname */
			isPublic: v.boolean()
		})
	)
		.index('by_player', ['player'])
		.index('by_player_level', ['player', 'level'])
		.index('by_player_isPublic', ['player', 'isPublic'])
		.index('by_level_isPublic_ranking', ['level', 'isPublic', 'ranking'])
		.index('by_level_isPublic_time', ['level', 'isPublic', 'time']),
	/** What the Daily Levels of a month add up to. Changes together with the Results. */
	monthlyPoints: defineTable({
		player: v.id('players'),
		/** Such as 2026-12 */
		month: v.string(),
		points: v.number(),
		/** In seconds */
		time: v.number(),
		games: v.number(),
		wins: v.number(),
		ranking: v.array(v.number()),
		isPublic: v.boolean()
	})
		.index('by_player_month', ['player', 'month'])
		.index('by_month_isPublic_ranking', ['month', 'isPublic', 'ranking']),
	/** Always empty in the live game, see testPlayers.ts */
	testPlayers: defineTable({ name: v.string(), player: v.id('players') }).index('by_name', ['name'])
});
