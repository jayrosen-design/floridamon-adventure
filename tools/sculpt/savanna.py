"""Plants of the wet longleaf savannas of the Florida panhandle that Floridamon does not have, made with its plant kit.
Usage: savanna.py yellow_pitcher_plant|hatpins|meadow_beauty|orange_milkwort|longleaf_seedling|cavity_pine|titi      writes out/<id>.glb
Shapes and sizes follow the floras: Sarracenia flava with the red throat it often has in this region, Eriocaulon decangulare, Rhexia alifanus,
Polygala lutea, Pinus palustris in its grass stage, and Cyrilla racemiflora."""
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(Path(os.environ.get('FLORIDAMON', HERE.parents[2] / 'floridamon')) / 'modelling/flora'))
import grow as kit  # noqa: E402
from grow import *  # noqa: E402,F403

kit.OUT = HERE / 'out'


def sheet(p, P, tile, toward, shade=1.0, x=None, y=None):
    """A surface through a net of points, wearing a filled tile."""
    n, m = P.shape[:2]
    x = np.linspace(0, 1, m)[None] if x is None else x
    y = np.linspace(0, 1, n)[:, None] if y is None else y
    U = np.stack(np.broadcast_arrays(np.broadcast_to(x, (n, m)), y), -1).astype(float)
    p.green.append((tile, *p._made(P, U, None, np.broadcast_to(np.asarray(shade, float), (n, m)), np.broadcast_to(np.asarray(toward, float), P.shape))))


