"""Turns the survey grids into worlds: build.py <folder with the grids> [id ...] -> game/data/places/<id>.txt and .webp

What is measured: the ground, the height of every tree and shrub, where water and floating plants lie, the paths, and the sea floor off the Cape.
What is estimated: the depth of ponds and sloughs (laser light does not reach the bottom), and the water level, set to early summer.
What is special about a site stands in sites/<id>.py: its place on the map, its paths, and how its cover is told from the measurements.
"""
import base64, gzip, json, struct, sys, io
from pathlib import Path
from types import SimpleNamespace
import numpy as np
from PIL import Image
from scipy import ndimage as nd

from common import N, SITES, near, site, smooth

HERE, OUT = Path(sys.argv[1]), Path(__file__).resolve().parents[2] / 'game/data/places'


def build(id):
    S = site(id); level, walks, decks = S.LEVEL, S.WALKS, S.DECKS
    g = np.load(HERE / f'{S.GRID}_grid.npz'); D, top, A = g['D'], g['top'].copy(), g['A'].astype('f4')
    ndvi = (A[..., 3] - A[..., 0]) / (A[..., 3] + A[..., 0] + 1); lum = A[..., :3].mean(-1)
    H = D - level; low = nd.gaussian_filter(top, 1.0); keep = near(walks, 5)
    made = {'mat': np.zeros((N, N), 'f4'), 'roof': 1, **S.shape(SimpleNamespace(D=D, A=A, H=H, top=top, low=low, ndvi=ndvi, lum=lum, keep=keep, level=level, here=HERE, grid=g))}
    H, top, tall, short, bare, mat, keep = (made[k] for k in ('H', 'top', 'tall', 'short', 'bare', 'mat', 'keep'))
    top[keep] = 0
    shade = smooth(2.2, 5.5, nd.gaussian_filter(top, 1.6)) * made['roof']  # roof: how much light the crowns of a site keep out
    # the top of every tree and tall shrub
    T = nd.gaussian_filter(top, .55); peaks = []
    for r, lo, hi in ((2, 1.7, 4.5), (3, 4.5, 9), (5, 9, 60)):
        y, x = np.mgrid[-r:r + 1, -r:r + 1]; peak = (T == nd.maximum_filter(T, footprint=x * x + y * y <= r * r + 1)) & (T > lo) & (T <= hi); peaks.append(np.argwhere(peak))
    P = np.concatenate(peaks); P = P[((P > 0) & (P < N - 1)).all(1)]; trees = np.stack([P[:, 1], P[:, 0], np.clip(top[P[:, 0], P[:, 1]] * 10, 0, 400)], 1).astype('u2')
    H = np.clip(H, -30, 30); h = np.round(H * 100).astype('i2'); dh = np.diff(h, axis=1, prepend=0).astype('i2')
    cover = np.stack([tall, short, bare, shade], -1); cover = (np.round(np.clip(cover, 0, 1) * 15) * 17).astype('u1')
    parts = {'land': dh.astype('<i2').tobytes(), 'cover': b''.join(cover[..., k].tobytes() for k in range(4)), 'veg': np.round(np.clip(nd.gaussian_filter(top, .6), 0, 25) * 10 // 2 * 2).astype('u1').tobytes(), 'mat': (np.round(np.clip(mat, 0, 1) * 15) * 17).astype('u1').tobytes(), 'trees': trees.astype('<u2').tobytes()}
    head, at = {}, 0
    for k, v in parts.items(): head[k] = [at, len(v)]; at += len(v)
    j = json.dumps({'size': N, 'views': head, 'walks': [[[x - 256, y - 256] for x, y in l] for l in walks], 'decks': [[x - 256, y - 256, w, d] for x, y, w, d in decks]}).encode()
    raw = gzip.compress(struct.pack('<I', len(j)) + j + b''.join(parts.values()), 9, mtime=0); OUT.mkdir(parents=True, exist_ok=True); (OUT / f'{id}.txt').write_bytes(base64.b64encode(raw))
    # the colour of the land from the air, without the shadows, as a gentle tint round grey
    C = nd.gaussian_filter(A[..., :3], (1.3, 1.3, 0)); mean = np.median(C[H > -.15] if (H > -.15).any() else C.reshape(-1, 3), 0); tint = np.clip(128 * (.65 * (C / mean) + .35 * (C.mean(-1, keepdims=True) / mean.mean())) ** .7, 72, 148).astype('u1')
    Image.fromarray(tint).resize((256, 256), Image.LANCZOS).save(OUT / f'{id}.webp', quality=74, method=6)
    w = H < 0; print(id, len(raw) // 1024, 'KB gz', (OUT / f'{id}.webp').stat().st_size // 1024, 'KB tint; trees', len(trees), 'over 6 m', (trees[:, 2] > 60).sum(), 'tallest', trees[:, 2].max(initial=0) / 10, 'm; wet', w.mean().round(2), 'deepest', H.min().round(2), 'highest', H.max().round(2))
    v = lambda a, lo, hi: (np.clip((a - lo) / (hi - lo), 0, 1) * 255).astype('u1')
    one = np.stack([v(H, 0, 2), v(H, 0, 2) // 2 + v(-H, 0, 2) // 3 + 40, np.where(w, 255 - v(-H, 0, 3) // 2, 40)], -1); two = np.stack([v(tall, 0, 1), v(short, 0, 1), v(np.maximum(bare, mat), 0, 1)], -1); three = np.stack([v(shade, 0, 1)] * 3, -1)
    for x, y, t in trees: three[y, x] = (255, 80 if t > 60 else 220, 0)
    Image.fromarray(np.concatenate([one, two, three], 1).astype('u1')).save(HERE / f'{id}_built.jpg', quality=88)


for id in sys.argv[2:] or sorted(p.stem for p in SITES.glob('*.py')): build(id)
