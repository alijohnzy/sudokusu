const rules = new Intl.PluralRules('en', { type: 'ordinal' });
const ENDINGS: Record<string, string> = { one: 'st', two: 'nd', few: 'rd', other: 'th' };

/** Such as "1st" or "22nd" */
export const ordinal = (place: number) => place + ENDINGS[rules.select(place)];
