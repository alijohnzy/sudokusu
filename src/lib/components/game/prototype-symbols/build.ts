// PROTOTYPE, never merge. Puts the drawings and one board for each Size into symbols.html: bun build.ts
import { makeBoard, type Size } from '../../../rules/board.ts';
const { DRAWINGS } = require('./drawings.js');
const letters = JSON.parse(await Bun.file(`${import.meta.dir}/letters.json`).text());
const used: Record<string, string[]> = { shapes: 'ring triangle cross heart bolt square star moon hourglass'.split(' '), christmas: 'tree cane gift snowflake star stocking candle bauble gingerbread'.split(' '), halloween: 'pumpkin bat hat candy moon spider ghost cat skull'.split(' ') };
const drawings = Object.fromEntries(Object.entries(used).map(([set, names]) => [set, Object.fromEntries(names.map((n) => [n, DRAWINGS[set][n]]))]));
const pick = (set: string, chosen: string) => [...chosen].map((l) => letters[set][l]);
const boards = Object.fromEntries(([4, 6, 8, 9] as Size[]).map((size) => [size, makeBoard(size)]));
const LETTERS = { greek: pick('greek', 'ΓΔΘΞΠΣΦΨΩ'), japanese: pick('hiragana', 'あいけこてへむやよ') };
const data = `const DRAWINGS = ${JSON.stringify(drawings)};\nconst LETTERS = ${JSON.stringify(LETTERS)};\nconst BOARDS = ${JSON.stringify(boards)};`;
await Bun.write(`${import.meta.dir}/symbols.html`, (await Bun.file(`${import.meta.dir}/symbols.src.html`).text()).replace('/*DATA*/', () => data));
for (const [n, d] of [...Object.entries(LETTERS), ...Object.entries(drawings)]) { const text = JSON.stringify(d); console.log(n, text.length, 'bytes,', Bun.gzipSync(Buffer.from(text)).length, 'packed'); }
