/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as blockedWords from "../blockedWords.js";
import type * as crons from "../crons.js";
import type * as daily from "../daily.js";
import type * as devices from "../devices.js";
import type * as finishedMatches from "../finishedMatches.js";
import type * as headToHead from "../headToHead.js";
import type * as leaderboards from "../leaderboards.js";
import type * as limits from "../limits.js";
import type * as matchShapes from "../matchShapes.js";
import type * as matchSwitch from "../matchSwitch.js";
import type * as matches from "../matches.js";
import type * as monthlyRanking from "../monthlyRanking.js";
import type * as notifications from "../notifications.js";
import type * as owner from "../owner.js";
import type * as players from "../players.js";
import type * as quests from "../quests.js";
import type * as signedIn from "../signedIn.js";
import type * as sync from "../sync.js";
import type * as testPlayers from "../testPlayers.js";
import type * as turns from "../turns.js";
import type * as webPush from "../webPush.js";
import type * as xp from "../xp.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  blockedWords: typeof blockedWords;
  crons: typeof crons;
  daily: typeof daily;
  devices: typeof devices;
  finishedMatches: typeof finishedMatches;
  headToHead: typeof headToHead;
  leaderboards: typeof leaderboards;
  limits: typeof limits;
  matchShapes: typeof matchShapes;
  matchSwitch: typeof matchSwitch;
  matches: typeof matches;
  monthlyRanking: typeof monthlyRanking;
  notifications: typeof notifications;
  owner: typeof owner;
  players: typeof players;
  quests: typeof quests;
  signedIn: typeof signedIn;
  sync: typeof sync;
  testPlayers: typeof testPlayers;
  turns: typeof turns;
  webPush: typeof webPush;
  xp: typeof xp;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
  aggregate: import("@convex-dev/aggregate/_generated/component.js").ComponentApi<"aggregate">;
  authGoogle: import("@convex-dev/auth/components/google/_generated/component.js").ComponentApi<"authGoogle">;
};
