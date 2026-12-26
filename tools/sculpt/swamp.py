"""Plants of an old cypress strand that Floridamon does not have yet, made with its plant kit.
Usage: swamp.py old_cypress|pond_cypress|cypress_knees|water_lettuce|fire_flag      writes out/<id>.glb
Shapes and sizes follow the University of Florida plant pages (IFAS): bald cypress, Taxodium distichum, pond cypress, Taxodium ascendens, water lettuce, Pistia stratiotes, and fire flag, Thalia geniculata.
The old cypress is one of the giants of Corkscrew: a fluted foot three metres across, a bare column, a crown that storms have broken flat, and gardens of airplants, ferns and moss."""
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(Path(os.environ.get('FLORIDAMON', HERE.parents[2] / 'floridamon')) / 'modelling/flora'))
import grow as kit  # noqa: E402
from grow import *  # noqa: E402,F403

kit.OUT = HERE / 'out'


def strips(c):  # long fibrous strips, ash grey outside, red-brown between them, with pale lichens and green algae
    q = c.P + np.stack([noise(c.P + s, 5, 3) - .5 for s in (0, 9, 19)], 1) * [.05, .05, .05]
    a, b = streaks(q, [0, 1, 0], 26, 14, 3), streaks(q + 3, [0, 1, 0], 75, 12, 3)
    _, e, _ = voronoi(q * [1, .09, 1], 24)
    gap = np.maximum(smoothstep(.16, .02, e) * .8, smoothstep(.40, .28, a))
    col = mix(mix('#6c6660', '#a7a299', .35 * a + .65 * b), mix('#4d3b2f', '#76604f', b), gap * .8)
    col = mix(col, '#b6bbac', smoothstep(.60, .70, noise(c.P + 31, 4, 4)) * .55 * (1 - gap))
    c.rgb = mix(col, '#6f7a4c', smoothstep(.55, .75, noise(c.P + 5, 2.6, 3)) * .4)
    c.height = (1 - gap) * .012 + b * .005


def cypress_spray(p, px):
    """One branch end of a bald cypress: every small twig is a feather of flat needles."""
    rng = p.rng
    twig, needle = plain('#6b4a34', '#94704f'), leafy('#3a5a26', '#73904a', '#97aa62', 0, much=.4)
    spray = p.tile('spray', 74, 78, px)

    def feather(x, y, z, deg, ln):
        n, sag, line = int(ln / .34), rng.normal(0, 14), [np.array([x, y])]
        for i in range(6):
            b = np.radians(deg + sag * i / 5)
            line.append(line[-1] + np.array([np.sin(b), np.cos(b)]) * ln / 6)
        line = np.array(line)
        spray.stem([(*q, z + .1) for q in line[::2]], [.10, .06], plain('#7c8a4a'), 7)
        for i in range(n):
            t, s = .06 + .94 * i / n, 1 if i % 2 else -1
            q = [np.interp(t * 6, range(7), line[:, k]) for k in (0, 1)]
            spray.leaf((*q, z), deg + sag * t + s * (62 - 22 * t), (1.9 - .9 * t ** 3) * rng.uniform(.85, 1.1), .56, needle, (.6, 1, 1, .8, .15), 0, 0, .1 * s, n=4, m=3)
    main = curve([(0, 0), (2, 26), (-1, 52), (1, 70)], 40)
    spray.stem(main, [.6, .4, .22], twig, 24)
    for i in range(3, 39, 3):
        s = 1 if i % 2 else -1
        ln, deg = 30 * (1 - (i / 42) ** 1.7) + 7, s * rng.uniform(48, 66)
        a, z = np.radians(deg), rng.uniform(-3, 3)
        tip = main[i] + ln * np.array([np.sin(a), np.cos(a) * .75])
        spray.stem([(*main[i], 0), (*(main[i] * .5 + tip * .5 + [0, 1]), z), (*tip, z)], [.24, .17, .1], twig, 12)
        n = max(3, int(ln / 2.3))
        for k in range(n):
            t = .12 + .88 * k / n
            feather(*(main[i] + (tip - main[i]) * t + [0, np.sin(np.pi * t)]), z * t + rng.uniform(0, 1), deg + (1 if k % 2 else -1) * rng.uniform(38, 62) * (1.05 - .5 * t), rng.uniform(7.5, 11.5) * (1 - .25 * t))
        feather(*tip, z + 1, deg, 9)
    for k in range(3):
        feather(1, 68, 1, (-34, 2, 36)[k], 9)
    return spray


