"""Two things of the Florida scrub that Floridamon does not have, made with its plant kit.
Usage: sand.py gopher_burrow|powderpuff_lichen      writes out/<id>.glb
The burrow of a gopher tortoise: a half-moon opening, as wide as the tortoise is long, and in front of it the apron of sand that was dug out.
The powderpuff lichen, Cladonia evansii: pale grey-green balls the size of a fist that lie loose on the white sand."""
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(Path(os.environ.get('FLORIDAMON', HERE.parents[2] / 'floridamon')) / 'modelling/flora'))
import grow as kit  # noqa: E402
from grow import *  # noqa: E402,F403

kit.OUT = HERE / 'out'


def gopher_burrow():
    p = Plant('gopher_burrow', seed=31)
    W, R = 320, .20  # the picture is 3.2 m wide; half the width of the mouth (m)

    def land(x, z):
        """The dug sand from above, the mouth at the origin and the apron towards +z: height over the ground (m)."""
        roof = .235 * np.exp(-((x / .50) ** 2 + ((z + .14) / .44) ** 2))  # the ground bulges over the tunnel
        side = .10 * np.exp(-(((np.abs(x) - .36) / .16) ** 2 + ((z - .22) / .34) ** 2))
        fan = .17 * np.exp(-((x / .62) ** 2 + ((z - .78) / .42) ** 2))
        path = np.exp(-(x / .17) ** 2) * smoothstep(.0, .1, z) * smoothstep(1.35, .5, z)  # trodden by the tortoise
        lumps = (noise(np.stack([x * 9, z * 9, x * 0], -1).reshape(-1, 3), 1, 3).reshape(np.shape(x)) - .5) * .06
        h = np.where(z < 0, roof, np.maximum(roof * smoothstep(R * 1.0, R * 1.45, np.abs(x)), 0)) + side + .035 * np.exp(-((x / .75) ** 4 + ((z - .5) / .8) ** 4)) + fan * (1 - .45 * path)
        return h + lumps * np.clip(h, 0, .15) / .15

    def sand(c):
        x, z = c.P[:, 0] / 100, 1.6 - c.P[:, 1] / 100
        n, fine = noise(c.P + 3, .11, 4), noise(c.P + 9, 1.3, 2)
        col = mix('#a7a297', '#cbc7be', np.clip(.1 + .9 * n, 0, 1)) * (.92 + .15 * fine)[:, None]  # damp sand from below, a little darker
        path = np.exp(-(x / .16) ** 2) * smoothstep(-.1, .2, z) * smoothstep(1.3, .6, z)
        col = col * (1 - .20 * path * (.5 + .5 * np.cos(z * 60 + 9 * np.abs(x))))[:, None]  # scrapes of the claws and the shell
        litter = smoothstep(.66, .72, noise(c.P * [1, .6, 1] + 40, .9, 2)) * smoothstep(.65, 1.1, np.hypot(x, z - .1))
        col = mix(col, '#5d482e', litter * .8)
        hole = smoothstep(.20, .02, z) * smoothstep(R * 1.1, R * .75, np.abs(x)) * (z > .009) * .92
        c.rgb = mix(col, '#0b0806', hole)

    t = p.tile('sand', W, W, 760)
    n = 90  # the edge of the dug sand thins out into the ground
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    r = 96 + 26 * np.sin(a) * -1 + 22 * noise(np.stack([np.cos(a) * 3, np.sin(a) * 3, a * 0], 1) + 5, 1, 3)
    rings = np.stack([np.stack([np.cos(a) * r * k, 160 - 8 + np.sin(a) * r * k, a * 0], 1) for k in np.linspace(0, 1, 40)])
    t.add(np.concatenate([rings, rings[:, :1]], 1), sand)
    for i in range(700):  # loose grains beyond it
        b = p.rng.uniform(0, 2 * np.pi)
        far = np.interp(b, a, r) * p.rng.uniform(.98, 1.22)
        t.ball((np.cos(b) * far, 152 + np.sin(b) * far), p.rng.uniform(.4, 1.5), sand)

    m = 37
    s = np.linspace(-1, 1, m)
    s = np.sign(s) * np.abs(s) ** 1.5 * 1.5  # finer round the mouth
    z, x = np.meshgrid(s, s, indexing='ij')
    P = np.stack([x, land(x, z) + .012, z], -1)
    p._grid(store := [], P, np.stack([x / 3.2 + .5, .5 - z / 3.2], -1), None, np.ones(P.shape[:2]), UP)
    p.green.append((t, *store[0]))
    # the mouth: a dark half-moon under a ragged lip of sand
    dark = p.tile('dark', 40, 20, 160, True)

    def black(c):
        d = np.hypot(c.P[:, 0] / 20, c.P[:, 1] / 20) + .10 * (noise(c.P, .5, 2) - .5)
        c.rgb = mix(mix('#060404', '#1b130c', smoothstep(.4, .85, d)), '#8d8069', smoothstep(.88, .97, d))
    dark.fill(black)
    k = np.linspace(0, np.pi, 13)
    Q = np.stack([np.stack([np.cos(k) * R * 1.14 * f, np.sin(k) * .20 * f + .004, np.full(13, back)], 1) for f, back in ((1.0, .016), (.5, .013), (.01, .010))])
    U = np.stack([np.cos(k) * f * .49 + .5 for f in (1, .5, .01)]), np.stack([np.sin(k) * f * .98 + .01 for f in (1, .5, .01)])
    p._grid(store := [], Q, np.stack(U, -1), None, np.ones(Q.shape[:2]), np.array([0, 0, 1.]))
    p.green.append((dark, *store[0]))
    root = plain('#4c3a28', '#8a7355', 3)
    twig = p.tile('twig', 4, 22, 48)
    twig.stem([(0, 0), (.5, 8), (-.4, 15), (.2, 22)], [.35, .25, .1], root, 18)
    for i in range(7):
        b = np.radians(35 + i * 18 + p.rng.uniform(-6, 6))
        p.card([np.cos(b) * R * 1.1, np.sin(b) * .20 + .01, .022], [p.rng.uniform(-.4, .4), -.8, .5], twig, p.rng.uniform(.35, .7), [0, .3, 1], .2)
    p.save()


