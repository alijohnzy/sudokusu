import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export default defineSchema({
	/** One for every account. Google's account number is with the sign-in, never in here. */
	players: defineTable({
		/** Null when the player stays hidden, and missing until they have chosen */
		nickname: v.optional(v.union(v.string(), v.null())),
		/** The same for "Ada" and "ADA", so that only one player has it */
		nicknameKey: v.optional(v.string())
	}).index('by_nicknameKey', ['nicknameKey']),
	/** Always empty in the live game, see testPlayers.ts */
	testPlayers: defineTable({ name: v.string(), player: v.id('players') }).index('by_name', ['name'])
});