def yellow_pitcher_plant():
    p = Plant('yellow_pitcher_plant', seed=21)
    rng = p.rng
    p.bark(lambda c: setattr(c, 'rgb', mix('#6f8a35', '#a3b152', streaks(c.P, [0, 1, 0], 500, 7, 3))), .018, .2, 64)

    def tube_paint(c):  # up the tube green turns to yellow; fine red veins run up toward the throat
        ribs = np.exp(-((((c.v * 14 + .3 * noise(np.stack([c.v * 9, c.u * 5, c.v * 0], 1), 1, 2)) % 1) - .5) / .10) ** 2)
        col = mix(mix('#5c7d2e', '#a4b346', smoothstep(.1, .6, c.u)), '#ccc956', smoothstep(.55, .95, c.u))
        c.rgb = mix(col, '#8f3a2c', ribs * smoothstep(.4, .95, c.u) * .7)
    tube = p.tile('tube', 12, 26, 224)
    tube.fill(tube_paint)
    inside = p.tile('inside', 6, 6, 96)
    inside.fill(lambda c: setattr(c, 'rgb', mix('#7a7a2c', '#cfc85a', smoothstep(.2, .8, c.u))))

    def hood_paint(c):  # a red blotch on the narrow neck, veins that spread from it, a yellow lid
        v = (c.v - .5) * 2
        a = np.arctan2(v * (.25 + c.u), c.u + .12)
        veins = np.exp(-((((a * 4.2 + .2 * noise(c.P, .8, 2) + .5) % 1) - .5) / .07) ** 2) * smoothstep(.95, .3, c.u)
        col = mix(mix('#c8cc58', '#dcd86c', noise(c.P, .9, 3)), '#a9b64a', smoothstep(.75, 1, np.abs(v)) * .5)
        c.rgb = mix(col, '#7c1f22', np.maximum(smoothstep(.36, .16, c.u + .10 * np.abs(v)), veins * .7))
    WIDE = lambda u: np.interp(u, [0, .12, .24, .40, .58, .76, .90, 1], [.40, .28, .42, .90, 1.08, .96, .62, .16])  # noqa: E731
    hood = p.tile('hood', 9, 10, 288)
    u_, v_ = np.linspace(0, 1, 60)[:, None], np.linspace(-1, 1, 31)[None]
    hood.add(np.stack(np.broadcast_arrays(v_ * 4.4, u_ * 9.9, 0.), -1), hood_paint)
    sword = p.tile('sword', 1.8, 14, 64)
    sword.leaf((0, 0), 0, 14, 1.7, bladed('#516b30', '#8ea04c', '#8a5a3a', 6, '#a3a06a'), (.5, .7, .95, 1, .9, .62, .05), cup=.2, n=20, m=7)
    old = p.tile('old', 2.6, 3.4, 72)
    old.leaf((0, .03), 0, 3.3, 2.5, lambda c: setattr(c, 'rgb', mix('#93a046', '#c9c469', noise(c.P, 1, 3))), (.5, .85, 1, .98, .82, .5, .06), cup=.1, n=20, m=7)
    shield = p.tile('shield', 2, 3, 48)
    shield.fill(lambda c: setattr(c, 'rgb', mix('#a9b255', '#cfcb78', noise(c.P, 1.2, 3))))

    def pitcher(foot, yaw, tall, lean, face, k, young=False):
        out, base = way(yaw), np.array([foot[0], -.004, foot[1]])
        t = np.r_[0, .15, .35, .55, .74, .90, 1.0]
        line = curve([base, base + UP * tall * .33 + out * lean * tall * .16, base + UP * tall * .70 + out * lean * tall * .55, base + UP * tall + out * lean * tall], 60)
        at = lambda q: np.stack([np.interp(q * 59, range(60), line[:, i]) for i in range(3)], -1)  # noqa: E731
        C, T = at(t), unit(at(np.minimum(t + .02, 1)) - at(np.maximum(t - .02, 0)))
        F = unit(way(face) - T * (T @ way(face))[:, None])
        S = np.cross(T, F)
        R = np.interp(t, [0, .15, .4, .65, .85, 1], [.0045, .0058, .0105, .0180, .0265, .0340]) * k * (.5 if young else 1)
        ph = np.linspace(0, 2 * np.pi, 13)
        cs, sn = np.cos(ph), np.sin(ph)
        rise = (0 if young else .020) * k * ((1 - cs) / 2) ** 1.6  # the back of the mouth stands higher
        P = C[:, None] + F[:, None] * (cs[None] * R[:, None])[..., None] + S[:, None] * (sn[None] * R[:, None])[..., None] + T[:, None] * (smoothstep(.85, 1, t)[:, None] * rise[None])[..., None]
        sheet(p, P, tube, (P - C[:, None]), np.interp(t, [0, .3, 1], [.66, .9, 1])[:, None], ph / (2 * np.pi) * np.ones((1, 1)), t[:, None])
        top, F1, S1, T1, r1 = C[-1], F[-1], S[-1], T[-1], R[-1]
        if young:
            return
        d = np.r_[1, .93, .80]
        Ci, Ri = at(d), np.interp(d, t, R) * np.r_[.97, .9, .85]
        Pi = Ci[:, None] + F1 * (cs[None] * Ri[:, None])[..., None] + S1 * (sn[None] * Ri[:, None])[..., None] + T1 * (np.r_[1, 0, 0][:, None] * rise[None])[..., None]
        sheet(p, Pi, inside, UP, np.r_[1, .55, .14][:, None], None, np.r_[1, .5, 0][:, None])
        # the rolled lip
        o = unit(P[-1] - (top + T1 * (smoothstep(.85, 1, 1.0) * rise)[:, None]))
        sheet(p, np.stack([P[-1], P[-1] + (o * .0065 + T1 * .001) * k, P[-1] + (o * .0070 - T1 * .0045) * k]), shield, UP, 1)
        # the lid stands on a narrow neck and leans over the mouth
        n, m, L = 10, 9, .118 * k
        u, v = np.linspace(0, 1, n), np.linspace(-1, 1, m)
        B = top + T1 * (rise.max() - .006) - F1 * r1 * .93
        mid = curve([B, B + T1 * .26 * L - F1 * .10 * L, B + T1 * .46 * L - F1 * .02 * L, B + T1 * .60 * L + F1 * .28 * L, B + T1 * .58 * L + F1 * .72 * L], 50)
        M = np.stack([np.interp(u * 49, range(50), mid[:, i]) for i in range(3)], -1)
        Tm = unit(np.gradient(M, axis=0))
        side = np.cross(F1, T1)
        nrm = np.cross(side, Tm)
        nrm = -nrm if nrm[0] @ F1 < 0 else nrm
        w = WIDE(u) * .046 * k
        bend = np.interp(u, [0, .15, .35, .6, 1], [.9, 1.1, .1, -.42, -.35])  # the neck is rolled inward, the sides of the lid fall back
        H = M[:, None] + side * (v[None] * w[:, None])[..., None] + nrm[:, None] * (bend[:, None] * v[None] ** 2 * w[:, None] * .6 + .004 * np.sin(v[None] * 7 + u[:, None] * 9) * v[None] ** 2)[..., None]
        sheet(p, H, hood, F1 + T1 * .3, 1)
        g = list(p.green[-1])
        g[2] = unit(g[2] * .5 + UP * .55 + F1 * .2)  # thin and pale: it glows when light falls through
        p.green[-1] = tuple(g)

    for foot, yaw, tall, lean, face, k, young in (
            ((.012, .010), 40, .68, .08, 25, 1.05, False), ((-.036, .012), 290, .60, .12, 320, 1.0, False), ((.034, -.030), 130, .56, .12, 100, .95, False),
            ((-.018, -.042), 215, .50, .15, 205, .9, False), ((.058, .036), 70, .40, .2, 60, .8, False), ((-.062, .048), 325, .36, .2, 355, .75, False), ((-.004, .056), 10, .44, .1, 350, .8, True)):
        pitcher(foot, yaw, tall, lean, face, k, young)
    # the flower of April: its petals have fallen, five yellow-green sepals and the umbrella inside stay till summer
    b = np.array([.004, -.004, .03])
    line = p.limb([b, b + UP * .36, b + UP * .60 + way(350) * .03, b + UP * .645 + way(350) * .055, b + UP * .615 + way(350) * .078], (.0030, .0026, .0024, .0022), 6, 16)
    q, ax = line[-1], unit(way(350) * .3 - UP)
    a, c = around(ax)
    for i in range(5):
        d = np.cos(i * 1.2566) * a + np.sin(i * 1.2566) * c
        p.blade([q, q + d * .018 + ax * .002, q + d * .034 + ax * .014], .028, old, -ax, 4, 3, -.12)
    p.round(q + ax * .008, ax, [(0, .003), (.004, .022), (.012, .019)], shield, 10)
    for i in range(7):
        yaw = i * 137.5 + 30
        ln, q, d = rng.uniform(.14, .26), way(yaw) * rng.uniform(.03, .06), way(yaw, rng.uniform(48, 75))
        p.blade([q - UP * .003, q + d * ln * .5, q + d * ln * .95 + (way(yaw) * .7 - UP * .5) * ln * .2], rng.uniform(.013, .018), sword, UP - way(yaw), 4, 3, .3, (.75, 1, 1))
    p.save()


