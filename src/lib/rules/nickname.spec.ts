import { expect, it } from 'vitest';
import { nicknameKey, nicknameProblem, suggestNickname, tidyNickname } from './nickname.ts';

it.each([
	'Ada',
	'Lemon Otter 42',
	'x_X-9',
	'Şule',
	'Дарья',
	'小明明',
	'हिन्दी',
	'สมชาย',
	'a'.repeat(20)
])('takes %s', (nickname) => {
	expect(nicknameProblem(nickname)).toBeNull();
});

it.each([
	['', 'LENGTH'],
	['Al', 'LENGTH'],
	['a'.repeat(21), 'LENGTH'],
	['Ada!', 'CHARACTERS'],
	['<b>Ada', 'CHARACTERS'],
	['Ada 🦦', 'CHARACTERS'],
	['Ada\u202eadA', 'CHARACTERS'], // turns the text around
	['\u3164\u3164\u3164', 'CHARACTERS'], // letters that nobody can see
	['Ada\u0302\u0302\u0302\u0302\u0302', 'CHARACTERS'] // accents that climb over the line above
])('refuses %j because of its %s', (nickname, problem) => {
	expect(nicknameProblem(tidyNickname(nickname))).toBe(problem);
});

it('makes extra spaces and special letters plain', () => {
	expect(tidyNickname('  Lemon \n  Otter ')).toBe('Lemon Otter');
	expect(tidyNickname('𝕷𝖊𝖒𝖔𝖓')).toBe('Lemon');
});

it.each([
	['Ada', 'ADA'],
	['Straße', 'STRASSE'],
	['Işık', 'IŞIK'],
	['İzmir', 'izmir'],
	['Οδυσσεύς', 'ΟΔΥΣΣΕΎΣ']
])('sees %s and %s as the same Nickname', (one, other) => {
	expect(nicknameKey(one)).toBe(nicknameKey(other));
});

it('sees different letters as different Nicknames', () => {
	expect(nicknameKey('Ada')).not.toBe(nicknameKey('Adä'));
});

it('suggests Nicknames that are allowed', () => {
	expect(suggestNickname(() => 0)).not.toBe(suggestNickname(() => 0.999));
	const suggestions = Array.from({ length: 500 }, () => suggestNickname());
	expect(suggestions.map(nicknameProblem).filter(Boolean)).toEqual([]);
	expect(suggestions.map(tidyNickname)).toEqual(suggestions);
});
