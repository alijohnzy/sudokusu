import type { ConnectionState } from 'convex/browser';

/** False once connecting has failed. Not from navigator.onLine, which is sometimes wrong. */
export const isUp = ({ isWebSocketConnected, connectionRetries }: ConnectionState) =>
	isWebSocketConnected || !connectionRetries;
