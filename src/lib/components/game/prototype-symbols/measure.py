# PROTOTYPE, never merge. How alike are the two most similar Symbols of a set? python3 measure.py <folder with the renderings>
# Every Symbol is compared with every other one as a phone shows it, blurred like the eye does it, at the best fit.
# 1.0 is the most similar pair of digits in the game today, so everything above 1 is easier to tell apart than that.
import itertools, json, sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.ndimage import shift as move
folder = sys.argv[1]; names = json.load(open(f'{folder}/raster.json')); BOX = 120  # 40 px, 3 device pixels each
sets = {}
for i, (s, n) in enumerate(names): sets.setdefault(s, []).append((n, i))

def load(size, blur):
	im = 1 - np.asarray(Image.open(f'{folder}/raster-{size}.png').convert('L'), float) / 255
	return [gaussian_filter(im[(i // 25) * BOX:(i // 25 + 1) * BOX, (i % 25) * BOX:(i % 25 + 1) * BOX], blur * 3)[::2, ::2] for i in range(len(names))]
def centre(a):
	y, x = np.indices(a.shape); t = a.sum(); return move(a, ((a.shape[0] - 1) / 2 - (y * a).sum() / t, (a.shape[1] - 1) / 2 - (x * a).sum() / t), order=1)
def table(pics, ids):
	c = {i: centre(pics[i]) for i in ids}; d = np.zeros((len(ids),) * 2)
	for a, b in itertools.combinations(range(len(ids)), 2):
		A, B = c[ids[a]], c[ids[b]]
		d[a, b] = d[b, a] = min(np.sqrt(((A - np.roll(B, (dy, dx), (0, 1))) ** 2).sum()) for dy in (-1, 0, 1) for dx in (-1, 0, 1))
	return d
def least(d, pick): return min(d[a, b] for a, b in itertools.combinations(pick, 2))
def best(d, k, of):  # the k that differ most: all of them when there are few, otherwise improving a random choice
	of = list(of)
	if len(of) <= 14: return max(itertools.combinations(of, k), key=lambda p: least(d, p))
	rng = np.random.default_rng(1); top = None
	for _ in range(30):
		p = list(rng.choice(of, k, replace=False)); score = least(d, p); going = True
		while going:
			going = False
			for i, n in itertools.product(range(k), of):
				if n in p: continue
				q = p[:i] + [n] + p[i + 1:]; new = least(d, q)
				if new > score: p, score, going = q, new, True
		if top is None or score > top[0]: top = (score, p)
	return tuple(top[1])

VIEWS = [('mark', .55), ('mark', 1.1), ('cell', .55), ('cell', 1.1)]
tables = {}; unit = {}
for size, blur in VIEWS:
	pics = load(size, blur)
	for s, items in sets.items(): tables[s, size, blur] = table(pics, [i for _, i in items])
	unit[size, blur] = least(tables['digits Roboto', size, blur], range(9))
for s, items in sets.items():
	n = [x for x, _ in items]; m = tables[s, 'mark', 1.1]
	nine = best(m, 9, range(len(n))) if len(n) > 9 else tuple(range(9))
	eight = best(m, 8, nine); six = best(m, 6, eight); four = best(m, 4, six)
	order = list(four) + [x for x in six if x not in four] + [x for x in eight if x not in six] + [x for x in nine if x not in eight]
	def line(pick):
		out = []
		for v in VIEWS:
			d = tables[(s, *v)]; a, b = min(itertools.combinations(pick, 2), key=lambda p: d[p]); out.append(f'{d[a, b] / unit[v]:4.2f} {n[a]}/{n[b]}'.ljust(20))
		return ' '.join(out)
	if s == next(iter(sets)): print(' ' * 24 + ' '.join(x.ljust(20) for x in ['Mark, good eyes', 'Mark, weaker eyes', 'Cell, good eyes', 'Cell, weaker eyes']))
	print(s); print('  first nine'.ljust(24) + line(range(9)))
	if len(n) > 9: print('  best nine'.ljust(24) + line(order)); print('    ' + ' '.join(n[i] for i in order), ' left out:', ' '.join(n[i] for i in range(len(n)) if i not in order))
	print('  first six, four'.ljust(24) + ' · '.join(f"{least(m, order[:k]) / unit['mark', 1.1]:.2f}" for k in (6, 4)))

print('\nPicked by hand: 9, first 8, 6 and 4 (Mark, weaker eyes), then every view for all 9')
PICKED = {
	'greek': ['Γ Δ Θ Ξ Π Σ Φ Ψ Ω', 'Γ Δ Θ Λ Ξ Π Φ Ψ Ω'],
	'hiragana': ['あ い け こ て へ む や よ'],
	'shapes': ['ring triangle cross heart bolt square star moon hourglass', 'circle triangle cross heart bolt square star moon hourglass'],
	'christmas': ['tree cane gift snowflake star stocking candle mitten gingerbread', 'tree cane gift snowflake star stocking candle bauble gingerbread', 'tree cane gift snowflake star stocking candle holly gingerbread', 'tree cane gift snowflake star stocking candle bell gingerbread', 'tree cane gift snowflake star stocking candle mitten bauble'],
	'halloween': ['pumpkin bat hat candy moon spider ghost cat skull'],
}
for s, picks in PICKED.items():
	n = [x for x, _ in sets[s]]
	for p in picks:
		ids = [n.index(x) for x in p.split()]; m = tables[s, 'mark', 1.1]
		worst = []
		for v in VIEWS:
			d = tables[(s, *v)]; a, b = min(itertools.combinations(ids, 2), key=lambda q: d[q]); worst.append(f'{d[a, b] / unit[v]:.2f} {n[a]}/{n[b]}')
		print(f'{s}: {p}\n    ' + ' · '.join(f"{least(m, ids[:k]) / unit['mark', 1.1]:.2f}" for k in (9, 8, 6, 4)) + '    | ' + ' | '.join(worst))
