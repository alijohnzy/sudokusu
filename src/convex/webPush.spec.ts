import { describe, expect, test, vi } from 'vitest';
import './spec.setup';
import { base64Of, bytesOf, encrypt, isAddress } from './webPush';

const P256DH =
	'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';
const AUTH = 'BTBZMqHH6r4Tts7J_aSIgg';

test('a message is encrypted like the example of the standard', async () => {
	const ours =
		'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
	const [x, y] = [bytesOf(ours).slice(1, 33), bytesOf(ours).slice(33)].map(base64Of);
	const jwk = { kty: 'EC', crv: 'P-256', x, y };
	const read = (key: object, uses: KeyUsage[]) =>
		crypto.subtle.importKey('jwk', key, { name: 'ECDH', namedCurve: 'P-256' }, true, uses);
	const sender = {
		publicKey: await read(jwk, []),
		privateKey: await read({ ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, [
			'deriveBits'
		])
	};
	const message = new TextEncoder().encode('When I grow up, I want to be a watermelon');
	const salt = bytesOf('DGv6ra1nlYgDCS1FRnbzlw');
	// From section 5 of RFC 8291
	expect(base64Of(await encrypt(message, { p256dh: P256DH, auth: AUTH }, sender, salt))).toBe(
		'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN'
	);
});

describe('an address', () => {
	const at = (endpoint: string, keys = { p256dh: P256DH, auth: AUTH }) =>
		isAddress({ endpoint, ...keys });

	test('belongs to one of the companies that make browsers', () => {
		vi.stubEnv('TEST_PLAYERS', '');
		expect(at('https://fcm.googleapis.com/fcm/send/abc:123')).toBe(true);
		expect(at('https://updates.push.services.mozilla.com/wpush/v2/abc')).toBe(true);
		expect(at('https://web.push.apple.com/abc')).toBe(true);
		expect(at('https://wns2-db5p.notify.windows.com/w/?token=abc')).toBe(true);
	});

	test('never leads anywhere else', () => {
		vi.stubEnv('TEST_PLAYERS', '');
		for (const endpoint of [
			'http://fcm.googleapis.com/fcm/send/abc',
			'https://fcm.googleapis.com:8080/fcm/send/abc',
			'https://fcm.googleapis.com.example.com/abc',
			'https://example.com/fcm.googleapis.com',
			'https://example.com#.push.apple.com',
			'https://me@web.push.apple.com/abc',
			'https://push.apple.com.localhost/abc',
			'http://localhost:3210/abc',
			'http://127.0.0.1/abc',
			'not an address'
		])
			expect(at(endpoint), endpoint).toBe(false);
	});

	test('needs the keys of a browser', () => {
		const endpoint = 'https://web.push.apple.com/abc';
		expect(at(endpoint, { p256dh: AUTH, auth: AUTH })).toBe(false);
		expect(at(endpoint, { p256dh: P256DH, auth: '!' })).toBe(false);
	});
});