def moss_tile(p, px):
    rng, moss = p.rng, p.tile('moss', 34, 100, px)
    grey = plain('#7f8a78', '#aab49e', 1.2)
    for k in range(130):  # hanks that start from a few points and fray out below
        hank, x, top = (0, -4, 4.5)[k % 3], rng.normal(0, 2.8), (99, 91, 86)[k % 3]
        y = np.linspace(top, top - rng.uniform(.25, 1) * (top - 2) * np.exp(-(x / 6) ** 2) * (1, .7, .55)[k % 3], 8)
        moss.stem(np.stack([hank * np.linspace(.3, 1, 8) + x * np.linspace(.05, 1, 8) ** .6 + np.cumsum(rng.normal(0, .6, 8)), y, np.full(8, rng.uniform(0, 3))], 1), [.18, .22, .19, .10], grey, 26)
    return moss


def fern_tile(p, name, px, dark, light, n=9, ln=30, cut=13):
    """A tuft of fern fronds, each cut into narrow leaflets."""
    rng, t = p.rng, p.tile(name, ln * 1.9, ln * 1.12, px)
    paint = leafy(dark, light, '#a5b36c', 0, much=.3)
    for k in range(n):
        lean = (k - (n - 1) / 2) / n * 150 + rng.uniform(-8, 8)
        size = ln * rng.uniform(.72, 1) * (1 - abs(lean) / 400)
        a = np.radians(lean * np.array([.35, .6, .9, 1.15, 1.35]))
        P = np.vstack([[0, 0], np.cumsum(np.stack([np.sin(a), np.cos(a)], 1) * size / 5, 0)])
        C = curve(P, 40)
        z = rng.uniform(0, 4)
        t.stem([(*q, z) for q in C[::6]], [.22, .1], plain('#66592f', '#7d8344'), 14)
        for i in range(cut):
            u = .2 + .78 * i / cut
            q, d = C[int(u * 39)], C[min(39, int(u * 39) + 1)] - C[int(u * 39) - 1]
            deg = np.degrees(np.arctan2(*d))
            for s in (-1, 1):
                t.leaf((*q, z + .1 * i), deg + s * (72 - 30 * u), size * .24 * np.sin(np.pi * (.15 + .8 * u)) ** .8, size * .062, paint, (.8, 1, .95, .7, .1), s * 9, .1, roll=rng.uniform(-25, 25), n=6, m=3)
    return t


def air_tile(p, px, bloom):
    """An airplant seen from the side: stiff silver leaves out of one heart, some with the red and yellow spike."""
    rng, t = p.rng, p.tile('bloom' if bloom else 'air', 62, 54, px)
    for k in range(38):
        lean = (k * 137.5 % 190) - 95
        leaf = plain(*(('#566a68', '#8b9f9b') if k % 3 else ('#44564f', '#72857c')), .6)
        t.leaf((rng.uniform(-1.6, 1.6), 8 + rng.uniform(-2, 2) - abs(lean) * .02, 6 - abs(lean) * .04), lean, rng.uniform(25, 37) * (1 - abs(lean) / 420), rng.uniform(1.9, 2.7), leaf, (1.5, 1, .8, .6, .4, .2, .03), lean * .45 + rng.uniform(-12, 12), .5, roll=rng.uniform(-30, 30), n=12, m=3)
    if bloom:
        red, gold = plain('#a32631', '#c64236'), plain('#c79a3c', '#d9ba54')
        t.stem([(0, 10, 9), (1, 26, 9), (0, 40, 9)], [.5, .4, .3], plain('#8c7d58', '#a94b3a'))
        for x, deg, ln in ((0, 4, 14), (0, -38, 12), (.5, 42, 12), (0, -66, 9), (.5, 70, 9)):
            t.leaf((x, 37 - abs(deg) * .12, 10), deg, ln, 2.6, red if deg < 50 else gold, (.6, 1, 1, .9, .7, .1), 0, .3, n=9, m=5)
            t.leaf((x, 38 - abs(deg) * .12, 11), deg, ln * .7, 1.0, gold, (.6, 1, .8, .2), 0, .3, n=7, m=3)
    return t


