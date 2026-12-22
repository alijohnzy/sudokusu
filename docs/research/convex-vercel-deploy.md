# Deploying Convex with Vercel, without the Marketplace

Checked 2026-12-21 against official docs and package source (`convex` 1.52.0, `@convex-dev/auth` 2.1.0, `@convex-dev/better-auth` 0.13.1). Nothing was deployed.

## Short answer

- One Vercel variable, `CONVEX_DEPLOY_KEY`, holds a production key for Production and a preview key for Preview. The build command is `bunx convex deploy --cmd 'bun run build'`.
- Preview backends **are** on the free plan. They are a beta feature, start empty, and are deleted 5 days after creation.
- Google needs exact redirect addresses and refuses wildcards. With Convex-hosted sign-in the registered address is on `*.convex.site`, so it changes with each preview *backend*, not each Vercel URL.
- Free limits are hard caps shared by the whole team. Going over for long can make the backend return errors.

## Keys, variables and build command

| Where | What to set |
| --- | --- |
| Vercel, Production only | `CONVEX_DEPLOY_KEY` = production key with the `deployment:deploy` permission ([docs](https://docs.convex.dev/production/hosting/vercel.md)) |
| Vercel, Preview only | `CONVEX_DEPLOY_KEY` = preview key from project settings ([docs](https://docs.convex.dev/production/hosting/vercel.md)) |
| Local | No key ([docs](https://docs.convex.dev/cli/deploy-key-types.md)). `convex dev` writes `PUBLIC_CONVEX_URL` to `.env.local` ([docs](https://docs.convex.dev/quickstart/svelte.md)) |
| Convex, per deployment | Google client ID, secret and `SITE_URL` ([docs](https://docs.convex.dev/auth/convex-auth/methods/oauth.md)). Previews can get them from project defaults ([docs](https://docs.convex.dev/production/environment-variables.md)) |

- **Build command.** Convex documents `npx convex deploy --cmd 'npm run build'` ([docs](https://docs.convex.dev/production/hosting/vercel.md)). The Bun form is my translation; Convex's Bun guide uses `bunx convex` ([docs](https://docs.convex.dev/quickstart/bun.md)). Set it in Vercel's settings or `buildCommand` in `vercel.json` ([docs](https://vercel.com/docs/project-configuration/vercel-json.md)).
- **Runtime.** The CLI needs Node 22 or later ([package](https://registry.npmjs.org/convex/latest)), and `bunx` runs Node-marked tools with Node ([docs](https://bun.com/docs/pm/bunx.md)). Node 24 fits.
- **Frontend address.** For SvelteKit, the CLI sets `PUBLIC_CONVEX_URL` and `PUBLIC_CONVEX_SITE_URL` during the build ([names](https://github.com/get-convex/convex-backend/blob/main/npm-packages/convex/src/cli/lib/envvars.ts), [build step](https://github.com/get-convex/convex-backend/blob/main/npm-packages/convex/src/cli/lib/deploy2.ts)). SvelteKit 3 must declare them in `src/env.ts` ([docs](https://docs.convex.dev/client/svelte/overview.md)).
- **Generated code.** The frontend builds before Convex regenerates its code ([docs](https://docs.convex.dev/cli/reference/deploy.md)), so `_generated` must be committed ([docs](https://docs.convex.dev/cli/reference/codegen.md)).
- **Guard.** The CLI refuses a production key in a non-production Vercel build ([source](https://github.com/get-convex/convex-backend/blob/main/npm-packages/convex/src/cli/deploy.ts)).
- **Release age.** The repo's 7-day rule holds back `convex` 1.52.0 until 2026-12-24; 1.51.2 is old enough ([registry](https://registry.npmjs.org/convex)).

## Preview backends on the free plan

Yes. The pricing table marks them "Yes" for Free & Starter ([pricing](https://www.convex.dev/pricing)), and Convex announced the change in December 2025 ([news](https://news.convex.dev/product-updates-volume-25/)). One [docs page](https://docs.convex.dev/production/overview.md) still says they need Pro; it looks out of date.

- They are in beta, are deleted 5 days after creation, and count toward the team's deployment limit ([docs](https://docs.convex.dev/production/multiple-deployments.md)).
- Each branch gets one. Since `convex` 1.36.0, later pushes reuse it and its data ([changelog](https://github.com/get-convex/convex-backend/blob/main/npm-packages/convex/CHANGELOG.md)).
- `--preview-run` can fill a new one with sample data ([docs](https://docs.convex.dev/production/hosting/vercel.md)).

Alternatives:

- **One shared staging backend.** Convex suggests a separate project with its own deploy key ([docs](https://docs.convex.dev/production/overview.md)). Trade-off (my reasoning): branches overwrite each other's functions and share data.
- **Local only.** Uses no quota, but has no public URL ([docs](https://docs.convex.dev/cli/local-deployments.md)).

## Google sign-in on preview URLs

**Google's rules**

- The redirect address must match exactly, and wildcards are not allowed ([docs](https://developers.google.com/identity/protocols/oauth2/web-server)).
- Changes take 5 minutes to a few hours ([help](https://support.google.com/cloud/answer/15549257)).
- A Google project should use at most 10 unique domains, and `myapp.appspot.com` counts as its own domain ([help](https://support.google.com/cloud/answer/7650096)). `convex.site` is on the same kind of shared-suffix list ([list](https://publicsuffix.org/list/public_suffix_list.dat)), so each Convex address probably counts separately.
- Production clients must not contain test addresses; testing needs a separate Google project ([policy](https://developers.google.com/identity/protocols/oauth2/production-readiness/policy-compliance)).

**Where the registered address lives**

| Setup | Address |
| --- | --- |
| Convex Auth v2 | `<deployment>.convex.site/oauth/google/callback` ([docs](https://docs.convex.dev/auth/convex-auth/methods/oauth.md)). It officially supports only React and Next.js ([docs](https://docs.convex.dev/auth/convex-auth.md)) |
| Better Auth, browser-only setup | `<deployment>.convex.site/api/auth/callback/google` ([docs](https://labs.convex.dev/better-auth/framework-guides/react)) |
| Better Auth, SvelteKit guide | On the app's own domain, because it proxies through a server route with `baseURL` set to `SITE_URL` ([docs](https://labs.convex.dev/better-auth/framework-guides/sveltekit)) |

With the first two, the Vercel URL still matters as the place users return to. Both need exact origins there, not `*.vercel.app` ([Convex Auth source](https://unpkg.com/@convex-dev/auth@2.1.0/src/lib/oauth/redemption.ts), [Better Auth guide](https://labs.convex.dev/better-auth/framework-guides/react)).

**Options for previews**

| Option | Trade-off |
| --- | --- |
| Shared staging backend | One Google address, but each preview origin must still be allowed |
| Register each preview backend | Manual, slow to take effect, 10-domain limit, repeated after the 5-day deletion |
| Better Auth OAuth Proxy | Only the production address is registered. Needs a shared secret that can assert any identity, and matching versions everywhere ([docs](https://www.better-auth.com/docs/plugins/oauth-proxy)). Not on Convex's supported plugin list ([docs](https://labs.convex.dev/better-auth/supported-plugins)) |
| No Google on previews | Simplest. Use a test sign-in, or test Google locally and on staging |

**Setting `SITE_URL` per preview.** The Better Auth guide runs `convex env set --preview-name … SITE_URL "https://$VERCEL_URL"` inside `--cmd` ([docs](https://labs.convex.dev/better-auth/framework-guides/react)). Two cautions:

- With a production key the CLI ignores `--preview-name` ([source](https://github.com/get-convex/convex-backend/blob/main/npm-packages/convex/src/cli/lib/api.ts)). In production the same command would target production's `SITE_URL`, so it should run only for previews.
- `VERCEL_URL` changes per deployment, while `VERCEL_BRANCH_URL` stays the same per branch ([docs](https://vercel.com/docs/environment-variables/system-environment-variables.md), [URLs](https://vercel.com/docs/deployments/generated-urls.md)).

New Vercel projects also put previews behind a Vercel login, and Hobby allows one external user ([docs](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication.md)).

## Free plan limits

Convex figures are from [Limits](https://docs.convex.dev/production/state/limits.md); Vercel figures are from [Hobby](https://vercel.com/docs/plans/hobby.md).

| Limit | Free amount |
| --- | --- |
| Convex function calls | 1,000,000 a month |
| Convex database storage | 0.5 GB, indexes included |
| Convex database reads and writes | 1 GB a month |
| Convex file storage | 1 GB |
| Convex data egress | 1 GB a month |
| Convex action compute | 20 GB-hours a month |
| Convex deployments | 40 per team, all types |
| Convex connected sessions | 1,000 at once |
| Convex queries / mutations | 16 / 16 running at once |
| Vercel data transfer | 100 GB a month |
| Vercel deployments | 100 a day |

- **Projects.** I found no Convex project limit. Each project has a production deployment and one per developer ([docs](https://docs.convex.dev/production/overview.md)), so the 40 deployments are the practical cap.
- **Live updates count as calls** ([limits](https://docs.convex.dev/production/state/limits.md)). So 50 people watching a Leaderboard that changes 100 times is about 5,000 calls.
- **Shared allowance.** Usage is summed across all the team's projects ([FAQ](https://www.convex.dev/pricing/faq)).

**When a limit is exceeded**

- Convex Free: warning emails first. After "an extended period", function calls may return HTTP errors ([FAQ](https://www.convex.dev/pricing/faq)), and new writes may fail ([limits](https://docs.convex.dev/production/state/limits.md)). The dashboard has a state where all the team's projects are disabled ([source](https://github.com/get-convex/convex-backend/blob/main/npm-packages/dashboard/src/components/header/UsageBanner.tsx)).
- Convex Starter: $0 a month plus usage, for example $2.20 per extra million calls ([pricing](https://www.convex.dev/pricing)). A spending limit can cap it, but reaching the cap disables all projects ([docs](https://docs.convex.dev/dashboard/teams/teams.md)).
- Daily or monthly limits can also be set per deployment ([docs](https://docs.convex.dev/production/usage-limits.md)).
- Vercel Hobby: usually a 30-day wait before the feature works again ([docs](https://vercel.com/docs/plans/hobby.md)). Personal or non-commercial use only ([terms](https://vercel.com/legal/terms)).

## Could not verify

- The Bun build command, and any preview sign-in, in a real deployment.
- How long "an extended period" is, or whether a disabled team recovers by itself.
- Whether Google really counts each `*.convex.site` address as a separate domain.
- Whether Better Auth's OAuth Proxy works inside the Convex component.
- Whether per-deployment usage limits are available on Free; the docs name no plan.
- This project's current Vercel plan and settings.
