import type { FunctionReturnType } from 'convex/server';
import type { Account, Connection } from '#lib/account.svelte.ts';

type Answer = FunctionReturnType<Connection['api']['quests']['mine']>;
export type ShownQuest = NonNullable<Answer>['main'][number];

/** The quests of this week, and how far the player is with them. Only the account knows. */
export class Quests {
	/** Undefined until it is known, and while signed out */
	now: Answer | undefined = $state.raw();
	/** What the player has finished without having been told yet */
	news: { text: string; xp: number }[] = $state.raw([]);

	/** For an effect, which calls it again when the sign-in changes */
	follow({ connection }: Account): (() => void) | void {
		this.now = undefined;
		this.news = [];
		if (!connection) return;
		const { client, api } = connection;
		return client.onUpdate(api.quests.mine, {}, (now) => {
			this.news = [...this.news, ...whatIsNew(this.now, now)];
			this.now = now;
		});
	}

	forgetNews = () => (this.news = []);
}

function whatIsNew(before: Answer | undefined, now: Answer): Quests['news'] {
	if (!before || !now || before.week !== now.week) return [];
	const known = new Set(finishedIn(before).map(({ id }) => id));
	const hasAll = ({ main }: NonNullable<Answer>) => main.every(({ isDone }) => isDone);
	return [
		...finishedIn(now).filter(({ id }) => !known.has(id)),
		...(hasAll(now) && !hasAll(before) ? [{ text: 'All three quests', xp: now.bonus }] : [])
	].map(({ text, xp }) => ({ text, xp }));
}

const finishedIn = ({ main, extra }: NonNullable<Answer>) =>
	[...main, ...(extra ? [extra] : [])].filter(({ isDone }) => isDone);