def knee(p, q, h, w, k, sides=9):
    """One knee: a blunt cone of root, wider and folded at the foot, with a rounded head."""
    rng = p.rng
    lean = way(rng.uniform(0, 360)) * h * rng.uniform(0, .22)
    p.limb([q + lean * t ** 1.6 + UP * (h * t - .08 * (t == 0)) for t in (0, .13, .32, .56, .78, .90, .965, 1)], w * np.array([1.9, 1.36, 1.08, .98, .93, .80, .52, .04]), sides, 8, smooth=False,
           flare=lambda t, y, k=k: 1 + .16 * np.sin(3 * t + k) + .09 * np.sin(5 * t + 2 * k) + .07 * np.sin(2 * t + 9 * y))


def old_cypress():
    p = Plant('old_cypress', seed=41)
    rng = p.rng
    p.bark(strips, 1.0, 2.0, 512)
    spray, moss = cypress_spray(p, 760), moss_tile(p, 230)
    fern, air, bloom = fern_tile(p, 'fern', 300, '#355423', '#6f8f3e'), air_tile(p, 230, False), air_tile(p, 230, True)
    H = 28.0
    line = [(0, -.15, 0), (.06, 4, .05), (-.16, H * .36, .10), (.22, H * .62, -.12), (.05, H * .82, .15), (.5, H * .93, -.1)]
    axis = curve(line, 60)
    # a few heavy limbs, each with its own flat table of leaves; the top is gone
    heads = []
    for k in range(17):
        y, a = H * (.46 + .51 * (k / 16) ** .8), k * 137.5 + rng.uniform(-22, 22)
        far = np.interp(y / H, [.46, .65, .85, .97], [4.4, 7.4, 7.6, 3.6]) * rng.uniform(.8, 1.1)
        for j in range(5):
            t = np.interp(j, [0, 4], [.42, 1.05])
            heads.append([np.interp(y, axis[:, 1], axis[:, 0]), y + .9 * t + rng.normal(0, .35), 0] + way(a + rng.normal(0, 15)) * far * t)
    heads = np.array(heads)
    i = rng.integers(0, len(heads), 3600)
    cloud = heads[i] + unit(rng.normal(0, 1, (3600, 3))) * rng.uniform(0, 1, (3600, 1)) ** .4 * [1.6, .5, 1.6] * rng.uniform(.75, 1.2, (len(heads), 1))[i]
    tree = grow(cloud, line, .40, 5.2, .56, (0, -.02, 0), rng, .30)
    tree.thick(.62, .024)

    def foot(t, y):  # deep flutes between rounded ridges, that run up the trunk and fade above five metres
        y = np.maximum(y, 0)
        ridge = (np.abs(np.sin(4 * t + .5 + .12 * y)) - .60) * (1 + .4 * np.sin(2 * t + 1)) + .20 * np.sin(3 * t + 2) + .08 * np.sin(17 * t)
        return 1 + np.exp(-(y / .9) ** 1.1) * (.62 + .70 * ridge) + np.exp(-(y / 5.2) ** 1.5) * (.52 + .62 * ridge) + .10 * ridge
    limbs = tree.limbs()
    for ln in limbs:
        r = tree.r[ln].copy()
        if ln[0] == 0:
            C = curve(tree.P[ln], 400)
            r = np.interp(np.linspace(0, 1, 400), np.linspace(0, 1, len(r)), r)
            pick = np.r_[[np.argmin(abs(C[:, 1] - v)) for v in np.r_[np.linspace(0, 1.1, 6), np.linspace(1.6, 5.6, 7)]], np.arange(np.argmin(abs(C[:, 1] - 7)), 400, 18)]
            pick[0] = 0
            p.limb(C[pick], r[pick], 44, len(pick), smooth=False, flare=foot)
            trunk, girth = C, r
            continue
        r[0] = r[min(1, len(r) - 1)]
        keep = r >= .034
        if keep.sum() > 1:
            ln, r = np.array(ln)[keep], r[keep]
            pick = sorted({*range(0, len(ln), 3), len(ln) - 1})
            p.limb(tree.P[ln[pick]], r[pick], n=max(3, int(len(pick) * 1.6)))
    for a, y, ln in ((40, H * .44, 1.3), (200, H * .56, 1.9), (300, H * .37, .8)):  # stubs of limbs that storms took
        q = np.array([np.interp(y, trunk[:, 1], trunk[:, 0]), y, np.interp(y, trunk[:, 1], trunk[:, 2])])
        p.limb([q, q + way(a, 25) * ln * .6, q + way(a, 40) * ln], (.17, .13, .09, .004), 8, 6)
    for k in range(15):
        knee(p, way(k * 137.5 + rng.uniform(-25, 25)) * rng.uniform(2.1, 4.2), rng.uniform(.18, .55) * (2 if k % 4 == 0 else 1), rng.uniform(.08, .16), k)

    P, D, _ = tree.ends(2)
    middle, reach = np.array([0, H * .74, 0]), np.array([8.4, H * .26, 8.4])
    for q, d in zip(P, D):
        away = unit((q - middle) / reach)
        deep = np.clip(np.linalg.norm((q - middle) / reach), 0, 1)
        flat = unit((d * .8 + away * .6 + rng.normal(0, .35, 3)) * [1, .35, 1] + [0, rng.uniform(-.12, .22), 0])
        light, puff, first = .5 + .5 * deep, away + UP * .5, rng.uniform(-25, 25)
        lie = unit(np.cross(flat, UP))
        size = rng.uniform(1.5, 2.2)
        p.card(q - flat * .25, flat, spray, size, turn(UP, flat, first), .16, .12, 2, 3, light, puff, .5)
        p.card(q - flat * .25, unit(flat + lie * rng.uniform(-.5, .5) - UP * .1), spray, size * .9, turn(UP, flat, first + rng.choice([-1, 1]) * rng.uniform(55, 80)), .16, 0, 2, 2, light, puff, .5)
        p.card(q, unit(flat * .6 - lie * rng.uniform(-1, 1) - UP * rng.uniform(.1, .7)), spray, size * .72, turn(UP, flat, rng.uniform(-60, 60)), .2, .10, 2, 3, light, puff, .5)
    for i in rng.permutation(len(P))[:150]:  # long beards of moss under the crown
        ln = rng.uniform(1.4, 3.6)
        for a in (0, 90):
            p.card(P[i] - UP * (ln - .1), (rng.normal(0, .02), 1, rng.normal(0, .02)), moss, ln, way(a + i * 40), n=2)
    big = [(tree.P[j], unit(tree.P[j] - tree.P[tree.parent[j]]), tree.r[j]) for j in range(1, len(tree.P)) if .05 < tree.r[j] < .4 and tree.P[j][1] > H * .3]
    for j in rng.permutation(len(big))[:150]:  # ferns and airplants in rows on top of the limbs
        q, d, r = big[j]
        tile = (fern, fern, air, fern, bloom)[j % 5]
        up = unit(UP + rng.normal(0, .25, 3))
        for a in (0, 90):
            p.card(q + UP * r * .7, up, tile, rng.uniform(.9, 1.5) * (1 if tile is fern else 1.3), turn(unit(np.cross(d, UP) + .01), UP, a + rng.uniform(-20, 20)), n=2)
    for k in range(110):  # airplants on the trunk
        y, a = H * .8 * rng.uniform(.07, 1) ** 1.2, rng.uniform(0, 360)
        m = np.argmin(abs(trunk[:, 1] - y))
        out = way(a)
        q = trunk[m] + out * girth[m] * foot(np.radians(a), y) * .98
        tile, size = (air, air, fern, air, bloom)[k % 5], rng.uniform(1.0, 2.0)
        for s in (-35, 40):
            p.card(q, unit(out * .8 + UP * .7), tile, size, turn(np.cross(out, UP), unit(out * .8 + UP * .7), s + 90), n=2)
    print('old cypress', len(P), 'leafy ends', 'foot', (girth[0] * foot(np.linspace(0, 6.28, 40), 0.)).round(2).min(), (girth[0] * foot(np.linspace(0, 6.28, 40), 0.)).round(2).max(),
          'girth', [(y, round(float(np.mean(np.interp(y, trunk[:, 1], girth) * foot(np.linspace(0, 6.28, 60), y))), 2)) for y in (0, 1, 2, 3, 5, 8, 12)])
    p.save()


