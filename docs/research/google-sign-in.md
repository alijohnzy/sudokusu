# Google sign-in on Convex: what works with this project (2026-12-21)

## Short answer

- Convex Auth and Better Auth both build and type-check with our exact versions (SvelteKit 3.5.3, Svelte 5.61.0, Vite 8.4.3, TypeScript 6.0.3) under the 7-day rule. I tested this in throwaway apps.
- Both can run fully in the browser, though Better Auth's SvelteKit guide uses one server route.
- **Convex Auth v2** is stable since November, and Convex recommends it for new projects. Its Svelte package is an alpha.
- **Better Auth** has the more mature Svelte package, which declares SvelteKit 3 support. Convex now steers new apps away from it.
- **Plain Google OIDC** needs no auth package, but Google's token lasts one hour, without reliable silent renewal.
- With both, the game starts offline and the session survives. Convex Auth can get stuck after a flaky reconnect until a reload.
- Google requires a public home page and a privacy policy for any production app.

## Comparison

| | Convex Auth v2 | Better Auth component | Plain OIDC |
|---|---|---|---|
| Backend package | 2.1.0, stable | 0.13.1, pre-1.0 | none |
| Svelte package | 1.0.0-alpha.0 | 0.10.0 | none (`setupAuth`) |
| SvelteKit 3 in peer range | No (`^2.21.0`, optional) | Yes | n/a |
| Server route | None | Optional | None |
| Tokens stored in | localStorage | HttpOnly cookie (with route) or localStorage | our choice |
| Default session | 30 days, fixed | 7 days, extended by use | 1 hour |
| Offline start shows | "loading" | signed out | our code |

## Does it work with SvelteKit 3, Svelte 5, Vite 8 and `ssr = false`?

**Convex Auth v2**
- The Svelte alpha declares `@sveltejs/kit ^2.21.0` as an optional peer ([npm][cas-npm]). Bun installed it anyway.
- Its browser entry imports nothing from SvelteKit ([source][cas-svelte]). Its server entry imports `$app/environment` ([source][cas-server]), which SvelteKit 3 [renamed][sk-mig]. The old name still works with a dev warning, and we would not use that entry.
- A plain install gives 0.1.4, which is for Convex Auth v1. The v2 version needs the `@alpha` tag ([README][cas-readme]).
- Convex's own docs list only React and Next.js as supported ([FAQ][ca-faq]), and link the Svelte package as community-maintained ([Svelte docs][cvx-svelte]).

**Better Auth**
- The Svelte package accepts SvelteKit 2 or 3 ([npm][cbas-npm]), and the [guide][ba-sk] targets SvelteKit 3.
- The guide pins `better-auth@~1.7.25`. The Svelte package is developed against 1.6.23 ([package.json][cbas-pkg]).
- `react` is a required peer of the Convex component ([npm][cba-npm]), so Bun installs it, but it did not reach the browser bundle.

**Plain OIDC**
- [`setupAuth()`][cvx-svelte] accepts any provider. Convex calls custom OIDC [an advanced feature][cvx-oidc] and recommends its supported providers.
- Convex finds Google's keys through discovery ([backend source][cvx-be]), so issuer `https://accounts.google.com` should work.

## Server routes or fully in the browser?

- **Convex Auth v2:** browser only. Google returns to `https://<deployment>.convex.site/oauth/google/callback`, then to our site ([OAuth guide][ca-oauth]).
- **Better Auth, documented SvelteKit way:** one proxy route, `src/routes/api/auth/[...all]/+server.ts` ([guide][ba-sk]). This adds a Vercel function.
- **Better Auth, browser only:** the `crossDomain` plugin, documented for [React SPAs][ba-react]. The Svelte adapter handles it ([source][cbas-src]) and it ran in my test, but the SvelteKit guide omits it.
- **Plain OIDC:** browser only, using a script that Google says to load [from its own server][gsi-setup].

## Offline

Tested in Chromium with a mocked backend and no service worker.

| Step | Convex Auth v2 | Better Auth (browser only) |
|---|---|---|
| Start offline | App runs, `useAuth()` stays "loading", tokens kept | App runs, shows signed out, cookie kept |
| Connection returns | Signed in automatically | Session returns automatically |
| Connection returns, but token refresh fails | **Stuck until reload**, then signed in | Not tested |

