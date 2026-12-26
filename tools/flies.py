"""Pictures of a midge and a mosquito for the field guide: small bodies of round shapes, traced ray by ray.
Usage: flies.py      writes game/data/pictures/blind_mosquito.webp and mosquito.webp
Shapes after Animal Diversity Web (Chironomidae: slim, long legs, front legs held out, feathery feelers on the male) and the field station of UW-Milwaukee (a midge lifts its front legs, a mosquito its hind legs)."""
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / 'game/data/pictures'
W, H, SS = 480, 360, 2
unit = lambda v: np.asarray(v, float) / np.linalg.norm(v)


def rod(p, a, b, ra, rb):
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * (b - a), axis=-1) - (ra + (rb - ra) * t)


def ball(p, c, r):
    q = (p - np.asarray(c, float)) / np.asarray(r, float)
    n = np.linalg.norm(q, axis=-1)
    return (n - 1) * min(r)


def blend(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def body(p, bites):
    """Distance to the body and its colour. x to the head, y up, z to the left."""
    thorax = ball(p, (.55, .28, 0), (.42, .36, .30))
    tail = rod(p, (.30, .16, 0), (-1.25, -.16 if bites else .02, 0), .19, .09)
    head = ball(p, (1.02, .04, 0), (.17, .19, .20))
    eyes = np.minimum(ball(p, (1.07, .06, .11), (.13, .15, .11)), ball(p, (1.07, .06, -.11), (.13, .15, .11)))
    d = blend(blend(thorax, tail, .12), head, .05)
    legs = np.full(d.shape, 9.)
    for s in (1, -1):
        for i, (x, out) in enumerate([(.72, 1.25), (.52, .35), (.34, -1.0)]):
            hip, knee = (x, .02, .16 * s), (x + out * .42, .62 if i == 2 else .46, .62 * s)
            shin, toe = (x + out * .86, -.38, .98 * s), (x + out * 1.22, -.74, 1.18 * s)
            if i == 0 and not bites:  # a midge holds its front legs up like feelers
                shin, toe = (1.62, .50, .62 * s), (2.05, .86, .66 * s)
            if i == 2 and bites:  # a mosquito holds its hind legs up
                shin, toe = (-.55, .28, .95 * s), (-1.15, .78, 1.0 * s)
            for a, b, r in ((hip, knee, .042), (knee, shin, .030), (shin, toe, .020)):
                legs = np.minimum(legs, rod(p, a, b, r, r * .8))
        base = (1.16, .14, .07 * s)
        tip = np.array((1.75, .42, .34 * s))
        legs = np.minimum(legs, rod(p, base, tip, .022, .012))
        for k in range(1, 9):
            at = np.asarray(base) + (tip - base) * k / 9
            for up, side in ((.9, .4), (-.9, .4), (.2, -1), (.2, 1)):
                long = (.10 if bites else .30) * np.sin(np.pi * (k + 1) / 11)
                legs = np.minimum(legs, rod(p, at, at + long * unit((.7, up, side)), .008, .005))
    if bites:
        legs = np.minimum(legs, rod(p, (1.15, -.02, 0), (1.98, -.42, 0), .035, .018))
    part = np.where(legs < d, 1, 0)
    d = np.minimum(d, legs)
    part = np.where(eyes < d, 2, part)
    return np.minimum(d, eyes), part


def paint(p, part, bites):
    c = np.empty(p.shape)
    down = .82 + .18 * np.sin(p[:, 0] * 61 + np.sin(p[:, 2] * 47) * 2) * np.sin(p[:, 2] * 71 + p[:, 1] * 53)  # short hairs
    bands = np.clip(np.cos((p[..., 0] + 1.3) * 21) * 3 + .4, 0, 1)[..., None]
    if bites:
        tail, back, limb = (np.array((.26, .18, .12)) * (1 - bands) + np.array((.86, .80, .66)) * bands), np.array((.42, .28, .17)), np.array((.20, .14, .10))
    else:
        tail, back, limb = (np.array((.38, .50, .24)) * (1 - bands * .8) + np.array((.70, .78, .46)) * bands * .8), np.array((.56, .50, .26)), np.array((.52, .46, .28))
    front = np.clip((p[..., 0] - .12) * 9, 0, 1)[..., None]
    stripe = np.clip(np.cos(p[..., 2] * 30) * 2, 0, 1)[..., None] * (p[..., 1] > .42)[..., None]
    c[:] = tail * (1 - front) + (back * (1 - .35 * stripe)) * front
    c *= down[:, None]
    c[part == 1] = limb
    c[part == 2] = (.10, .13, .07)
    return c


def wing(o, d, s, bites):
    """Where a ray meets a clear wing that lies back over the body, and how the veins run there."""
    root, along, across = np.array((.40, .50, .12 * s)), unit((-1, .02 if bites else -.04, .30 * s)), unit((.28 * s, .22 * s, 1))
    across = unit(across - along * (across @ along))
    n = np.cross(along, across)
    t = ((root - o) @ n) / (d @ n)
    q = o + d * t[..., None] - root
    u, v = q @ along / 1.62, q @ across * s
    half = .27 * np.sqrt(np.clip(np.sin(np.pi * np.clip(u, 0, 1) ** .75), 0, 1)) * (.35 + .65 * np.clip(u * 2, 0, 1))
    inside = (u > 0) & (u < 1) & (np.abs(v) < half)
    r = v / np.maximum(half, 1e-3)
    veins = np.max([np.clip(1 - np.abs(r - k * (.4 + .6 * u)) * half * 90, 0, 1) for k in (-.75, -.35, 0, .4, .8)], 0)
    edge = np.clip((np.abs(r) - .9) * 10, 0, 1)
    return np.where(inside, t, np.inf), np.clip(.20 + .5 * veins + .45 * edge, 0, .85)


def draw(name, bites):
    w, h = W * SS, H * SS
    eye, look = np.array((2.0, 3.3, 3.5)), np.array((.16, -.02, .05))
    f = unit(look - eye)
    r = unit(np.cross(f, (0, 1, 0)))
    up = np.cross(r, f)
    x, y = np.meshgrid((np.arange(w) + .5 - w / 2) / h, (h / 2 - np.arange(h) - .5) / h)
    d = f + r * (x[..., None] * .88) + up * (y[..., None] * .88)
    d /= np.linalg.norm(d, axis=-1, keepdims=True)
    t = np.full((h, w), 2.6)
    live = np.ones((h, w), bool)
    for _ in range(90):
        s, _part = body(eye + d[live] * t[live][:, None], bites)
        t[live] += s * .85
        live[live] = (s > .0015) & (t[live] < 8)
    hit = t < 8
    p = eye + d[hit] * t[hit][:, None]
    _, part = body(p, bites)
    n = np.stack([body(p + e, bites)[0] - body(p - e, bites)[0] for e in np.eye(3) * .004], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9
    sun, back = unit((.5, .9, .55)), unit((-.7, .3, -.6))
    c = paint(p, part, bites)
    lit = c * (.30 + .25 * n[:, 1:2] + .95 * np.clip(n @ sun, 0, 1)[:, None] + .35 * np.clip(n @ back, 0, 1)[:, None])
    half = sun - d[hit]
    lit += (np.clip((n * half).sum(-1) / np.linalg.norm(half, axis=-1), 0, 1) ** 14)[:, None] * .12
    rgb, a = np.zeros((h, w, 3)), np.zeros((h, w))
    rgb[hit], a[hit] = lit, 1
    for s in (-1, 1):
        tw, k = wing(eye, d, s, bites)
        over = tw < np.where(hit, t, 1e9)
        k = np.where(over, k, 0)
        tint = np.array((.80, .84, .80)) * (1.1 - .75 * np.clip((k - .2) * 2, 0, 1))[..., None]
        out = k + a * (1 - k)
        rgb = (tint * k[..., None] + rgb * (a * (1 - k))[..., None]) / np.maximum(out, 1e-6)[..., None]
        a = out
    img = np.concatenate([np.clip(rgb, 0, 1) ** .8, a[..., None]], -1)
    pre = img.copy()
    pre[..., :3] *= pre[..., 3:]
    small = pre.reshape(H, SS, W, SS, 4).mean((1, 3))
    small[..., :3] /= np.maximum(small[..., 3:], 1e-6)
    Image.fromarray((np.clip(small, 0, 1) * 255).round().astype('uint8'), 'RGBA').save(OUT / f'{name}.webp', quality=84, method=6)


draw('blind_mosquito', False)
draw('mosquito', True)