def pond_cypress():
    """The slim pale poles that stand close together on the poorer ground round the strand, with their needles pressed to upright twigs."""
    p = Plant('pond_cypress', seed=67)
    rng = p.rng
    p.bark(strips, .8, 2.0, 384)
    spray, moss, air = p.tile('spray', 58, 74, 640), moss_tile(p, 160), air_tile(p, 200, False)
    green, twig = plain('#4d7034', '#86a457', 1.4), plain('#7d5f45', '#9a7a58')
    main = curve([(0, 0), (1, 24), (-1, 48), (0, 62)], 40)
    spray.stem(main, [.5, .35, .2], twig, 24)
    for i in range(2, 40, 2):  # threads of needles that stand up from the twig
        for s in (-1, 1):
            deg, ln, z = s * rng.uniform(22, 50), rng.uniform(13, 24) * (1 - i / 80), rng.uniform(-2, 3)
            a = np.radians(np.linspace(deg, deg * .35, 6))
            P = main[i] + np.vstack([[0, 0], np.cumsum(np.stack([np.sin(a), np.cos(a)], 1) * ln / 6, 0)])
            spray.stem([(*q, z) for q in P], [.42, .5, .42, .16], green, 14)
            for k in (2, 4):
                for t in (-1, 1):
                    b = np.radians(np.degrees(a[k]) + t * 32)
                    spray.stem([(*P[k], z), (*(P[k] + ln * .32 * np.array([np.sin(b), np.cos(b)])), z + .3)], [.38, .36, .14], green, 6)
    H = 21.0
    line = [(0, -.12, 0), (.03, 4, -.03), (-.08, H * .4, .06), (.10, H * .75, -.05), (.0, H * .985, .05)]
    axis = curve(line, 60)
    heads = []
    for k in range(24):
        y = H * (.52 + .47 * (k / 23) ** .9)
        heads.append([np.interp(y, axis[:, 1], axis[:, 0]), y + .5, 0] + way(k * 137.5 + rng.uniform(-30, 30)) * np.interp(y / H, [.52, .75, .92, 1], [1.4, 2.1, 1.5, .3]) * rng.uniform(.5, 1.1))
    heads = np.array(heads)
    i = rng.integers(0, len(heads), 900)
    tree = grow(heads[i] + rng.normal(0, .36, (900, 3)), line, .34, 4, .5, (0, .05, 0), rng, .28)
    tree.thick(.19, .014)
    for ln in tree.limbs():
        r = tree.r[ln].copy()
        if ln[0] == 0:
            pick = sorted({0, 1, 2, 3, 5, 8, *range(12, len(ln), 5), len(ln) - 1})
            p.limb(tree.P[np.array(ln)[pick]], r[pick], 14, len(pick), smooth=False, flare=lambda t, y: 1 + np.exp(-(np.maximum(y, 0) / 1.1) ** 1.2) * (1.15 + .45 * np.sin(5 * t + 1)))
            trunk, girth = tree.P[ln], r
            continue
        r[0] = r[min(1, len(r) - 1)]
        keep = r >= .018
        if keep.sum() > 1:
            ln, r = np.array(ln)[keep], r[keep]
            pick = sorted({*range(0, len(ln), 3), len(ln) - 1})
            p.limb(tree.P[ln[pick]], r[pick], 5, n=max(3, len(pick)))
    P, D, _ = tree.ends(2)
    middle, reach = np.array([0, H * .78, 0]), np.array([2.6, H * .24, 2.6])
    p.foliage(P, D, spray, (1.5, 2.3), middle, reach, 3, .35, .4, .45, .08, .5, .5, 2, .04)
    for i in rng.permutation(len(P))[:26]:
        ln = rng.uniform(.8, 1.9)
        for a in (0, 90):
            p.card(P[i] - UP * (ln - .1), UP, moss, ln, way(a + i * 40), n=2)
    for k in range(34):
        y, a = H * .75 * rng.uniform(.10, 1), rng.uniform(0, 360)
        m, out = np.argmin(abs(trunk[:, 1] - y)), way(a)
        for s in (-35, 40):
            up = unit(out * .8 + UP * .7)
            p.card(trunk[m] + out * girth[m], up, air, rng.uniform(.6, 1.1), turn(np.cross(out, UP), up, s + 90), n=2)
    print('pond cypress', len(P), 'leafy ends')
    p.save()


