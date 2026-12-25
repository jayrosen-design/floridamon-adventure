"""Turns the survey grids into the three worlds: build.py <folder with the grids> -> game/data/places/<id>.txt and .webp

What is measured: the ground, the height of every tree and shrub, where water and floating plants lie, the paths, and the sea floor off the Cape.
What is estimated: the depth of ponds and sloughs (laser light does not reach the bottom), and the water level, set to early summer.
"""
import base64, gzip, json, struct, sys, io
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

HERE, OUT, N = Path(sys.argv[1]), Path(__file__).resolve().parents[2] / 'game/data/places', 512
WALKS = {
    'everglades': [[(290, 370), (290, 355), (287, 340), (278, 328), (270, 318), (267, 305), (268, 292), (274, 282), (284, 275), (296, 271), (312, 272), (330, 270), (343, 266), (354, 262), (364, 261), (372, 264), (380, 271), (388, 277), (398, 280), (408, 279), (417, 273), (424, 268), (429, 272), (430, 282), (427, 293), (421, 305), (418, 313), (422, 323), (427, 335), (428, 347), (425, 357), (416, 367)],
                   [(354, 262), (349, 250), (347, 238), (349, 226), (355, 217), (364, 215), (376, 216), (386, 212)]],
    'paynes': [[(172, 22), (171, 34), (176, 48), (186, 58), (197, 65), (205, 64), (212, 66), (212, 86), (214, 94), (220, 102), (222, 120), (224, 140), (226, 152), (232, 166), (242, 175), (256, 179), (268, 180), (282, 176), (298, 171), (312, 171), (322, 174)]],
    'canaveral': [[(268, 453), (284, 453), (300, 453), (318, 453)]],
}
DECKS = {'everglades': [(385, 211, 9, 8), (378, 269, 6, 5), (427, 270, 7, 7), (423, 323, 5, 7)], 'paynes': [(211, 62, 12, 9), (323, 176, 7, 7)], 'canaveral': []}
smooth = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))


def near(lines, reach):
    im = Image.new('L', (N, N)); d = ImageDraw.Draw(im)
    for l in lines: d.line(l, fill=255, width=reach)
    return np.array(im) > 0