def rosette(p, tile, n, ln, lift, width, rng, tight=.02):
    for i in range(n):
        yaw = i * 137.5 + rng.uniform(-12, 12)
        q, d, L = way(yaw) * rng.uniform(.2, 1) * tight, way(yaw, rng.uniform(*lift)), rng.uniform(*ln)
        p.blade([q - UP * .003, q + d * L * .5, q + d * L * .85 + (way(yaw) * .6 - UP * .5) * L * .25], width, tile, UP - way(yaw) * .5, 5, 3, .3, (.6, .95, 1))


def hatpins():
    p = Plant('hatpins', seed=31)
    rng = p.rng
    p.bark(lambda c: setattr(c, 'rgb', mix('#8a9a4a', '#b7bd78', streaks(c.P, [0, 1, 0], 500, 7, 3))), .018, .2, 48)
    leaf = p.tile('leaf', 1.6, 18, 64)
    leaf.leaf((0, 0), 0, 18, 1.5, bladed('#5d7a34', '#92aa55', '#a8a25c', 7, '#c4c48e'), (1, .95, .82, .66, .46, .26, .03), cup=.2, n=18, m=5)
    head = p.tile('head', 2, 2, 64)
    head.fill(lambda c: setattr(c, 'rgb', mix('#c9c6b4', '#fbfaf2', smoothstep(.05, .42, voronoi(c.P, 5)[0]) * .4 + .6)))
    rosette(p, leaf, 16, (.12, .24), (28, 68), .013, rng)
    for i in range(7):
        yaw, tall = i * 137.5 + 20, rng.uniform(.42, .78)
        q = way(yaw) * rng.uniform(.005, .035)
        d = way(yaw, rng.uniform(79, 88))
        line = p.limb([q, q + d * tall * .5, q + d * tall + way(yaw + 60) * .012], (.0020, .0017, .0015), 5, 5)
        r = rng.uniform(.0085, .0115)
        p.ball(line[-1] + UP * r * .5, r, head, .82, d, 8)
    p.save()


