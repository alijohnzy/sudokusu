import { defineApp } from 'convex/server';
import { v } from 'convex/values';
import aggregate from '@convex-dev/aggregate/convex.config.js';
import auth from '@convex-dev/auth/convex.config.js';
import google from '@convex-dev/auth/components/google/convex.config.js';
import rateLimiter from '@convex-dev/rate-limiter/convex.config.js';

const app = defineApp({
	env: {
		AUTH_GOOGLE_CLIENT_ID: v.string(),
		AUTH_GOOGLE_CLIENT_SECRET: v.string(),
		/** Where the game runs, such as https://sudokusu.app, with commas between them */
		SITES: v.string(),
		/**
		 * The two keys for notifications, from "bun scripts/push-keys.ts". Players can turn them on only
		 * while these are there. With new keys, everybody has to turn them on again.
		 */
		PUSH_PUBLIC_KEY: v.optional(v.string()),
		PUSH_PRIVATE_KEY: v.optional(v.string()),
		/** "yes" lets anyone sign in as a test player. Never set this for the live game. */
		TEST_PLAYERS: v.optional(v.string())
	}
});

app.use(auth);
app.use(rateLimiter);
app.use(aggregate);
app.use(google, {
	httpPrefix: '/oauth/google',
	env: {
		CLIENT_ID: app.env.AUTH_GOOGLE_CLIENT_ID,
		CLIENT_SECRET: app.env.AUTH_GOOGLE_CLIENT_SECRET
	}
});

export default app;
