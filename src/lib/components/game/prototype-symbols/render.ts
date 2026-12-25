// Renders every candidate exactly as a phone does (3 device pixels per px), one PNG per size
import { chromium } from 'playwright';
const S = process.argv[2]; // the folder for the renderings
const D = import.meta.dir;
const { DRAWINGS } = require(`${D}/drawings.js`); const letters = JSON.parse(await Bun.file(`${D}/letters.json`).text());
const svg = (l: any[], size: number) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}">${l.map((x) => { const c = x.cut ? '#fff' : '#000'; return `<path d="${x.d}" ${x.width ? `fill="none" stroke="${c}" stroke-width="${x.width}" stroke-linecap="round" stroke-linejoin="round"` : `fill="${c}"`}/>`; }).join('')}</svg>`;
const all: [string, string, (n: number, f: number) => string][] = [];
for (const f of ['Roboto', 'Noto Sans']) for (let i = 1; i < 10; i++) all.push([`digits ${f}`, String(i), (_, px) => `<b style="font:${f === 'Roboto' ? 500 : 700} ${px}px '${f}'">${i}</b>`]);
for (const [set, items] of Object.entries(letters) as any) for (const [n, d] of Object.entries(items)) all.push([set, n, (size) => svg([{ d }], size)]);
for (const [set, items] of Object.entries(DRAWINGS) as any) for (const [n, l] of Object.entries(items)) all.push([set, n, (size) => svg(l as any, size)]);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1000, height: 1000 }, deviceScaleFactor: 3 });
for (const [name, size, font] of [['mark', 11, 12], ['cell', 24, 18]] as const) {
	const box = 40; await p.setContent(`<style>body{margin:0;background:#fff}i{position:absolute;width:${box}px;height:${box}px;display:grid;place-items:center;line-height:1;font-style:normal}</style>${all.map((a, i) => `<i style="left:${(i % 25) * box}px;top:${Math.floor(i / 25) * box}px">${a[2](size, font)}</i>`).join('')}`);
	await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: `${S}/raster-${name}.png` });
}
await Bun.write(`${S}/raster.json`, JSON.stringify(all.map((a) => [a[0], a[1]]))); console.log(all.length); await b.close();
