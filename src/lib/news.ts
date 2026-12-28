// What changed for players, and which of it they have read. WhatsNew.svelte shows it.
import { PUBLIC_CONVEX_URL } from '$app/env/public';

/**
 * One list per release, the newest last. Add a new list, and never remove one, because players are
 * remembered by how many they have read.
 */
const RELEASES = [
	[
		['New address', 'SudokuSu now lives at sudokusu.app.'],
		['Fair boards', 'Every new board has exactly one solution.'],
		['Real time', 'The clock is exact, and it stops when you leave the game.'],
		['Mistakes', 'Entering the same wrong number again no longer counts twice.'],
		['New look', 'Everything moves more smoothly, and dark mode works.'],
		['Offline', 'After one visit, the game opens without a connection.']
	],
	[
		['Start page', 'Pick a size, or go on where you stopped.'],
		['Share a board', 'Friends get the same one. Compare your stars and time.']
	],
	PUBLIC_CONVEX_URL
		? [
				["Today's Levels", 'Four new boards every day, the same for everyone.'],
				['Leaderboards', 'See how you did on every Level you finish.'],
				['Monthly Ranking', "Today's Levels earn Points. Every month starts from zero."],
				[
					'Your games everywhere',
					'Sign in to have them on all your devices. You can also play without.'
				]
			]
		: [],
	[
		[
			'Combos',
			'From 6×6 up, the last empty cell of a row, column or box opens by itself. That can open the next one.'
		]
	],
	[
		[
			'Symbols',
			'Play with Greek or Japanese letters, shapes, or Christmas and Halloween pictures. Pick them under "New game".'
		]
	],
	PUBLIC_CONVEX_URL
		? [
				[
					'Matches',
					'Take turns on one board with 1 to 7 others. Send a link, and play at once or over several days.'
				],
				['Two ways to win', 'Get the highest Score, or be the last one left in Survival.']
			]
		: [],
	PUBLIC_CONVEX_URL
		? [
				[
					'Notifications',
					'Your phone or computer can tell you when it is your Turn. Turn them on under "Matches".'
				]
			]
		: [],
	[
		['Stuck?', 'Do nothing for 10 seconds, and a cell where only one number fits will blink.'],
		[
			'Pencil',
			'The "?" key is now a pencil. A double tap still works too, but only on one and the same cell.'
		],
		[
			'Cleaner pencil marks',
			'A correct number now also clears its pencil marks from the row and column, not only from the box.'
		]
	],
	PUBLIC_CONVEX_URL
		? [
				['Played with', 'See everyone you have played with, and who finished ahead more often.'],
				['Finished Matches', 'Watch a Match again for 30 days. You find both under "Matches".']
			]
		: [],
	PUBLIC_CONVEX_URL
		? [
				[
					'Hints in a Match',
					'Turn them on when you create one. Whoever is stuck in their Turn sees a cell blink.'
				]
			]
		: [],
	PUBLIC_CONVEX_URL
		? [
				[
					"Today's Levels, always there",
					'They now open without a connection too. Sign in and go online before the day ends, and they count.'
				]
			]
		: [],
	[
		[
			'Snow and leaves',
			'It snows in December and January, and on Christmas boards at any time. Halloween boards get leaves. You can turn it off when you pause a game.'
		]
	],
	[
		[
			'Learn Greek and Japanese letters',
			'Every game now picks other letters from the whole alphabet, and the keys say how to read them. Choose them under "Symbols".'
		]
	],
	[
		[
			'Korean letters',
			'You can now learn these too: all 14 consonants and 10 vowels of Hangul. Choose Korean under "Symbols".'
		]
	],
	[
		[
			'Your Collection',
			'Letters and pictures come out of the fog once you have seen them on a board, and bars show how well you know them. It starts with your next game. Open it under "Statistics".'
		]
	],
	[
		[
			'More pictures to find',
			'There are now 20 shapes, 20 Christmas pictures and 20 for Halloween. Every game picks others, so look out for new ones for your Collection.'
		]
	],
	PUBLIC_CONVEX_URL
		? [
				[
					'Player Level',
					"Today's Levels now give XP, with more for every day of your streak. What you have played so far already counts, and everyone sees your Player Level next to your Nickname."
				]
			]
		: [],
	PUBLIC_CONVEX_URL
		? [
				[
					'Quests every week',
					'Three new ones every Monday give you 100 XP each, and 50 more for all three. Tap your Player Level on the start page to see them.'
				]
			]
		: [],
	PUBLIC_CONVEX_URL
		? [
				[
					'80 pictures to unlock',
					'Play with Animals from Player Level 3, Food from 6, Space from 10 and the Sea from 15. Your Player Level page shows how far you are.'
				]
			]
		: [],
	[
		[
			'How to play, made new',
			'Seven short lessons with a board to try things on: Pencil Marks, Hints, Combos and more. You find them at the end of the start page.'
		]
	],
	[
		[
			'Katakana and Chinese',
			'Learn the other Japanese letters, or 30 Chinese words with what they mean. The Japanese letters from before are now called Hiragana. Choose them under "Symbols".'
		],
		[
			'Chinese New Year',
			'20 new pictures, from lanterns to dragons. Around the holiday, petals fall behind the game.'
		]
	],
	PUBLIC_CONVEX_URL
		? [
				[
					'Symbols of the day',
					"Today's Levels now have letters or pictures, with others every day. Around a holiday, they are all about it. You can still play them with numbers, for half the XP."
				]
			]
		: [],
	[
		[
			'Pencil Marks on the keys',
			'The numbers that you have noted in a cell now have a green border on their keys.'
		],
		[
			'Better on a computer',
			'The game fills the whole window, and your keyboard skips every number that the row, column or box already has.'
		]
	]
];

/** How many releases the player has read about */
const KEY = 'whats-new';

/** What the player has not read yet, the newest first. For someone new nothing changed. */
export function unreadNews(): string[][] {
	// Versions before there was a What's new left the size behind on the first visit
	const wasHere = localStorage.getItem(KEY) ?? localStorage.getItem('gamemode-size');
	if (!wasHere) markNewsRead();
	return RELEASES.slice(Number(localStorage.getItem(KEY)))
		.reverse()
		.flat();
}

export function markNewsRead() {
	localStorage.setItem(KEY, String(RELEASES.length));
}

export function markNewsUnread() {
	localStorage.setItem(KEY, '0');
}
