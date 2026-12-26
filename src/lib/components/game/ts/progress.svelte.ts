import type { FunctionReturnType } from 'convex/server';
import type { Account, Connection } from '#lib/account.svelte.ts';
import { SYMBOLS, unlockedBetween } from '#lib/rules/symbols.ts';
import { playerLevel } from '#lib/rules/xp.ts';

type Quests = FunctionReturnType<Connection['api']['quests']['mine']>;
export type ShownQuest = NonNullable<Quests>['main'][number];

interface News {
	text: string;
	/** At the end of the line */
	reward: string;
}

/** What a player reaches over many games. Only the account knows. */
export class Progress {
	/** The ones of this week. Undefined until they are known, and while signed out. */
	quests: Quests | undefined = $state.raw();
	/** What the player has reached without having been told yet */
	news: News[] = $state.raw([]);
	#level: number | null = null;

	/** For an effect, which calls it again when the sign-in changes */
	follow({ connection }: Account): (() => void) | void {
		this.quests = undefined;
		this.news = [];
		this.#level = null;
		if (!connection) return;
		const { client, api } = connection;
		const stops = [
			client.onUpdate(api.quests.mine, {}, (now) => {
				this.news = [...this.news, ...finishedBetween(this.quests, now)];
				this.quests = now;
			}),
			client.onUpdate(api.players.me, {}, (me) => {
				const level = me && playerLevel(me.xp).level;
				if (level && this.#level) this.news = [...this.news, ...picturesFor(this.#level, level)];
				this.#level = level;
			})
		];
		return () => stops.forEach((stop) => stop());
	}

	forgetNews = () => (this.news = []);
}

const picturesFor = (before: number, now: number): News[] =>
	unlockedBetween(before, now).map((set) => ({
		text: `New pictures: ${SYMBOLS[set].name}`,
		reward: `Player Level ${now}`
	}));

function finishedBetween(before: Quests | undefined, now: Quests): News[] {
	if (!before || !now || before.week !== now.week) return [];
	const known = new Set(finishedIn(before).map(({ id }) => id));
	const hasAll = ({ main }: NonNullable<Quests>) => main.every(({ isDone }) => isDone);
	return [
		...finishedIn(now).filter(({ id }) => !known.has(id)),
		...(hasAll(now) && !hasAll(before) ? [{ text: 'All three quests', xp: now.bonus }] : [])
	].map(({ text, xp }) => ({ text, reward: `+${xp} XP` }));
}

const finishedIn = ({ main, extra }: NonNullable<Quests>) =>
	[...main, ...(extra ? [extra] : [])].filter(({ isDone }) => isDone);