def cypress_knees():
    p = Plant('cypress_knees', seed=53)
    rng = p.rng

    def skin(c):  # smooth and red-brown on the head, grey and mossy further down
        a, b = streaks(c.P, [0, 1, 0], 34, 9, 3), noise(c.P + 3, 9, 3)
        gap = smoothstep(.42, .28, a)
        c.rgb = mix(mix(mix('#5a4e44', '#8d7d70', .5 * a + .5 * b), '#332b26', gap * .7), '#74804a', smoothstep(.56, .72, noise(c.P + 11, 6, 3)) * .65)
        c.height = (1 - gap) * .008
    p.bark(skin, .5, 1.0, 320)
    fern = fern_tile(p, 'fern', 420, '#2f5222', '#6e9340', 8, 34)
    spots = []
    for k in range(200):
        q = way(rng.choice([40, 150, 285]) + rng.normal(0, 26)) * rng.uniform(.05, 1.05)  # in three loose groups
        if all(np.linalg.norm(q - o) > .125 for o in spots):
            spots.append(q)
    for k, q in enumerate(spots[:19]):
        h = (.92, .62, .28, .46, .20, .34, .72)[k % 7] * rng.uniform(.8, 1.1) * (1 - .35 * np.linalg.norm(q))
        knee(p, q, h, .052 + h * .068, k)
    for k in range(9):  # ferns that root on the old wood
        q = spots[k]
        for a in (0, 90):
            p.card(q + UP * rng.uniform(.02, .16), unit(UP + rng.normal(0, .2, 3)), fern, rng.uniform(.7, 1.1), way(a + k * 50), .1, n=3)
    p.save()


