import { defineParams } from '@sveltejs/kit/params';
import { isSymbolSet } from '#lib/rules/symbols.ts';

export const params = defineParams({
	symbols: (word) => (isSymbolSet(word) ? word : undefined)
});
