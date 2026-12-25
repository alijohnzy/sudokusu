// The devices on which a player gets notifications. See notifications.ts for what they get.
import { ConvexError, v } from 'convex/values';
import { internal } from './_generated/api';
import type { Doc, Id } from './_generated/dataModel';
import {
	env,
	internalMutation,
	internalQuery,
	mutation,
	query,
	type MutationCtx,
	type QueryCtx
} from './_generated/server';
import { limits } from './limits';
import { readSwitch } from './matchSwitch';
import { vAddress } from './schema';
import { signedInPlayer } from './signedIn';
import { isAddress } from './webPush';

/** For one player. The oldest makes room for a new one. */
const MOST_DEVICES = 10;

/** What a page needs before it can offer notifications. `endpoint` is the address of this device. */
export const look = query({
	args: { endpoint: v.optional(v.string()) },
	returns: v.object({
		/** The browser asks for it. Null while nobody can turn notifications on. */
		key: v.union(v.string(), v.null()),
		/** Whether the player gets them on this device */
		isOn: v.boolean()
	}),
	handler: async (ctx, { endpoint }) => {
		const player = await signedInPlayer(ctx);
		const key = await findKey(ctx);
		const known = endpoint === undefined ? null : await findDevice(ctx, endpoint);
		return { key, isOn: !!key && known?.player === player };
	}
});

/** Returns why it is not possible, or null once the device gets them. */
export const turnOn = mutation({
	args: {
		address: vAddress,
		/** With which the browser made the address */
		key: v.string(),
		site: v.string(),
		/** The old address of this device, when the browser has given it a new one */
		instead: v.optional(v.string())
	},
	returns: v.union(
		/** We do not know the company behind this browser. */
		v.literal('UNKNOWN_BROWSER'),
		v.literal('TOO_OFTEN'),
		v.null()
	),
	handler: async (ctx, { address, key, site, instead }) => {
		const player = await signedInPlayer(ctx);
		// Its company would take messages with this key only
		if (key !== (await findKey(ctx))) throw new ConvexError('OTHER_KEY');
		if (!env.SITES.split(',').includes(site)) throw new ConvexError('BROKEN');
		if (!isAddress(address)) {
			console.error('No notifications for', URL.parse(address.endpoint)?.hostname);
			return 'UNKNOWN_BROWSER';
		}
		const { ok } = await limits.limit(ctx, 'addDevice', { key: player });
		if (!ok) return 'TOO_OFTEN';

		// Somebody else can have used this browser before
		for (const endpoint of [address.endpoint, instead]) {
			const known = endpoint === undefined ? null : await findDevice(ctx, endpoint);
			if (known) await ctx.db.delete('devices', known._id);
		}
		const others = await devicesOf(ctx, player);
		if (others.length >= MOST_DEVICES) await ctx.db.delete('devices', others[0]._id);
		const device = await ctx.db.insert('devices', { player, site, ...address, unanswered: 0 });
		// The only message without something to do, so that the player sees whether they arrive
		if (instead === undefined)
			await ctx.scheduler.runAfter(0, internal.notifications.welcome, { device });
		return null;
	}
});

export const turnOff = mutation({
	args: { endpoint: v.string() },
	returns: v.null(),
	handler: async (ctx, { endpoint }) => {
		const player = await signedInPlayer(ctx);
		const known = await findDevice(ctx, endpoint);
		if (known?.player === player) await ctx.db.delete('devices', known._id);
		return null;
	}
});

/** Not in what a timer remembers, because that stays for days after somebody has turned them off */
export const addresses = internalQuery({
	args: { devices: v.array(v.id('devices')) },
	returns: v.array(vAddress.extend({ device: v.id('devices') })),
	handler: async (ctx, { devices }) => {
		const known = await Promise.all(devices.map((device) => ctx.db.get('devices', device)));
		return known.flatMap((row) => {
			if (!row) return [];
			const { _id: device, endpoint, p256dh, auth } = row;
			return { device, endpoint, p256dh, auth };
		});
	}
});

/** Their browsers do not want any more messages. */
export const forget = internalMutation({
	args: { devices: v.array(v.id('devices')) },
	returns: v.null(),
	handler: async (ctx, { devices }) => {
		for (const device of devices)
			if (await ctx.db.get('devices', device)) await ctx.db.delete('devices', device);
		return null;
	}
});

/** Null while nobody can turn notifications on */
async function findKey(ctx: QueryCtx): Promise<string | null> {
	const isOpen = (await readSwitch(ctx)).state !== 'closed';
	return (isOpen && env.PUSH_PUBLIC_KEY) || null;
}

/** Whether the player gets notifications on any device */
export async function isNotified(ctx: QueryCtx, player: Id<'players'>): Promise<boolean> {
	const device = await ctx.db
		.query('devices')
		.withIndex('by_player', (q) => q.eq('player', player))
		.first();
	return device !== null;
}

export const devicesOf = (ctx: QueryCtx, player: Id<'players'>): Promise<Doc<'devices'>[]> =>
	ctx.db
		.query('devices')
		.withIndex('by_player', (q) => q.eq('player', player))
		.take(MOST_DEVICES);

/** The player has opened the game on any device, so they read their messages. */
export async function countAnswer(ctx: MutationCtx, player: Id<'players'>): Promise<boolean> {
	const devices = await devicesOf(ctx, player);
	for (const { _id, unanswered } of devices)
		if (unanswered) await ctx.db.patch('devices', _id, { unanswered: 0 });
	return devices.length > 0;
}

export async function forgetDevices(ctx: MutationCtx, player: Id<'players'>): Promise<void> {
	for (const { _id } of await devicesOf(ctx, player)) await ctx.db.delete('devices', _id);
}

const findDevice = (ctx: QueryCtx, endpoint: string) =>
	ctx.db
		.query('devices')
		.withIndex('by_endpoint', (q) => q.eq('endpoint', endpoint))
		.unique();