def meadow_beauty():
    p = Plant('meadow_beauty', seed=37)
    rng = p.rng
    p.bark(lambda c: setattr(c, 'rgb', mix('#6f8f5a', '#9db184', noise(c.P, 60, 2))), .018, .2, 48)
    leaf = p.tile('leaf', 1.6, 5, 64)
    leaf.leaf((0, 0), 0, 5, 1.3, leafy('#5d7f5c', '#8aa67c', '#b3c49a', 3, 2.2), (.3, .8, 1, .92, .7, .36, .02), cup=.2, n=14, m=5)

    def petal_paint(c):
        c.rgb = mix(mix('#c04a92', '#e07ab8', c.u), '#f0a6d2', smoothstep(.2, .7, noise(c.P, 2, 3)) * .4)
    petal = p.tile('petal', 2.4, 2.6, 96)
    petal.leaf((0, .02), 0, 2.5, 2.3, petal_paint, (.18, .55, .86, 1, .98, .80, .35), cup=.12, n=16, m=7)
    gold = p.tile('gold', .5, 1.4, 24)
    gold.fill(lambda c: setattr(c, 'rgb', mix('#d9a81e', '#f4d24a', c.u)))
    urn = p.tile('urn', 1, 1, 24)
    urn.fill(lambda c: setattr(c, 'rgb', mix('#7f9560', '#b0705e', c.u)))
    for i in range(4):  # stiff wands with pairs of leaves pressed upward
        yaw, tall = i * 137.5 + 10, rng.uniform(.52, .80)
        q, d = way(yaw) * rng.uniform(.01, .05), way(yaw, rng.uniform(80, 88))
        line = p.limb([q, q + d * tall * .5, q + d * tall], (.0024, .0020, .0015), 5, 7)
        for k in range(9):
            u, turn_ = .10 + .09 * k, 90 * (k % 2) + yaw
            at = q + d * tall * u
            for s in (0, 180):
                w = way(turn_ + s, 62)
                p.blade([at, at + w * .022, at + w * .046], .012, leaf, -way(turn_ + s) + UP * .4, 3, 3, .2, (.8, 1, 1))
        for k in range(4 if i < 2 else 3):
            u = way(yaw + k * 125, 40)
            at = line[-1] + UP * (.012 * k - .02) + u * .028
            p.limb([line[-1] + UP * (.012 * k - .03), at], (.0011, .0009), 4, 2, False)
            p.ball(at, .0045, urn, 1.3, u, 6)
            ax = unit(way(yaw + k * 125, 35))
            a, c = around(ax)
            for j in range(4):
                e = np.cos(j * 1.571 + k) * a + np.sin(j * 1.571 + k) * c
                p.blade([at + ax * .005, at + ax * .009 + e * .012, at + ax * .008 + e * .026], .024, petal, ax, 4, 3, .1, puff=ax + UP * .4)
            for j in range(4):
                e = np.cos(j * 1.571 + k + .8) * a + np.sin(j * 1.571 + k + .8) * c
                p.blade([at + ax * .006, at + ax * .013 + e * .005, at + ax * .011 + e * .011], .0022, gold, ax, 3, 2)
    p.save()


def orange_milkwort():
    p = Plant('orange_milkwort', seed=43)
    rng = p.rng
    p.bark(lambda c: setattr(c, 'rgb', mix('#7a9440', '#a9b566', noise(c.P, 60, 2))), .018, .2, 48)
    leaf = p.tile('leaf', 1.6, 4, 64)
    leaf.leaf((0, 0), 0, 4, 1.4, leafy('#55793a', '#86a253', '#a9b56e', 3, 1.6), (.3, .62, .86, 1, .92, .6, .05), cup=.2, n=14, m=5)
    bloom = p.tile('bloom', 3, 3, 64)
    bloom.fill(lambda c: setattr(c, 'rgb', mix('#d9620c', '#ffa62a', smoothstep(.05, .5, voronoi(c.P, 3.2)[1]))))
    rosette(p, leaf, 9, (.03, .05), (10, 40), .014, rng, .012)
    for i in range(6):
        yaw, tall = i * 137.5, rng.uniform(.16, .30)
        q, d = way(yaw) * rng.uniform(.004, .02), way(yaw, rng.uniform(66, 86))
        line = p.limb([q, q + d * tall * .5, q + d * tall * .8 + UP * tall * .2], (.0018, .0014, .0011), 5, 5)
        for k in range(5):
            at = line[1] + (line[-1] - line[1]) * k / 5.5
            w = way(k * 137.5, 40)
            p.blade([at, at + w * .014, at + w * .028], .008, leaf, UP, 3, 3, .2)
        p.ball(line[-1] + UP * .008, rng.uniform(.0085, .0115), bloom, 1.25, unit(d + UP), 8)
    p.save()