- The stuck state matches open issue [#363][ca-363], reported from production apps. Convex's client does not catch a failed refresh ([source][cvx-am]). Better Auth uses the same client but retries 11 times instead of 2 ([source][cbas-token]), so from the code it looks less exposed, not immune.
- Convex Auth's `useAuthToken()` still reports the stored sign-in while offline.
- Session limits: Convex Auth ends a session 30 days after sign-in, however often it is used ([source][ca-ttl]). Better Auth allows 7 days since last use ([docs][ba-session]). Both are configurable.
- **Our service worker caches every successful GET** (`src/service-worker/index.ts`). Better Auth reads its session and token by GET, so both would land in the cache. Convex Auth refreshes by POST, which the worker ignores, but its return URL with a one-time code would be cached.
- Plain OIDC: Google user ID tokens last [one hour][g-tokens]. Automatic re-sign-in has conditions, a 10-minute quiet period, and [fails in browsers with tracking prevention][gsi-auto].

## Maintenance

| Package | Latest | Open issues | Weekly downloads |
|---|---|---|---|
| [`@convex-dev/auth`][ca-gh] | 2.1.0, 2026-11-19 | 120 (v1 and v2) | 664,374 (mostly v1) |
| [`convex-auth-svelte`][cas-gh] | alpha, 2026-11-16 | 0 | 175 (15 for the alpha) |
| [`@convex-dev/better-auth`][cba-gh] | 0.13.1, 2026-11-20 | 62 | 440,127 |
| [`convex-better-auth-svelte`][cbas-gh] | 0.10.0, 2026-10-15 | 1 | 11,750 |
| [`convex-svelte`][csv-gh] (official) | 0.15.1, 2026-10-14 | 0 | not checked |

- Both Svelte adapters come from one author. A draft pull request to move the Convex Auth one into the official package ([#983][ca-983]) has no maintainer reply.
- Convex says parts of Better Auth "don't fit quite right", encourages new apps to use Convex Auth, and plans migration guides ([FAQ][ca-faq]).
- Open Convex Auth v2 gaps that affect us: no account picker after sign-out ([#988][ca-988]), and a repeated callback can strand the user on an error page ([#937][ca-937], seen on iOS Safari).

## What Google requires

- **OAuth client:** a web client ID. Convex Auth and Better Auth also need its secret, stored in Convex. Plain OIDC needs only the ID and our site as an allowed origin ([setup][gsi-setup]).
- **Consent screen:** app name, support email, authorized domains, home page and privacy policy links ([setup][gsi-setup]).
- **Privacy policy:** production apps need a public home page that describes the app and links to it, on a verified domain we own ([policy][g-policy]). The policy must be on the same domain as the home page ([brand verification][g-brand]).
- **Verification:** name, email and profile are non-sensitive, so full verification is [not mandatory][g-verify]. Showing our name and logo needs brand verification, usually minutes, sometimes 2-3 business days ([brand verification][g-brand]).
- **Testing mode:** the 100-user list, the warning and the 7-day expiry do not apply to basic sign-in ([audience][g-audience]).
- **What players see:** until verified, Google reportedly shows the callback's domain. For Convex Auth that is `<deployment>.convex.site`, which one developer got verified ([#984][ca-984]). A custom Convex domain needs [the Pro plan][cvx-domain]. Better Auth's proxy route uses our own domain.

## Not verified

- A real Google sign-in or Convex deployment.
- Return from Google inside an installed PWA.
- Better Auth's proxy route at runtime; I only built it.
- Better Auth when a token refresh fails on reconnect.
- The service worker caching; I read the code but did not run it.
- Whether Google accepts a `vercel.app` home page, or one rendered only in the browser.

[cas-npm]: https://registry.npmjs.org/@mmailaender/convex-auth-svelte
[cas-svelte]: https://unpkg.com/@mmailaender/convex-auth-svelte@1.0.0-alpha.0/src/lib/svelte/index.svelte.ts
[cas-server]: https://unpkg.com/@mmailaender/convex-auth-svelte@1.0.0-alpha.0/dist/sveltekit/server/index.js
[cas-readme]: https://unpkg.com/@mmailaender/convex-auth-svelte@1.0.0-alpha.0/src/lib/svelte/README.md
[cas-gh]: https://github.com/mmailaender/convex-auth-svelte
[cbas-npm]: https://registry.npmjs.org/@mmailaender/convex-better-auth-svelte
[cbas-pkg]: https://unpkg.com/@mmailaender/convex-better-auth-svelte@0.10.0/package.json
[cbas-src]: https://unpkg.com/@mmailaender/convex-better-auth-svelte@0.10.0/dist/svelte/client.svelte.js
[cbas-token]: https://unpkg.com/@mmailaender/convex-better-auth-svelte@0.10.0/dist/svelte/fetch-token.js
[cbas-gh]: https://github.com/mmailaender/convex-better-auth-svelte
[cba-npm]: https://registry.npmjs.org/@convex-dev/better-auth
[cba-gh]: https://github.com/convex/better-auth
[csv-gh]: https://github.com/convex/convex-svelte
[ca-gh]: https://github.com/convex/convex-auth
[ca-faq]: https://docs.convex.dev/auth/convex-auth
[ca-oauth]: https://docs.convex.dev/auth/convex-auth/methods/oauth
[ca-ttl]: https://unpkg.com/@convex-dev/auth@2.1.0/src/lib/ttl.ts
[ca-363]: https://github.com/convex/convex-auth/issues/363
[ca-937]: https://github.com/convex/convex-auth/issues/937
[ca-983]: https://github.com/convex/convex-auth/pull/983
[ca-984]: https://github.com/convex/convex-auth/issues/984
[ca-988]: https://github.com/convex/convex-auth/issues/988
[cvx-svelte]: https://docs.convex.dev/client/svelte/authentication
[cvx-oidc]: https://docs.convex.dev/auth/advanced/custom-auth
[cvx-be]: https://github.com/convex/convex-backend/blob/main/crates/authentication/src/lib.rs
[cvx-am]: https://unpkg.com/convex@1.52.0/src/browser/sync/authentication_manager.ts
[cvx-domain]: https://docs.convex.dev/production/custom-domains
[ba-sk]: https://labs.convex.dev/better-auth/framework-guides/sveltekit
[ba-react]: https://labs.convex.dev/better-auth/framework-guides/react
[ba-session]: https://better-auth.com/docs/concepts/session-management
[sk-mig]: https://svelte.dev/docs/kit/migrating-to-sveltekit-3
[gsi-setup]: https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid
[gsi-auto]: https://developers.google.com/identity/gsi/web/guides/automatic-sign-in-sign-out
[g-tokens]: https://docs.cloud.google.com/docs/authentication/token-types
[g-policy]: https://developers.google.com/identity/protocols/oauth2/policies
[g-brand]: https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification
[g-verify]: https://support.google.com/cloud/answer/13463073
[g-audience]: https://support.google.com/cloud/answer/15549945
