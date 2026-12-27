import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';
import { vGame, vSettings, vStep, vSwitch } from './matchShapes';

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
	totalGamesWon: v.number(),
	/** How often the player has placed each letter and picture. Older versions of the game send none. */
	collection: v.optional(v.record(v.string(), v.number()))
});

/** `level` is the address of the Level. Times are in seconds. */
export const vResult = v.object({
	level: v.string(),
	time: v.number(),
	mistakes: v.number(),
	/** Only on a Daily Level: the player had numbers in place of its Symbols, which gives less XP. */
	withNumbers: v.optional(v.boolean())
});

/** Where a player stopped in a started Level */
export const vPlace = vResult.extend({
	/** Every cell in reading order, with 0 for an empty one */
	numbers: v.array(v.number()),
	pencilMarks: v.array(v.array(v.number()))
});

/** Where a browser gets its messages, see webPush.ts */
export const vAddress = v.object({ endpoint: v.string(), p256dh: v.string(), auth: v.string() });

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
		/** Everything the player has earned. Missing until the backend has counted what they did before. */
		xp: v.optional(v.number()),
		/** Only the month, such as 2026-12. Accounts that nobody uses go away. */
		lastVisit: v.string(),
		/** The finished Matches whose end they have seen */
		matches: v.optional(v.object({ played: v.number(), won: v.number() }))
	})
		.index('by_nicknameKey', ['nicknameKey'])
		.index('by_lastVisit', ['lastVisit'])
		.index('by_xp', ['xp']),
	/** What a player did for the quests of one week. Each has one row at most, for the last such week. */
	quests: defineTable({
		player: v.id('players'),
		/** The Monday that it began on */
		week: v.string(),
		counts: v.object({
			bigGames: v.number(),
			nines: v.number(),
			symbolGames: v.number(),
			signs: v.number(),
			matches: v.number()
		}),
		/** The ids of those that have given their XP */
		done: v.array(v.string())
	}).index('by_player', ['player']),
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
		/** Missing for numbers, which every board had before December 27, 2026 */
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
	/** What everyone in a Match may know, and what rarely changes */
	matches: defineTable({
		/** What stands in the link, such as K7RM4P */
		code: v.string(),
		settings: vSettings,
		/** The version of the rules that it started with */
		rules: v.number(),
		state: v.union(
			v.literal('invite'),
			v.literal('running'),
			v.literal('over'),
			/** It never started, or the owner closed it */
			v.literal('closed')
		),
		/** When an Invite closes, or everything about the Match goes away. Null while it runs. */
		until: v.union(v.number(), v.null()),
		/** The one that "Play again" has made */
		next: v.optional(v.id('matches')),
		/** The one whose "Play again" has made this one */
		previous: v.optional(v.id('matches')),
		/**
		 * In the order in which they joined, with the Creator first. Everything else only knows the
		 * number of a player in here, so a deleted account only has to go from this list.
		 */
		players: v.array(
			v.object({
				player: v.union(v.id('players'), v.null()),
				colour: v.number(),
				/** Whether they wait for the start of a quick Match */
				isHere: v.boolean()
			})
		)
	})
		.index('by_code', ['code'])
		.index('by_state_until', ['state', 'until']),
	/** What changes with every Turn. Only its players may see it. */
	matchGames: defineTable({
		match: v.id('matches'),
		game: vGame,
		/** The order of the first Round, to show the Match again from the start */
		order: v.array(v.number()),
		/** How many there are in matchSteps */
		steps: v.number(),
		/** When the running Turn began and ends. The end is null once the Match is over. */
		began: v.number(),
		until: v.union(v.number(), v.null()),
		/** Ends the Turn when its time is up */
		timer: v.id('_scheduled_functions')
	})
		.index('by_match', ['match'])
		.index('by_until', ['until']),
	/** Nobody may ever see this. It goes away at the end. */
	matchSolutions: defineTable({ match: v.id('matches'), solution: v.array(v.number()) }).index(
		'by_match',
		['match']
	),
	/** What happened in a Match. A Turn is one of these, or two with an Extra Move. */
	matchSteps: defineTable({ match: v.id('matches'), number: v.number(), step: vStep }).index(
		'by_match_number',
		['match', 'number']
	),
	/** Secret Pencil Marks, for every cell. Only their player may see them. They go away at the end. */
	matchMarks: defineTable({
		match: v.id('matches'),
		player: v.id('players'),
		marks: v.array(v.array(v.number()))
	}).index('by_match_player', ['match', 'player']),
	/**
	 * What a Match is for one player. Only they may see it. Somebody who has one, but is not in the list
	 * of the Match, was removed by the Creator.
	 */
	matchPlaces: defineTable({
		match: v.id('matches'),
		player: v.id('players'),
		/** False when they are out, and after the end. A player can be in 10 Matches at once. */
		isPlaying: v.boolean(),
		/** Whether it is their Turn */
		hasTurn: v.boolean(),
		/**
		 * Whether the Match is on their Matches page: until they have seen the end, and again when
		 * somebody wants to play again. Not once they have left.
		 */
		isListed: v.boolean(),
		/** How many Steps they have watched */
		seen: v.number(),
		/** Whether the Match counts for them. Before that, nothing may tell them who won. */
		hasSeenEnd: v.boolean(),
		/** They said "No thanks" to playing again. */
		saysNo: v.optional(v.boolean()),
		/** They want no notifications about this Match. */
		isMuted: v.optional(v.boolean()),
		/** When the Match was last on their screen. Only for players who get notifications. */
		lookedAt: v.optional(v.number()),
		/** When the Creator last got the message that somebody has joined */
		toldAt: v.optional(v.number()),
		/** Notices when their waiting page has not said "I am here" for a while */
		timer: v.optional(v.id('_scheduled_functions'))
	})
		.index('by_match_player', ['match', 'player'])
		.index('by_player_isPlaying', ['player', 'isPlaying'])
		.index('by_player_hasTurn', ['player', 'hasTurn'])
		.index('by_player_isListed', ['player', 'isListed']),
	/** The final ranking, with one row for every player. It stays for good. */
	matchRankings: defineTable({
		match: v.id('matches'),
		/** Null for a deleted account */
		player: v.union(v.id('players'), v.null()),
		place: v.number(),
		score: v.number(),
		hasWon: v.boolean(),
		gameMode: v.literal('classic'),
		kind: v.string(),
		size: v.number(),
		symbols: v.union(v.string(), v.null())
	})
		.index('by_match', ['match'])
		.index('by_player', ['player']),
	/** Each of the two players has a row. It only counts the Matches whose end this player has seen. */
	headToHeads: defineTable({
		player: v.id('players'),
		opponent: v.id('players'),
		/** How often the player finished ahead of the opponent, and behind */
		ahead: v.number(),
		behind: v.number(),
		/** When their last Match ended */
		last: v.number()
	})
		.index('by_player_opponent', ['player', 'opponent'])
		.index('by_player_last', ['player', 'last'])
		.index('by_opponent', ['opponent']),
	/** Where players get notifications. The address belongs to one browser on one device. */
	devices: defineTable({
		player: v.id('players'),
		/** Such as https://sudokusu.app, which a tap on a notification opens */
		site: v.string(),
		...vAddress.fields,
		/** How many messages it got since the player last opened the game anywhere */
		unanswered: v.number()
	})
		.index('by_player', ['player'])
		.index('by_endpoint', ['endpoint']),
	/** One row at most, see matchSwitch.ts */
	matchSwitch: defineTable({
		state: vSwitch,
		/** When Matches last went on after a pause */
		resumed: v.number(),
		mostTraffic: v.optional(v.number()),
		/** Whether players see finished Matches, "Played with" and the Head-to-Head */
		hasExtras: v.optional(v.boolean())
	}),
	/** How much the Matches of a month read and write in the database, in megabytes and by our estimate */
	matchTraffic: defineTable({
		/** Such as 2026-12 */
		month: v.string(),
		traffic: v.number()
	}).index('by_month', ['month']),
	/** Always empty in the live game, see testPlayers.ts */
	testPlayers: defineTable({ name: v.string(), player: v.id('players') }).index('by_name', ['name'])
});
