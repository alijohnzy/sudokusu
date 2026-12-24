import {
	DataSet,
	RegExpMatcher,
	englishDataset,
	englishRecommendedTransformers,
	parseRawPattern
} from 'obscenity';

/** On top of the English list of the package. | is the edge of a word, so that Nazif stays possible. */
const ALSO_BLOCKED = ['hitler', '|nazi|', 'sudokusu', '|admin|', '|moderator|'];
/** Names that the package takes for something else */
const FINE = ['cumhur'];

const words = new DataSet().addAll(englishDataset).addPhrase((phrase) => {
	for (const word of ALSO_BLOCKED) phrase.addPattern(parseRawPattern(word));
	for (const word of FINE) phrase.addWhitelistedTerm(word);
	return phrase;
});
const matcher = new RegExpMatcher({ ...words.build(), ...englishRecommendedTransformers });

/** Stops the obvious words, also when they are written like "b_a d". The owner handles the rest. */
export function hasBlockedWord(nickname: string): boolean {
	const joined = nickname.replace(/(?<=(?:^|[ _-]).)[ _-]+(?=.(?:[ _-]|$))/gu, '');
	return matcher.hasMatch(nickname) || matcher.hasMatch(joined);
}
