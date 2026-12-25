# PROTOTYPE, never merge. Can nine colours be told apart, also by colour-blind players? python3 colours.py
# Colour blindness after Machado, Oliveira and Fernandes (2009), full strength. Differences are CIEDE2000.
import itertools
import numpy as np
M = {'most people': np.eye(3),
	'no red cones': np.array([[.152286, 1.052583, -.204868], [.114503, .786281, .099216], [-.003882, -.048116, 1.051998]]),
	'no green cones': np.array([[.367322, .860646, -.227968], [.280085, .672501, .047413], [-.011820, .042940, .968881]]),
	'no blue cones': np.array([[1.255528, -.076749, -.178779], [-.078411, .930809, .147602], [.004733, .691367, .303900]])}
def linear(h): c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def lab(rgb):
	xyz = np.clip(rgb, 0, 1) @ np.array([[.4124564, .3575761, .1804375], [.2126729, .7151522, .0721750], [.0193339, .1191920, .9503041]]).T / [.95047, 1, 1.08883]
	f = np.where(xyz > .008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116); return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)
def delta(a, b):
	L1, a1, b1 = np.moveaxis(a, -1, 0); L2, a2, b2 = np.moveaxis(b, -1, 0)
	cm = (np.hypot(a1, b1) + np.hypot(a2, b2)) / 2; g = .5 * (1 - np.sqrt(cm ** 7 / (cm ** 7 + 25 ** 7))); a1, a2 = a1 * (1 + g), a2 * (1 + g)
	c1, c2 = np.hypot(a1, b1), np.hypot(a2, b2); h1, h2 = np.degrees(np.arctan2(b1, a1)) % 360, np.degrees(np.arctan2(b2, a2)) % 360
	dh = (h2 - h1 + 180) % 360 - 180; dH = 2 * np.sqrt(c1 * c2) * np.sin(np.radians(dh) / 2); hm = (h1 + dh / 2) % 360; lm, cm = (L1 + L2) / 2, (c1 + c2) / 2
	t = 1 - .17 * np.cos(np.radians(hm - 30)) + .24 * np.cos(np.radians(2 * hm)) + .32 * np.cos(np.radians(3 * hm + 6)) - .2 * np.cos(np.radians(4 * hm - 63))
	sl, sc, sh = 1 + .015 * (lm - 50) ** 2 / np.sqrt(20 + (lm - 50) ** 2), 1 + .045 * cm, 1 + .015 * cm * t
	r = -2 * np.sqrt(cm ** 7 / (cm ** 7 + 25 ** 7)) * np.sin(np.radians(60 * np.exp(-((hm - 275) / 25) ** 2)))
	return np.sqrt(((L2 - L1) / sl) ** 2 + ((c2 - c1) / sc) ** 2 + (dH / sh) ** 2 + r * (c2 - c1) / sc * dH / sh)
def light(h): return linear(h) @ [.2126, .7152, .0722]
def contrast(a, b): a, b = sorted((light(a), light(b))); return (b + .05) / (a + .05)
def report(title, colours, ground):
	names = list(colours); print(f'\n{title}, on {ground}; faintest: {min((round(contrast(c, ground), 1), n) for n, c in colours.items())}')
	for who, m in M.items():
		l = {n: lab(linear(c) @ m.T) for n, c in colours.items()}; d = sorted((float(delta(l[a], l[b])), f'{a}/{b}') for a, b in itertools.combinations(names, 2))
		print(f'  {who:15} most alike: ' + ', '.join(f'{x:.0f} {n}' for x, n in d[:4]) + f'   pairs under 10: {sum(x < 10 for x, _ in d)} of {len(d)}')
LIGHT = dict(red='#dc2626', orange='#ea580c', yellow='#ca8a04', green='#16a34a', cyan='#0891b2', blue='#2563eb', purple='#7c3aed', pink='#db2777', grey='#64748b')
DARK = dict(red='#f87171', orange='#fb923c', yellow='#fde047', green='#4ade80', cyan='#22d3ee', blue='#60a5fa', purple='#a78bfa', pink='#f472b6', grey='#94a3b8')
if __name__ == '__main__':
	report('The nine obvious ones, light', LIGHT, '#ffffff'); report('The nine obvious ones, dark', DARK, '#1f2937')
	# The best nine there are: every colour with enough contrast, improved until nothing helps any more
	grid = [f'#{r:02x}{g:02x}{b:02x}' for r in range(0, 256, 51) for g in range(0, 256, 51) for b in range(0, 256, 51)]
	for name, ground in (('light', '#ffffff'), ('dark', '#1f2937')):
		ok = [c for c in grid if contrast(c, ground) >= 3]; rgb = np.array([linear(c) for c in ok])
		d = np.min([delta(lab(rgb @ m.T)[:, None], lab(rgb @ m.T)[None]) for m in M.values()], 0); rng = np.random.default_rng(2); top = (0, None)
		for _ in range(300):
			p = list(rng.choice(len(ok), 9, replace=False)); score = 0; going = True
			while going:
				going = False
				sub = d[np.ix_(p, p)] + np.eye(9) * 999; score = sub.min(); i = int(np.unravel_index(sub.argmin(), sub.shape)[0]); rest = p[:i] + p[i + 1:]
				reach = d[:, rest].min(1); reach[rest] = 0; j = int(reach.argmax())
				if reach[j] > score + 1e-9: p = rest + [j]; going = True
			if score > top[0]: top = (score, p)
		report(f'The best nine possible, {name}', {ok[i]: ok[i] for i in top[1]}, ground)
	print('\nColours that mean something already, for most people'); taken = {'selected number': '#fef9c3', 'Mistake': '#ef4444', 'own Pencil Marks': '#16a34a', 'player 1': '#1d4ed8', 'player 2': '#c2410c', 'player 3': '#7e22ce', 'player 4': '#0f766e', 'player 5': '#be185d', 'player 6': '#854d0e', 'player 7': '#3f6212', 'player 8': '#0891b2'}
	for n, c in LIGHT.items():
		x = min((float(delta(lab(linear(c)), lab(linear(t)))), w) for w, t in taken.items()); print(f'  {n:7} closest to {x[1]} ({x[0]:.0f})')