def needles(p, name, many, ln, wide, fall=.25):
    """A bunch of long needles that leave one point."""
    t, rng = p.tile(name, wide, ln, 288), p.rng
    for k in range(many):
        x = rng.uniform(-1, 1)
        top = ln * rng.uniform(.72, .97) * (1 - .16 * x * x)
        t.stem([(x * wide * .02, 0, k * .01), (x * wide * .20, top * .5, k * .01), (x * wide * .46, top * (1 - fall * x * x * .3), k * .01)], [.10, .11, .09, .04],
               lambda c: setattr(c, 'rgb', mix(mix('#33551f', '#6f9a3c', .25 + .75 * c.seed), '#a3bd62', smoothstep(.55, 1, c.u) * .4)), 14)
    return t


def longleaf_seedling():
    """The grass stage: for years nothing but needles above the ground, with the bud safe from fire in their middle."""
    p = Plant('longleaf_seedling', seed=47)
    rng = p.rng
    p.bark(furrowed('#4a3a2c', '#7c6550', '#a08a70', 30, .1, .004), .1, .2, 64)
    bunch = needles(p, 'bunch', 44, 38, 17)
    white = p.tile('white', 1, 3, 32)
    white.fill(lambda c: setattr(c, 'rgb', mix('#b9b3a2', '#efece0', noise(c.P * [1, .3, 1], 4, 2))))
    for i in range(30):
        f = (i + .5) / 30
        yaw = i * 137.5
        d = way(yaw, 84 - 72 * f + rng.normal(0, 4))
        p.card(way(yaw) * .012 + UP * .02, d, bunch, rng.uniform(.82, 1.05), UP - way(yaw) * .2 if f > .3 else -way(yaw), .22 + .35 * f, .1, 5, 2, .62 + .38 * (1 - f), puff=UP + way(yaw) * .6, soft=.7)
    p.limb([(0, -.02, 0), (0, .03, 0)], (.016, .014), 7, 2, False)
    p.round((0, .02, 0), UP, [(0, .011), (.05, .010), (.09, .006), (.105, .001)], white, 8)
    p.save()


def cavity_pine():
    """Floridamon's longleaf pine as a home of red-cockaded woodpeckers: a hole below the crown, the white resin they keep flowing round it, and the white ring of
    paint that marks such trees in this forest."""
    world = {}
    exec(Path(kit.__file__).with_name('longleaf_pine.py').read_text().replace('p.save()', ''), world)  # the same tree, before it is written
    p, HOLE = world['p'], 11.2
    p.id, rng = 'cavity_pine', p.rng
    middle = lambda y: np.array([np.interp(y, [0, 2, 5, 8, 9.5, 11, 12.5], [0, .022, .085, .121, .082, .037, -.008]), y, np.interp(y, [0, 2, 5, 8, 9.5, 11, 12.5], [0, .016, .035, .055, .073, .093, .112])])  # noqa: E731
    resin = p.tile('resin', 210, 620, 288)  # the lowest 24 of its height are the ring: one piece with the resin, so that packing cannot lose it
    pale = lambda c: setattr(c, 'rgb', mix(mix('#cfc8b4', '#f4f1e6', c.seed), '#d8b98a', smoothstep(.6, .8, noise(c.P * [1, .2, 1], .3, 2)) * .5))  # noqa: E731
    for k in range(150):
        far = rng.normal(0, 1)
        x, top = np.clip(far * 30, -100, 100), 620 - 150 + rng.uniform(-60, 70) - abs(far) * 30
        ln = rng.uniform(60, 330) * np.exp(-abs(far) * .35)
        resin.stem([(x, top, k * .01), (x + rng.normal(0, 2), top - ln * .5, k * .01), (x + rng.normal(0, 4), max(top - ln, 64), k * .01)], [rng.uniform(1.4, 3.4), rng.uniform(1.0, 2.6), .5], pale, 16)
    resin.stem([(-108, 12, 0), (108, 12, 0)], [12, 12], lambda c: setattr(c, 'rgb', mix('#d9d8d0', '#f6f5ef', noise(c.P, .3, 3))), 16)
    door = p.tile('door', 30, 30, 96)
    door.ball((15 - 15, 15), 13, lambda c: setattr(c, 'rgb', mix('#b98a5c', '#e6ddc6', noise(c.P, .4, 3))), 1.15)
    door.ball((0, 15, 14), 4.6, lambda c: setattr(c, 'rgb', mix('#0d0806', '#1d120c', noise(c.P, .4, 2))), 1.1)
    th = np.linspace(-np.pi, np.pi, 17)
    ring = lambda y, r: middle(y) + np.stack([np.cos(th) * r, th * 0, np.sin(th) * r], 1)  # noqa: E731
    at = [1.45, 1.67, 1.69, *np.linspace(HOLE - 4.1, HOLE + 1.5, 9)]
    P = np.stack([ring(y, .39 if y < 2 else .343) for y in at])
    sheet(p, P, resin, P - np.stack([middle(y) for y in at])[:, None], y=np.array([0, 24, 40, *np.linspace(60, 620, 9)])[:, None] / 620)
    q = middle(HOLE) + [.352, 0, 0]
    p.blade([q - UP * .15, q + UP * .15], .30, door, np.array([1., 0, 0]), 2, 2)
    p.save()


