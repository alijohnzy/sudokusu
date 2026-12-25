# PROTOTYPE, never merge. Turns letters into drawings on the grid of 24 × 24: python3 letters.py > letters.json
# Noto Sans and Source Han Sans are under the Open Font License, so the outlines may be used.
import json, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
N = '/usr/share/fonts/noto/'
ja = '/usr/share/fonts/adobe-source-han-sans/SourceHanSansCN-Bold.otf'
SETS = {
	'greek': (N + 'NotoSans-Bold.ttf', 'ΓΔΘΛΞΠΣΦΨΩ'),
	'greeksmall': (N + 'NotoSans-Bold.ttf', 'αβγδεζηθλμξπρσφψω'),
	'cyrillic': (N + 'NotoSans-Bold.ttf', 'БГДЖЗИЛПФЦЧШЭЮЯ'),
	'hebrew': (N + 'NotoSansHebrew-Bold.ttf', 'אבגדהוזחטילמנסעפצקרשת'),
	'arabic': (N + 'NotoSansArabic-Bold.ttf', '١٢٣٤٥٦٧٨٩'),
	'devanagari': (N + 'NotoSansDevanagari-Bold.ttf', '१२३४५६७८९'),
	'hiragana': (ja, 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわん'),
	'katakana': (ja, 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン'),
	'kanji': (ja, '日月火水木金土山川人口目'),
}
out = {}
for name, (path, letters) in SETS.items():
	font = TTFont(path); cmap = font.getBestCmap(); glyphs = font.getGlyphSet(); out[name] = {}
	boxes = {}
	for l in letters:
		pen = BoundsPen(glyphs); glyphs[cmap[ord(l)]].draw(pen); boxes[l] = pen.bounds
	tall = max(b[3] - b[1] for b in boxes.values()); wide = max(b[2] - b[0] for b in boxes.values())
	# One scale for a whole set, like in a real font; Arabic and Devanagari digits and capitals fill the height
	scale = min(22 / tall, 23 / wide)
	for l in letters:
		x0, y0, x1, y1 = boxes[l]
		svg = SVGPathPen(glyphs, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.'))
		glyphs[cmap[ord(l)]].draw(TransformPen(svg, (scale, 0, 0, -scale, 12 - scale * (x0 + x1) / 2, 12 + scale * (y0 + y1) / 2)))
		out[name][l] = svg.getCommands()
json.dump(out, sys.stdout, ensure_ascii=False, indent='\t')
