import { self as sw } from '$app/service-worker';
import { version } from '$app/env';
import { immutable } from '$app/manifest';
import { asset } from '$app/paths';
import type { AssetPath } from '$app/types';

const CACHE = `game-sudokusu-${version}`;

/** Every address opens with this page, and the game then reads the address itself. */
const START_PAGE = '/';

// All that the game needs without a connection. It is saved once per version and nothing is added
// later, so the page always fits its files, and answers about players can never end up here.
const FILES = [
	...immutable.map(({ path }) => asset(path as AssetPath)),
	asset('manifest.json'),
	asset('ios/64.png')
];

/** How long the server may take before the saved game opens, in milliseconds */
const PATIENCE = 4000;

sw.addEventListener('install', (event: ExtendableEvent) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then((cache) => cache.addAll([new Request(START_PAGE, { cache: 'reload' }), ...FILES]))
	);
});

sw.addEventListener('activate', (event: ExtendableEvent) => {
	async function deleteOldCaches() {
		for (const key of await caches.keys()) {
			if (key !== CACHE) await caches.delete(key);
		}
	}

	event.waitUntil(deleteOldCaches());
});

sw.addEventListener('fetch', (event: FetchEvent) => {
	const { request } = event;
	const { origin, pathname } = new URL(request.url);
	if (request.method !== 'GET' || origin !== sw.location.origin) return;

	if (request.mode === 'navigate') event.respondWith(openPage(request));
	else if (FILES.includes(pathname)) event.respondWith(openFile(request, pathname));
	// Everything else goes straight to the server
});

const saved = (path: string) => caches.match(path, { cacheName: CACHE });

async function openFile(request: Request, path: string): Promise<Response> {
	return (await saved(path)) ?? fetch(request);
}

/** The newest page from the server, or the saved one when the server fails or takes too long. */
async function openPage(request: Request): Promise<Response> {
	const startPage = await saved(START_PAGE);
	if (!startPage) return fetch(request);

	const answer = fetch(request).then(
		(response) => (response.status < 500 ? response : startPage),
		() => startPage
	);
	const outOfPatience = new Promise<Response>((resolve) =>
		setTimeout(() => resolve(startPage), PATIENCE)
	);
	return Promise.race([answer, outOfPatience]);
}
