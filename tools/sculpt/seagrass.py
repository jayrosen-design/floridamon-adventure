"""Manatee grass, Syringodium filiforme, which Floridamon does not have, made with its plant kit.
Usage: seagrass.py      writes out/manatee_grass.glb
A small patch of a meadow: thin leaves, round like spaghetti, two to four from each shoot, up to 40 cm long, all bent by the same water. It stands on y = 0 as if the water were gone."""
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(Path(os.environ.get('FLORIDAMON', HERE.parents[2] / 'floridamon')) / 'modelling/flora'))
import grow as kit  # noqa: E402
from grow import *  # noqa: E402,F403

kit.OUT = HERE / 'out'
p = Plant('manatee_grass', seed=12)
rng = p.rng
p.shine = .6


def thread(dark, light, coat):
    """A round leaf seen from any side: light down the middle, dark at both edges, pale at the foot, and a film of tiny algae towards the old tip."""
    def f(c):
        q = np.stack([c.v * 1.5, c.u * 24, c.v * 0 + c.seed * 9], 1)
        round_ = np.sqrt(np.clip(1 - ((c.v - .5) * 1.9) ** 2, 0, 1))
        col = mix(dark, light, np.clip(.05 + .55 * round_ + .45 * (noise(q, .5, 3) - .3), 0, 1))
        col = mix(col, '#c4c79c', smoothstep(.09, .0, c.u) * .8)
        col = mix(col, '#a9a98c', smoothstep(.58 - .2 * coat, .80, noise(q + 3, 1.3, 3) + (c.u - .6) * .5) * coat)
        c.rgb = col
        c.height = round_ * .01
    return f


kinds = []
for name, paint in (('fresh', thread('#3c6128', '#83a848', .2)), ('grown', thread('#33542a', '#6d9040', .55)), ('old', thread('#565a2e', '#97934f', .85))):
    t = p.tile(name, .5, 20, 24)
    t.leaf((0, .02), 0, 19.9, .48, paint, (.9, 1, 1, 1, 1, 1, .8), cup=0, n=90, m=5)
    kinds.append(t)

CURRENT = 68  # degrees: where the water runs to
spots = []
while len(spots) < 104:
    a, r = rng.uniform(0, 360), np.sqrt(rng.random())
    q = way(a) * r * (.47 + .05 * np.sin(np.radians(a * 3 + 10)))
    if all(np.hypot(*(q - s)[[0, 2]]) > .034 for s in spots):
        spots.append(q)
for q in spots:
    size = rng.uniform(.27, .41) * (1 - .3 * (np.hypot(q[0], q[2]) / .5) ** 2)
    for k in range(rng.choice([2, 3, 4], p=[.45, .4, .15])):
        ln, yaw = size * rng.uniform(.68, 1.05), rng.uniform(0, 360)
        u = np.linspace(0, 1, 5) ** 1.1
        a = np.radians(rng.uniform(2, 12) + rng.uniform(28, 62) * u ** 1.3 + rng.uniform(-5, 5) * np.sin(u * 6))
        w = np.radians(yaw + (CURRENT - yaw) * np.clip(u * 1.5, 0, 1) * .9 + rng.normal(0, 18) * u)
        D = np.stack([np.sin(w) * np.sin(a), np.cos(a), np.cos(w) * np.sin(a)], 1)
        C = q + way(yaw) * .004 + np.vstack([[0, 0, 0], np.cumsum((D[1:] + D[:-1]) / 2 * (ln * np.diff(u))[:, None], 0)])
        side = way(rng.uniform(0, 360))
        p.blade(C, .0052, kinds[rng.choice(3, p=[.45, .4, .15])], side, 5, 2, 0, np.interp(u, [0, .35, 1], [.45, .82, 1]) * rng.uniform(.85, 1), smooth=False, puff=unit(UP + side * .2))
p.save()
