"""The open wings of a barred owl, in the browns and buffs of Floridamon's standing one. owl.mjs puts them on its body.
Usage: owl_wings.py      writes out/barred_owl_wings.glb
Span, broad round shape and bars follow Audubon's field guide and the Florida Fish and Wildlife Conservation Commission."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import *  # noqa: E402,F403
from flyers import bands, shingled, wing_skin  # noqa: E402

SPAN, BROAD = 1.08, 1.2
DARK, MID, PALE, UNDER = '#4f3727', '#694a34', '#cdb68f', '#d9c8a6'
k = SPAN / 2.11
a = Animal('barred_owl_wings')
a.feather = shingled(a)
a.bone('body', 'root', (0, 0, 0))
J = np.array([[.052, .030, .060], [.270 * k, .062 * k, .046], [.490 * k, .060 * k, .086], [.690 * k, .040 * k, .058]])


def vanes(n):
    """Brown with pale bars above, pale with brown bars below."""
    def f(c):
        g = noise(np.stack([c.u * 5, c.v * 2, c.P[:, 0] * 4], 1), 1.3, 2)
        bar = bands(c.u + .004 * np.sin(c.v * 9), n) * smoothstep(1.0, .9, c.u)
        up = mix(mix(DARK, MID, g), PALE, bar * .82)
        low = mix(mix(UNDER, '#efe4cb', g), '#8a6f53', bands(c.u, n) * .55)
        return np.where((c.side > 0)[:, None], up, low) * (.9 + .2 * g)[:, None]
    return f


def skin(c):
    """Small feathers over the arm: each row ends in broken pale spots."""
    cf = (1 + np.cos(2 * np.pi * c.v)) / 2
    h, e, cid = scales(cf ** .8, c.u, 7, 26)
    n = noise(c.P, 26, 3)
    up = smoothstep(.535, .505, c.v)
    row = smoothstep(.25, .7, np.sin(2 * np.pi * (cf * 5.2 + .10 * np.sin(c.u * 40)))) * smoothstep(-.25, .35, np.sin(c.u * 2 * np.pi * 13 + 2.4 * np.floor(cf * 5.2)))
    top = mix(mix(DARK, MID, .35 + .65 * n), PALE, row * smoothstep(.10, .24, cf) * .85)
    low = mix(mix(UNDER, '#efe4cb', n), '#8a6f53', smoothstep(.58, .70, noise(c.P * [1, 1, .6], 90, 2)) * .5)
    c.rgb = mix(low, top, up) * (.93 + .14 * cid - .10 * e)[:, None]
    c.height = h * .0012
    c.rough[:] = .85


for q, L in both():
    bones = spread_wing(
        a, q, J, 'body', .30 * k,
        primaries=dict(n=10, len=.44 * k, width=.080 * k, paint=vane(vanes(7), shaft='#5a4632', edge=.10), shape=lambda t: .72 + .28 * np.sin(np.pi * .5 * min(1, t * 1.2)) - .16 * max(0, t - .75) / .25),
        secondaries=dict(n=16, len=.33 * k * BROAD, width=.066 * k, paint=vane(vanes(5), shaft='#5a4632', edge=.10), shape=lambda t: 1.0 - .05 * np.cos(np.pi * t)),
        coverts=[], arm_paint=skin, arm=.0055 * k, tip_angle=15, hand_sweep=97)
    wing_skin(a, q, J, bones, .165 * k * BROAD, .020 * k, .022 * k, .010 * k, skin)
a.save()