def water_lettuce():
    p = Plant('water_lettuce', seed=59)
    rng = p.rng
    p.shine = .95

    def velvet(dark, light):
        def f(c):  # ribs that spread like a fan, and a soft bloom of fine hairs
            rib = np.exp(-((((c.v - .5) * (7.5 - 2.5 * c.u) + .5) % 1 - .5) / .13) ** 2)
            col = mix(dark, light, np.clip(.25 + .5 * c.u + .3 * noise(c.P, 1.2, 3) - .32 * rib, 0, 1))
            c.rgb = mix(col, '#c3cf97', smoothstep(.80, 1, c.u) * .4)
            c.height = -rib * .12
        return f
    leaves = []
    for name, dark, light in (('young', '#7b9650', '#aebf83'), ('old', '#56743a', '#8ba263')):
        t = p.tile(name, 9, 13, 200)
        t.leaf((0, 0), 0, 12.8, 8.6, velvet(dark, light), (.22, .42, .66, .86, .98, 1, .93, .62), 0, .1, n=17, m=9)
        leaves.append(t)
    spots = []
    for k in range(400):
        q = way(rng.uniform(0, 360)) * .52 * rng.uniform(0, 1) ** .5
        if all(np.linalg.norm(q - o) > .235 for o in spots):
            spots.append(q)
    for q in spots:
        size, first = rng.uniform(1.0, 1.4), rng.uniform(0, 360)
        for i in range(8):  # the young leaves stand in the middle, the old ones lie on the water; few and simple, so that packing keeps every rosette whole
            age = (i + .5) / 8
            out, lift = way(first + i * 137.5), np.radians(74 - 62 * age)
            ln = size * (.075 + .045 * age)
            foot = q + out * .012 * age + UP * .004
            d = out * np.cos(lift) + UP * np.sin(lift)
            p.blade([foot, foot + d * ln * .5, foot + d * ln * .9 + out * ln * .14 - UP * ln * .05], ln * .82, leaves[0 if age < .5 else 1], unit(UP * np.cos(lift) - out * np.sin(lift) + UP * .05), 3, 3, .28, puff=unit(UP + out * .4))
    print('water lettuce', len(spots), 'rosettes')
    p.save()