def titi():
    """A crooked shrub at the edge of the cypress; in late May its white tassels hang below the new leaves."""
    p = Plant('titi', seed=59)
    rng = p.rng
    p.bark(furrowed('#54463a', '#8a7866', '#b5a591', 18, .3, .006, '#8e9684', .3), .8, 1.6, 256)
    green = leafy('#3a6428', '#74a044', '#b4c67c', 7, 1.3, '#6b8a48', .3, None, .04)
    twig = plain('#7a6550', '#a08a70')
    spray = p.tile('spray', 46, 52, 640)
    main = curve([(0, 0), (1.5, 16), (-1, 30), (0, 42)], 30)
    spray.stem(main, [.45, .32, .2], twig, 18)
    for k in range(34):
        i = 5 + int(k * .72)
        spray.leaf((*main[min(i, 29)], rng.uniform(1, 5)), (1 if k % 2 else -1) * rng.uniform(18, 74), rng.uniform(6.5, 9.5), rng.uniform(1.7, 2.3), green, (.12, .5, .8, 1, .98, .74, .2), 0, .25, rng.uniform(-.1, .2), .1, roll=rng.uniform(-40, 40), n=11, m=5)
    for k in range(9):  # last year's wood ends in a whorl of tassels
        a = (k - 4) * 17 + rng.uniform(-5, 5)
        r = np.radians(a)
        ln = rng.uniform(9, 14)
        s = main[8] if k % 2 else main[12]
        tip = s + np.array([np.sin(r) * ln * 1.15, np.cos(r) * ln * .35 - ln * .55])
        path = curve([s, s + np.array([np.sin(r) * ln * .6, np.cos(r) * ln * .25]), tip], 26)
        spray.stem([(*q, 7) for q in path], [.12, .08], plain('#c9cda0', '#e0e2c0'), 14)
        for i in range(3, 26):
            for s_ in (-1, 0, 1):
                spray.ball((path[i][0] + s_ * .42 + rng.normal(0, .1), path[i][1] + rng.normal(0, .15), 7.4), rng.uniform(.26, .40) * (1.05 - .5 * i / 26), plain('#e9e6d4', '#ffffff', 1.5))
    P, D, stems = [], [], []
    for k in range(5):
        yaw, lift, ln = k * 74 + rng.uniform(-14, 14), rng.uniform(58, 84), rng.uniform(2.3, 3.3)
        d, line = way(yaw, lift), [way(yaw) * rng.uniform(.04, .16) - UP * .1]
        for j in range(5):
            d = unit(d + rng.normal(0, .22, 3) + UP * .06)
            line.append(line[-1] + d * ln * .2)
        axis = curve(np.array(line), 20)
        own = np.array([axis[8 + j] + way(j * 137.5 + yaw, rng.uniform(-10, 50)) * rng.uniform(.15, .6) for j in range(0, 12, 2)])
        i = rng.integers(0, len(own), 90 * len(own))
        cloud = own[i] + unit(rng.normal(0, 1, (len(i), 3))) * rng.uniform(0, 1, (len(i), 1)) ** .4 * [.40, .42, .40]
        tree = grow(cloud, np.array(line), .22, 2.2, .34, (0, .12, 0), rng, .34)
        tree.thick(rng.uniform(.030, .052), .010)
        tree.draw(p, .009, every=2)
        e = tree.ends(2)
        P.append(e[0])
        D.append(e[1])
    P, D = np.concatenate(P), np.concatenate(D)
    p.foliage(P, D, spray, (.95, 1.35), np.array([0, P[:, 1].max() * .55, 0]), np.array([np.ptp(P[:, 0]) / 2, P[:, 1].max() * .5, np.ptp(P[:, 2]) / 2]), 3, .35, .4, .1, .20, .3, .5, 2, .04)
    print('titi', len(P), 'leafy ends', P[:, 1].max().round(2), 'm')
    p.save()


for name in sys.argv[1:]:
    globals()[name]()
