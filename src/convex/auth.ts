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

export const { signOut, refreshSession } = auth;

/** The same component, but starting a sign-in goes through the limit */
const google: typeof components.authGoogle = Object.create(components.authGoogle, {
	provider: {
		value: Object.create(components.authGoogle.provider, {
			_internal_dangerous_createAuthorizationRequest: { value: internal.limits.askGoogle }
		})
	}
});

export const { startSignInWithGoogle, completeSignInWithGoogle } = setupGoogle(auth, {
	component: google,
	allowedRedirectOrigins: env.SITES.split(',')
}).attachUserCallbacks({ createUser: internal.players.createFromGoogle });
