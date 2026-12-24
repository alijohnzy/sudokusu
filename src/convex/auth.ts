import { setupGoogle } from '@convex-dev/auth/methods/google/server';
import { setupConvexAuth } from '@convex-dev/auth/server';
import { components, internal } from './_generated/api';
import { env } from './_generated/server';

const HOUR = 60 * 60;
const DAY = 24 * HOUR;

/** A sign-in lasts a year, or 90 days without opening the game. In seconds. */
export const LIFETIMES = {
	// The longest that Convex allows. Every renewal costs a function call.
	accessTokenTtlSeconds: HOUR,
	refreshInactivityTimeoutSeconds: 90 * DAY,
	sessionMaxLifetimeSeconds: 365 * DAY
};

const auth = setupConvexAuth({
	component: components.auth,
	usersTable: 'players',
	...LIFETIMES
});

export const { signOut, refreshSession, isAuthenticated } = auth;

export const { startSignInWithGoogle, completeSignInWithGoogle } = setupGoogle(auth, {
	component: components.authGoogle,
	allowedRedirectOrigins: env.SITES.split(',')
}).attachUserCallbacks({ createUser: internal.players.createFromGoogle });