def powderpuff_lichen():
    p = Plant('powderpuff_lichen', seed=17)
    rng = p.rng

    def lace(c):  # countless fine forks: light tips over dark gaps
        _, e, cell = voronoi(np.stack([c.P[:, 0], c.P[:, 1], c.P[:, 0] * 0], 1), 3.2)
        n = noise(c.P + 5, .5, 3)
        tip = smoothstep(.05, .42, e)
        c.rgb = mix('#5d6457', mix('#b9c3ae', '#e3e8d6', np.clip(.6 * cell + .6 * n - .1, 0, 1)), tip)
        c.height = tip * .12
    ball = p.tile('ball', 11, 9, 320, True)
    ball.fill(lace)
    fringe = p.tile('fringe', 10, 10, 300)  # the same forks seen against the light, for a ragged rim
    pale = plain('#a7b29b', '#dfe5d2', 2)
    for i in range(150):
        a, r0 = rng.uniform(0, 2 * np.pi), rng.uniform(2.2, 3.7)
        q = np.array([np.cos(a), np.sin(a)])
        foot, end = q * r0 + [0, 5], q * rng.uniform(4.1, 4.95) + [0, 5]
        fringe.stem([(*foot, 0), (*end, 0)], [.13, .07], pale, 5)
        for s in (-1, 1):
            d = np.radians(np.degrees(a) + s * 38)
            fringe.stem([(*((foot + end) / 2), 0), (*((foot + end) / 2 + np.array([np.cos(d), np.sin(d)]) * .7), 0)], [.09, .05], pale, 4)
    fringe.stem([(-3.4, 5), (3.4, 5)], [3.4, 3.5, 3.4], lace, 14)
    n = 15
    for i in range(n):
        yaw, far = i * 137.5 + rng.uniform(-20, 20), .40 * ((i + .3) / n) ** .5 * rng.uniform(.75, 1.15)
        r = rng.uniform(.030, .062) * (1.15 - .5 * far)
        at = way(yaw) * far
        rows = [(0, r * .75), (r * .45, r * 1.02), (r * .95, r * .92), (r * 1.35, r * .55), (r * 1.52, 1e-4)]
        p.round(at - UP * .004, UP + rng.normal(0, .12, 3), rows, ball, 8, rng.uniform(.86, 1), 2)
        for k in range(2):
            side = way(yaw + 90 * k)
            p.card(at - UP * .012 * r / .05, UP, fringe, r * 24, side, back=.12, puff=UP, soft=.8)
    p.save()


{'gopher_burrow': gopher_burrow, 'powderpuff_lichen': powderpuff_lichen}[sys.argv[1]]()
