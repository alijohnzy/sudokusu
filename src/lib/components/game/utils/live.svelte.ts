import type { ConnectionState } from 'convex/browser';
import type { FunctionArgs, FunctionReference, FunctionReturnType } from 'convex/server';
import type { Account, Connection } from '#lib/account.svelte.ts';
import { isUp } from '#lib/isUp.ts';

/** An answer of the backend that stays up to date */
export class Live<Question extends FunctionReference<'query'>> {
	/** Undefined until there is one */
	answer: FunctionReturnType<Question> | undefined = $state.raw();
	/** Without a connection, the answer may be out of date */
	isReachable = $state(true);

	/**
	 * For an effect, which asks again when the sign-in or the arguments change. The last answer stays
	 * until the next one is here.
	 */
	follow(
		account: Account,
		find: (api: Connection['api']) => Question,
		args: FunctionArgs<Question>
	): (() => void) | void {
		const fail = () => (this.isReachable = false);
		return account.follow(({ client, api }) => {
			const look = (state: ConnectionState) => (this.isReachable = isUp(state));
			look(client.connectionState());
			const stops = [
				client.onUpdate(
					find(api),
					args,
					(answer) => {
						this.answer = answer;
						this.isReachable = true;
					},
					fail
				),
				client.subscribeToConnectionState(look)
			];
			return () => stops.forEach((stop) => stop());
		}, fail);
	}
}
