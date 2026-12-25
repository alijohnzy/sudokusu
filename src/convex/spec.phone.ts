import { createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto';
import type { Message } from './webPush';

/** What a browser keeps to itself, and how it opens a message. In other code than ours, for the tests. */
export class PhoneKeys {
	#keys = createECDH('prime256v1');
	#auth = randomBytes(16);
	readonly p256dh = this.#keys.generateKeys('base64url');
	readonly auth = this.#auth.toString('base64url');

	open(message: Buffer): Message {
		const [salt, theirs] = [message.subarray(0, 16), message.subarray(21, 86)];
		const derive = (secret: Buffer, salt: Buffer, info: Buffer, length: number) =>
			Buffer.from(hkdfSync('sha256', secret, salt, info, length));
		const info = Buffer.concat([Buffer.from('WebPush: info\0'), this.#keys.getPublicKey(), theirs]);
		const secret = derive(this.#keys.computeSecret(theirs), this.#auth, info, 32);
		const key = derive(secret, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
		const nonce = derive(secret, salt, Buffer.from('Content-Encoding: nonce\0'), 12);
		const opener = createDecipheriv('aes-128-gcm', key, nonce);
		opener.setAuthTag(message.subarray(-16));
		const opened = Buffer.concat([opener.update(message.subarray(86, -16)), opener.final()]);
		return JSON.parse(opened.subarray(0, -1).toString());
	}
}
