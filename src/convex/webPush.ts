// Sends a message to a browser, through the company that made it. The companies cannot read it. This is
// "web push" (RFC 8291 for the encryption, and RFC 8292 for who we are), without a package, because the
// usual one needs Node.
import { env } from './_generated/server';

/** Where a browser gets its messages, and the keys that only it can open them with */
export interface Address {
	endpoint: string;
	/** Two keys, as the browser gives them away */
	p256dh: string;
	auth: string;
}

/** What a browser shows by itself. Those that cannot have our service worker for it. */
export interface Message {
	/** Marks the format, and is always the same */
	web_push: 8030;
	/** The number on the icon of the game */
	app_badge?: string;
	notification: { title: string; body: string; navigate: string; tag: string };
}

/** Google, Mozilla, Apple and Microsoft. A made-up address could make us call something else. */
const COMPANIES =
	/^(fcm\.googleapis\.com|[\w.-]+\.(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com))$/;

export function isAddress({ endpoint, p256dh, auth }: Address): boolean {
	if (!URL.canParse(endpoint) || endpoint.length > 1000) return false;
	const { protocol, hostname, port, username } = new URL(endpoint);
	// Tests have a server of their own
	const isTest = env.TEST_PLAYERS === 'yes' && hostname === 'localhost';
	const isCompany = protocol === 'https:' && !port && !username && COMPANIES.test(hostname);
	return (isTest || isCompany) && lengthOf(p256dh) === 65 && lengthOf(auth) === 16;
}

/** The longest that all of them keep a message, in seconds */
const LONGEST = 28 * 24 * 60 * 60;

/** `gone` means that the browser does not want any more messages. */
export async function push(
	address: Address,
	message: Message,
	{ seconds, topic }: { /** For how long it is still true */ seconds: number; topic: string }
): Promise<'sent' | 'gone' | 'failed'> {
	try {
		const { status } = await fetch(address.endpoint, {
			method: 'POST',
			headers: {
				Authorization: await signature(new URL(address.endpoint).origin),
				'Content-Encoding': 'aes128gcm',
				'Content-Type': 'application/octet-stream',
				TTL: `${Math.min(Math.floor(seconds), LONGEST)}`,
				// A phone that sleeps wakes up for it
				Urgency: 'high',
				// Only the newest one with the same topic waits for a device that is off
				Topic: topic
			},
			body: await encrypt(new TextEncoder().encode(JSON.stringify(message)), address),
			redirect: 'manual'
		});
		if (status === 404 || status === 410) return 'gone';
		if (status >= 200 && status < 300) return 'sent';
		// Never the address itself, because it belongs to a player
		console.error(`${new URL(address.endpoint).hostname} answered ${status}`);
	} catch {
		// Convex would write the whole address into the error
		console.error(`${new URL(address.endpoint).hostname} is out of reach`);
	}
	return 'failed';
}

const CURVE = { name: 'ECDH', namedCurve: 'P-256' };

/** `sender` and `salt` are new for every message, except in the test. */
export async function encrypt(
	message: Uint8Array<ArrayBuffer>,
	{ p256dh, auth }: Pick<Address, 'p256dh' | 'auth'>,
	sender?: CryptoKeyPair,
	salt = crypto.getRandomValues(new Uint8Array(16))
): Promise<Uint8Array<ArrayBuffer>> {
	sender ??= (await crypto.subtle.generateKey(CURVE, true, ['deriveBits'])) as CryptoKeyPair;
	const theirs = bytesOf(p256dh);
	const ours = new Uint8Array(await crypto.subtle.exportKey('raw', sender.publicKey));
	const receiver = await crypto.subtle.importKey('raw', theirs, CURVE, false, []);
	const shared = await crypto.subtle.deriveBits(
		{ name: 'ECDH', public: receiver },
		sender.privateKey,
		256
	);
	const secret = await derive(
		new Uint8Array(shared),
		bytesOf(auth),
		join(text('WebPush: info\0'), theirs, ours),
		32
	);
	const key = await derive(secret, salt, text('Content-Encoding: aes128gcm\0'), 16);
	const iv = await derive(secret, salt, text('Content-Encoding: nonce\0'), 12);
	const sealed = await crypto.subtle.encrypt(
		{ name: 'AES-GCM', iv },
		await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']),
		// 2 marks the end of the only record
		join(message, new Uint8Array([2]))
	);
	const recordSize = new Uint8Array([0, 0, 16, 0]);
	return join(salt, recordSize, new Uint8Array([ours.length]), ours, new Uint8Array(sealed));
}

async function derive(
	secret: Uint8Array<ArrayBuffer>,
	salt: Uint8Array<ArrayBuffer>,
	info: Uint8Array<ArrayBuffer>,
	length: number
): Promise<Uint8Array<ArrayBuffer>> {
	const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
	const how = { name: 'HKDF', hash: 'SHA-256', salt, info };
	return new Uint8Array(await crypto.subtle.deriveBits(how, key, 8 * length));
}

/** Says that the message comes from the game. Only this company can use it, for 12 hours. */
async function signature(company: string): Promise<string> {
	const { PUSH_PUBLIC_KEY, PUSH_PRIVATE_KEY } = env;
	if (!PUSH_PUBLIC_KEY || !PUSH_PRIVATE_KEY) throw new Error('There is no key for notifications.');
	const ours = bytesOf(PUSH_PUBLIC_KEY);
	const key = await crypto.subtle.importKey(
		'jwk',
		{
			kty: 'EC',
			crv: 'P-256',
			x: base64Of(ours.slice(1, 33)),
			y: base64Of(ours.slice(33)),
			d: PUSH_PRIVATE_KEY
		},
		{ name: 'ECDSA', namedCurve: 'P-256' },
		false,
		['sign']
	);
	const [site] = env.SITES.split(',');
	const claims = { aud: company, exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60, sub: site };
	const encode = (part: object) => base64Of(text(JSON.stringify(part)));
	const token = `${encode({ typ: 'JWT', alg: 'ES256' })}.${encode(claims)}`;
	const signed = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text(token));
	return `vapid t=${token}.${base64Of(new Uint8Array(signed))}, k=${PUSH_PUBLIC_KEY}`;
}

const text = (value: string) => new TextEncoder().encode(value);

function join(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
	const all = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
	let at = 0;
	for (const part of parts) {
		all.set(part, at);
		at += part.length;
	}
	return all;
}

// The kind of base64 that also fits into an address

export const base64Of = (bytes: Uint8Array) =>
	btoa(String.fromCharCode(...bytes))
		.replaceAll('+', '-')
		.replaceAll('/', '_')
		.replaceAll('=', '');

export const bytesOf = (value: string) =>
	Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (character) =>
		character.charCodeAt(0)
	);

function lengthOf(value: string): number {
	try {
		return bytesOf(value).length;
	} catch {
		return 0;
	}
}
