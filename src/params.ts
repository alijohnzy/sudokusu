import { defineParams } from '@sveltejs/kit/params';
import { isSymbols } from '#lib/rules/symbols.ts';

export const params = defineParams({
	symbols: (word) => (isSymbols(word) ? word : undefined)
});
