// PROTOTYPE, never merge. The situations to look at.
import { DAY, FIRST, HOUR, ME, MINUTE, make, mine, world, type Match } from './world.svelte.ts';

const at = (seconds: number) => Date.now() + seconds * 1000;
const running = (turn: string, seconds: number, others: string[], more: Partial<Match> = {}) =>
	mine({ state: 'running', turn, end: at(seconds), news: others.length, ...more }, others);

/** Somebody else's Match, open at K7RM4P */
const invited = (others: string[], more: Partial<Match> = {}) => {
	world.matches.push(make({ code: 'K7RM4P', ...more }, others));
	world.code = 'K7RM4P';
	world.page = 'invite';
};
const joined = (others: string[], more: Partial<Match> = {}) => {
	world.matches.push(mine({ code: 'K7RM4P', ...more }, others));
	world.code = 'K7RM4P';
	world.page = 'invite';
};

const busy = () => {
	world.matches = [
		running(ME, 5.3 * HOUR, ['Ada', 'Ben'], { news: 2 }),
		running(ME, 0.6 * HOUR, ['Zoe'], { news: 1, hasMissed: true, kind: 'survival', size: 6 }),
		running(ME, 2.4 * DAY, ['Lena', 'Omar', 'Swift Panda 42', 'Ivan the 7th'], {
			news: 4,
			size: 8,
			seconds: 3 * DAY,
			symbols: 'Shapes'
		}),
		running('Omar', 19 * HOUR, ['Omar', 'Lena']),
		running('Ben', 7 * HOUR, ['Ben']),
		running(
			'Ada',
			1.2 * HOUR,
			['Ada', 'Zoe', 'Ben', 'Lena', 'Omar', 'Ivan the 7th', 'Swift Panda 42'],
			{ kind: 'survival', lives: 3 }
		),
		running('Swift Panda 42', 2.8 * DAY, ['Swift Panda 42'], { seconds: 3 * DAY, size: 8 }),
		running('Lena', 22 * HOUR, ['Lena', 'Ada'], { symbols: 'Greek' }),
		mine({ creator: ME, end: at(4 * DAY) }, ['Zoe', 'Omar']),
		mine({ end: at(6 * DAY), size: 6 }, ['Ivan the 7th', 'Ben']),
		mine({ state: 'finished', news: 5 }, ['Ben', 'Omar', 'Lena']),
		make({ askedBy: 'Ada', kind: 'survival', lives: 2 }, ['Ada'])
	];
};

