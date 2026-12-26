"""A fallen cypress that lies half in the water, for turtles to warm themselves on, made with Floridamon's plant kit. The water stands at y = 0.
Usage: log.py      writes out/cypress_log.glb"""
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(Path(os.environ.get('FLORIDAMON', HERE.parents[2] / 'floridamon')) / 'modelling/flora'))
import grow as kit  # noqa: E402
from grow import *  # noqa: E402,F403

kit.OUT = HERE / 'out'
p = Plant('cypress_log', seed=37)
rng = p.rng


def bark(c):  # years of sun: silver grey, split along the grain, with moss on the damp side
    fine = streaks(c.P, [0, 1, 0], 70, 9, 3)
    split = smoothstep(.10, .02, voronoi(c.P * [1, .05, 1], 34)[1])
    col = mix(mix('#575650', '#94938c', fine), '#6f7a52', smoothstep(.5, .7, noise(c.P, 4, 3)) * .5)
    c.rgb = mix(col, '#2f2b25', split * .7)
    c.height = fine * .002 - split * .006


p.bark(bark, .8, 1.6, 384)
knots = lambda turn, y: 1 + .07 * np.sin(3 * turn + 2) + .05 * np.sin(7 * turn)
trunk = [(-2.05, -.10, .05), (-1.2, -.01, -.03), (-.3, .06, 0), (.7, .13, .05), (1.55, .20, -.02), (2.0, .235, -.08)]
p.limb(trunk, (.215, .20, .185, .17, .155, .14), 14, 26, flare=knots)
p.limb([(2.0, .235, -.08), (2.03, .238, -.083)], (.14, .01), 14, 3, smooth=False)  # the broken end
p.limb([(-.55, .10, .04), (-.62, .30, .20), (-.70, .46, .33)], (.06, .045, .02), 8, 8)
p.limb([(.95, .16, 0), (1.12, .24, -.34), (1.22, .20, -.78), (1.40, .06, -1.15)], (.065, .05, .035, .02), 8, 12)
p.limb([(-1.45, .02, -.05), (-1.6, .10, -.42), (-1.62, -.05, -.72)], (.055, .04, .02), 8, 8)
fern = p.tile('fern', 10, 16, 128)  # resurrection fern
for k in range(7):
    for s in (-1, 1):
        fern.leaf((0, 2 + k * 1.8), s * 68, 3.6 - k * .3, 1.1, leafy('#2f5a24', '#6f9a3c', '#8fae5c', 5, 1, None, .2), n=7, m=5)
for k in range(16):
    x = rng.uniform(-.9, .7)
    y = np.interp(x, [q[0] for q in trunk], [q[1] for q in trunk]) + .17
    p.card(np.array([x, y - .02, rng.normal(0, .05)]), way(rng.uniform(0, 360), rng.uniform(25, 60)), fern, rng.uniform(.7, 1.1), UP, .5, .1, 3, 2)
p.save()