def build(id, name, level):
    g = np.load(HERE / f'{name}_grid.npz'); D, top, A = g['D'], g['top'].copy(), g['A'].astype('f4')
    ndvi = (A[..., 3] - A[..., 0]) / (A[..., 3] + A[..., 0] + 1); lum = A[..., :3].mean(-1)
    H = D - level; low = nd.gaussian_filter(top, 1.0)
    path = np.zeros((N, N), bool); mat = np.zeros((N, N), 'f4'); sea = np.zeros((N, N), bool); keep = near(WALKS[id], 5)
    if id == 'everglades':
        open_ = nd.binary_opening((H < -0.17) & (nd.median_filter(top, 5) < 0.75), iterations=1)
        d = nd.distance_transform_edt(open_); H = np.where(open_, H - np.clip((d - .5) * .24, 0, 1.75), H)
        mat = smooth(.05, .22, nd.gaussian_filter(ndvi, 1.5)) * open_
        path = nd.binary_opening((ndvi < .06) & (lum > 95) & (H > .35), iterations=1) | near([[(45, 369), (75, 372), (160, 374), (290, 373), (380, 371), (418, 370), (446, 371)]], 4); keep |= path | (near([[(18, 320), (38, 320)]], 60))
        tall = np.where(top < 2.2, .45 + .55 * smooth(.1, .9, low), .25) * ~open_ * ~path * smooth(-.5, -.2, H)
        short = smooth(.05, .3, H) * (low < .5) * ~path * .9
        bare = path.astype('f4')
    if id == 'paynes':
        open_ = (D < 17.36); d = nd.distance_transform_edt(open_); H = np.where(open_, H - np.clip(d * .17, 0, 3.4), H)
        top[open_ & (top < 1.6)] = 0; mat = smooth(.0, .16, nd.gaussian_filter(ndvi, 1.2)) * open_
        path = nd.binary_opening((ndvi < .10) & (lum > 128) & (H > .2) & (low < .35), iterations=2); keep |= path
        tall = smooth(.18, .6, low) * (top < 3) * ~open_ * ~path + smooth(.12, -.1, H) * ~open_ * .75
        short = smooth(-.05, .12, H) * ~path * (1 - np.clip(tall, 0, 1) * .6)
        bare = path * .9
    if id == 'canaveral':
        import tifffile, math
        S = tifffile.imread(HERE / 'playalinda_sea.tif').astype('f4'); t = math.radians(35.05); c, s = math.cos(t), math.sin(t); a = np.arange(N) + .5 - N / 2; X, Z = np.meshgrid(a, a); e, n = X * c + Z * s, X * s - Z * c
        B = nd.map_coordinates(S, [(500 - n) / 2 - .5, (e + 500) / 2 - .5], order=1, mode='nearest'); print('sea floor', np.percentile(B[:, 330:], [1, 25, 50, 75, 99]).round(2))
        sea = (X > 60) & (D < -.55); m = nd.gaussian_filter(sea.astype('f4'), 5); H = np.where(X > 50, (D * (1 - m) + np.minimum(B, -.55) * m) - level, H); H = np.where(X > 50, nd.gaussian_filter(H, 1.5), H)
        open_ = (D < -.36) & (X < 30); d = nd.distance_transform_edt(open_); H = np.where(open_, H - .03 - np.clip(d * .028, 0, .95), H)
        top[(X > 72) | open_ & (top < 1)] = 0; road = near([[(266, 0), (262, 60), (256, 130), (247, 200), (240, 270), (235, 340), (234, 420), (234, 511)]], 6); path = road | ((ndvi < .05) & (lum > 135) & (X < 50) & (H > .3)); keep |= path
        sand = smooth(.10, .02, nd.gaussian_filter(ndvi, .8)) * (X > -30); low = nd.gaussian_filter(top, 1)
        tall = smooth(.25, .8, low) * (top < 2.5) * (1 - sand) * ~open_ * ~path * (X < 58) * .9
        short = (1 - sand) * smooth(.05, .3, H) * ~path * (X < 58) * .7
        bare = np.maximum(sand, path) * 1.
    top[keep] = 0
    shade = smooth(2.2, 5.5, nd.gaussian_filter(top, 1.6))
    # the top of every tree and tall shrub
    T = nd.gaussian_filter(top, .55); peaks = []
    for r, lo, hi in ((2, 1.7, 4.5), (3, 4.5, 9), (5, 9, 60)):
        y, x = np.mgrid[-r:r + 1, -r:r + 1]; peak = (T == nd.maximum_filter(T, footprint=x * x + y * y <= r * r + 1)) & (T > lo) & (T <= hi); peaks.append(np.argwhere(peak))
    P = np.concatenate(peaks); P = P[((P > 0) & (P < N - 1)).all(1)]; trees = np.stack([P[:, 1], P[:, 0], np.clip(top[P[:, 0], P[:, 1]] * 10, 0, 255)], 1).astype('u2')
    H = np.clip(H, -30, 30); h = np.round(H * 100).astype('i2'); dh = np.diff(h, axis=1, prepend=0).astype('i2')
    cover = np.stack([tall, short, bare, shade], -1); cover = (np.round(np.clip(cover, 0, 1) * 15) * 17).astype('u1')
    parts = {'land': dh.astype('<i2').tobytes(), 'cover': b''.join(cover[..., k].tobytes() for k in range(4)), 'veg': np.round(np.clip(nd.gaussian_filter(top, .6), 0, 25) * 10 // 2 * 2).astype('u1').tobytes(), 'mat': (np.round(np.clip(mat, 0, 1) * 15) * 17).astype('u1').tobytes(), 'trees': trees.astype('<u2').tobytes()}
    head, at = {}, 0
    for k, v in parts.items(): head[k] = [at, len(v)]; at += len(v)
    j = json.dumps({'size': N, 'views': head, 'walks': [[[x - 256, y - 256] for x, y in l] for l in WALKS[id]], 'decks': [[x - 256, y - 256, w, d] for x, y, w, d in DECKS[id]]}).encode()
    raw = gzip.compress(struct.pack('<I', len(j)) + j + b''.join(parts.values()), 9); OUT.mkdir(parents=True, exist_ok=True); (OUT / f'{id}.txt').write_bytes(base64.b64encode(raw))
    # the colour of the land from the air, without the shadows, as a gentle tint round grey
    C = nd.gaussian_filter(A[..., :3], (1.3, 1.3, 0)); mean = np.median(C[H > -.15], 0); tint = np.clip(128 * (.65 * (C / mean) + .35 * (C.mean(-1, keepdims=True) / mean.mean())) ** .7, 72, 148).astype('u1')
    Image.fromarray(tint).resize((256, 256), Image.LANCZOS).save(OUT / f'{id}.webp', quality=74, method=6)
    w = H < 0; print(id, len(raw) // 1024, 'KB gz', (OUT / f'{id}.webp').stat().st_size // 1024, 'KB tint; trees', len(trees), 'over 6 m', (trees[:, 2] > 60).sum(), 'tallest', trees[:, 2].max() / 10, 'm; wet', w.mean().round(2), 'deepest', H.min().round(2), 'highest', H.max().round(2))
    v = lambda a, lo, hi: (np.clip((a - lo) / (hi - lo), 0, 1) * 255).astype('u1')
    one = np.stack([v(H, 0, 2), v(H, 0, 2) // 2 + v(-H, 0, 2) // 3 + 40, np.where(w, 255 - v(-H, 0, 3) // 2, 40)], -1); two = np.stack([v(tall, 0, 1), v(short, 0, 1), v(np.maximum(bare, mat), 0, 1)], -1); three = np.stack([v(shade, 0, 1)] * 3, -1)
    for x, y, t in trees: three[y, x] = (255, 80 if t > 60 else 220, 0)
    Image.fromarray(np.concatenate([one, two, three], 1).astype('u1')).save(HERE / f'{id}_built.jpg', quality=88)


for a in (('everglades', 'royalpalm', .43), ('paynes', 'lachua', 17.68), ('canaveral', 'playalinda', -.36)): build(*a)
