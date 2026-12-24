import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export default defineSchema({
	/** One for every account. Google's account number is with the sign-in, never in here. */
	players: defineTable({}),
	/** Always empty in the live game, see testPlayers.ts */
	testPlayers: defineTable({ name: v.string(), player: v.id('players') }).index('by_name', ['name'])
});