def fire_flag():
    p = Plant('fire_flag', seed=61)
    rng = p.rng
    p.shine = .6
    blade = p.tile('blade', 21, 56, 330)
    blade.leaf((0, 0), 0, 55.5, 19.5, leafy('#3f6b2a', '#7fa349', '#b9cc84', 26, .9, '#93b06b', .5, None, .03), (.10, .60, .92, 1, .97, .84, .58, .26, .01), 0, .06, n=23, m=9)
    dry = p.tile('dry', 21, 56, 120)
    dry.leaf((0, 0), 0, 55, 15, leafy('#8d7446', '#b59a62', '#c9b27c', 20, .9), (.10, .60, .92, 1, .97, .84, .58, .26, .01), 0, .3, n=15, m=5)
    stalk = p.tile('stalk', 2, 10, 24)
    stalk.fill(plain('#6f9040', '#90ad5a', 1))
    violet = p.tile('violet', 4, 5, 60)
    for a in (-40, 0, 40):
        violet.leaf((0, .3), a, 4.2, 1.6, plain('#5b2f7c', '#8f63ab', 1.2), (.4, 1, .9, .3), n=7, m=3)
    for k in range(16):
        base, out = way(rng.uniform(0, 360)) * rng.uniform(.02, .20), way(k * 137.5 + rng.uniform(-20, 20))
        h, lean = rng.uniform(1.05, 1.75), rng.uniform(.10, .34)
        top = base + out * lean + UP * h
        p.blade([base - UP * .05, base + out * lean * .3 + UP * h * .5, top], (.026, .018, .012), stalk, out + [.3, 0, .1], 5, 2, 0)
        old = k in (3, 9)
        d = unit(out * (.75 if old else .55) + UP * (-.5 if old else rng.uniform(.35, 1.1)))
        size = rng.uniform(.75, 1.05)
        p.blade([top, top + d * .26 * size, top + d * .5 * size + out * .06 - UP * .07], .21 * size, dry if old else blade, unit(UP + out * -.4 + rng.normal(0, .15, 3)), 6, 3, .22, puff=unit(UP + out * .5))
    for k in range(2):  # the flower stalk arches over, its violet flowers hang from it in zigzag
        out = way(70 + 170 * k)
        P = curve([UP * -.05, out * .06 + UP * 1.3, out * .22 + UP * 2.0, out * .55 + UP * 2.15, out * .80 + UP * 1.95], 22)
        p.blade(P, (.018, .014, .008), stalk, np.cross(out, UP), 14, 2, 0)
        for i in range(12, 22):
            p.card(P[i], unit(-UP + way(i * 100) * .5), violet, 1.5, way(i * 60), n=2)
    p.save()


{'old_cypress': old_cypress, 'pond_cypress': pond_cypress, 'cypress_knees': cypress_knees, 'water_lettuce': water_lettuce, 'fire_flag': fire_flag}[sys.argv[1]]()