export const SCENES: { group: string; name: string; text: string; run: () => void }[] = [
	{
		group: 'Start page',
		name: 'A busy day',
		text: '10 Matches, a finished one and a question from Ada. After 8 seconds, Ben has played and it is your Turn there too. Also try New Match, because you are at the limit.',
		run: () => {
			busy();
			world.later(8000, () => {
				const match = world.matches[4];
				Object.assign(match, { turn: ME, end: at(DAY), news: match.news + 1 });
			});
		}
	},
	{
		group: 'Start page',
		name: 'One Match, your Turn',
		text: 'The usual day. Open it, take your Turn, and see where the Match goes.',
		run: () => {
			world.matches = [running(ME, 5.3 * HOUR, ['Ada', 'Ben'], { news: 2 })];
		}
	},
	{
		group: 'Start page',
		name: 'One Match, not your Turn',
		text: 'Ben is thinking. After 8 seconds it is your Turn.',
		run: () => {
			world.matches = [running('Ben', 7 * HOUR, ['Ada', 'Ben'], { news: 1 })];
			world.later(8000, () => Object.assign(world.matches[0], { turn: ME, end: at(DAY), news: 2 }));
		}
	},
	{
		group: 'Start page',
		name: 'A quick Match runs',
		text: 'You left the page of a Match with 1 minute per Turn, and it is your Turn.',
		run: () => {
			world.matches = [
				running(ME, 47, ['Ada', 'Ben'], { news: 2, seconds: MINUTE }),
				running('Lena', 22 * HOUR, ['Lena', 'Omar'])
			];
		}
	},
	{
		group: 'Start page',
		name: 'Never played a Match',
		text: 'Signed in, but only plays alone so far. New Match, Create, send the link: friends join by themselves here.',
		run: () => {}
	},
	{
		group: 'Start page',
		name: 'First visit, signed out',
		text: 'Has never played at all. The way to a Match leads through signing in and a Nickname.',
		run: () => {
			world.isSignedIn = world.hasPlayed = false;
			world.nickname = null;
		}
	},
	{
		group: 'Start page',
		name: 'No connection',
		text: 'Playing alone works, Matches do not.',
		run: () => {
			busy();
			world.isOnline = false;
		}
	},
	{
		group: 'New Match',
		name: 'Your first one',
		text: 'Everything is chosen already, so Create is enough.',
		run: () => (world.page = 'create')
	},
	{
		group: 'New Match',
		name: 'Your next one',
		text: 'The game suggests your last settings: a quick Survival with Shapes.',
		run: () => {
			world.settings = {
				kind: 'survival',
				size: 8,
				symbols: 'Shapes',
				marks: 'open',
				seconds: MINUTE,
				lives: 3
			};
			world.page = 'create';
		}
	},
	{
		group: 'You made the Match',
		name: 'Nobody is there yet',
		text: 'Send the link, and Ada, Ben and Zoe join one after the other. Then remove somebody, or start.',
		run: () => joined([], { creator: ME })
	},
	{
		group: 'You made the Match',
		name: 'Three have joined',
		text: '1 day per Turn, so nobody has to be there at the start.',
		run: () => joined(['Ada?', 'Ben?', 'Zoe'], { creator: ME })
	},
	{
		group: 'You made the Match',
		name: 'Quick, and Ben is away',
		text: '1 minute per Turn. Only those with this page open can play. Press Start, or wait 12 seconds until Ben is back.',
		run: () => {
			joined(['Ada', 'Ben?', 'Zoe'], { creator: ME, seconds: MINUTE });
			world.later(12000, () => {
				const ben = world.current?.people.find(({ name }) => name === 'Ben');
				if (ben) ben.isHere = true;
			});
		}
	},
	{
		group: 'You made the Match',
		name: '8 players',
		text: 'As full as it gets, and quick.',
		run: () =>
			joined(['Ada', 'Ben', 'Zoe?', 'Lena', 'Omar', 'Ivan the 7th', 'Swift Panda 42'], {
				creator: ME,
				seconds: 5 * MINUTE,
				kind: 'survival',
				lives: 2
			})
	},
	{
		group: 'You are invited',
		name: 'New to SudokuSu',
		text: 'Ada sent you a link. You have no account and have never seen the game.',
		run: () => {
			world.isSignedIn = world.hasPlayed = false;
			world.nickname = null;
			invited(['Ada', 'Ben?']);
			world.arrive(['Zoe'], 7000);
		}
	},
	{
		group: 'You are invited',
		name: 'On an iPhone',
		text: 'The link opened in Safari, but the game may already be on the Home Screen.',
		run: () => {
			world.isSignedIn = false;
			world.nickname = null;
			world.isIPhone = true;
			invited(['Ada', 'Ben?']);
		}
	},
	{
		group: 'You are invited',
		name: 'Signed in, but hidden',
		text: 'You play with an account and chose to stay hidden. A Match needs a Nickname.',
		run: () => {
			world.nickname = null;
			invited(['Ada', 'Ben?', 'Zoe'], { kind: 'survival', lives: 2, symbols: 'Greek' });
		}
	},
	{
		group: 'You are invited',
		name: 'Joined, and waiting for Ada',
		text: '3 days per Turn. You can close the page and come back.',
		run: () => joined(['Ada?', 'Ben?', 'Zoe'], { seconds: 3 * DAY })
	},
	{
		group: 'You are invited',
		name: 'Quick, and Ada starts soon',
		text: '1 minute per Turn. After 7 seconds Ada starts, and everyone sees 3, 2, 1.',
		run: () => {
			joined(['Ada', 'Ben'], { seconds: MINUTE });
			world.later(7000, () => {
				if (
					world.page === 'invite' &&
					world.current &&
					world.current.people.some(({ name }) => name === ME)
				)
					world.begin();
			});
		}
	},
	{
		group: 'Too late',
		name: 'It has started',
		text: 'You open the link after Ada has started the Match.',
		run: () => invited(['Ada', 'Ben', 'Zoe'], { state: 'running', turn: 'Ben' })
	},
	{
		group: 'Too late',
		name: 'It is full',
		text: 'A 6×6 has room for 4. After 8 seconds, Omar leaves again.',
		run: () => {
			invited(['Ada', 'Ben', 'Zoe', 'Omar'], { size: 6 });
			world.later(8000, () => world.current?.people.pop());
		}
	},
	{
		group: 'Too late',
		name: 'It is closed',
		text: 'Nobody started the Match for 7 days, or Ada has left it.',
		run: () => invited(['Ada', 'Ben'], { state: 'closed' })
	},
	{
		group: 'Too late',
		name: 'You were removed',
		text: 'Ada took you out of the Match, and you open the link again.',
		run: () => invited(['Ada', 'Ben'], { removed: [ME] })
	}
];

export function run(index: number) {
	world.clear();
	Object.assign(world, {
		page: 'start',
		matches: [],
		code: '',
		settings: { ...FIRST },
		isSignedIn: true,
		nickname: ME,
		isOnline: true,
		isIPhone: false,
		hasPlayed: true,
		colour: 0
	});
	SCENES[index].run();
	// Something to enter by its code
	if (!world.matches.some(({ code }) => code === 'K7RM4P'))
		world.matches.push(make({ code: 'K7RM4P' }, ['Ada', 'Ben']));
	document.getElementById('scroller')?.scrollTo(0, 0);
}
