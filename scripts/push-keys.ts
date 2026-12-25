// Makes the two keys for notifications, in the way that "convex env set" reads them:
// bun scripts/push-keys.ts | bun run convex env set
// Keep them somewhere safe. With new ones, every player has to turn notifications on again.
export async function pushKeys(): Promise<Record<'PUSH_PUBLIC_KEY' | 'PUSH_PRIVATE_KEY', string>> {
	const how = { name: 'ECDSA', namedCurve: 'P-256' };
	const { publicKey, privateKey } = await crypto.subtle.generateKey(how, true, ['sign']);
	const { d } = await crypto.subtle.exportKey('jwk', privateKey);
	const bytes = new Uint8Array(await crypto.subtle.exportKey('raw', publicKey));
	return {
		PUSH_PUBLIC_KEY: bytes.toBase64({ alphabet: 'base64url', omitPadding: true }),
		PUSH_PRIVATE_KEY: d!
	};
}

if (import.meta.main)
	for (const [name, key] of Object.entries(await pushKeys())) console.log(`${name}=${key}`);
