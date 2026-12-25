import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (value: string | undefined) => value || undefined;

export const variables = defineEnvVars({
	PUBLIC_CONVEX_URL: {
		public: true,
		schema: optional,
		description: 'The backend. Without it nobody can sign in, and the game stays on the device.'
	},
	// Convex writes it with this name, but no browser needs it
	PUBLIC_CONVEX_SITE_URL: {
		public: false,
		schema: optional,
		description:
			'Where the backend answers Google. Players go through /oauth/google/callback first.'
	},
	PUBLIC_TEST_PLAYERS: {
		public: true,
		schema: optional,
		description: 'Set for a backend with TEST_PLAYERS, to offer signing in without Google.'
	}
});
