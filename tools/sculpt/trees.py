"""Two trees of the Everglades sloughs and the seedlings of the red mangrove, which Floridamon does not have yet, made with its plant kit.
Usage: trees.py pond_apple|coastal_plain_willow|mangrove_seedling      writes out/<id>.glb
Shapes and sizes follow the University of Florida plant pages (IFAS): pond apple, Annona glabra, and coastal plain willow, Salix caroliniana.
The seedling is the sprouted fruit of the red mangrove, Rhizophora mangle: a stick of 20 to 30 cm that stands in the mud, with a thin stem and pairs of thick leaves on top."""
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(Path(os.environ.get('FLORIDAMON', HERE.parents[2] / 'floridamon')) / 'modelling/flora'))
import grow as kit  # noqa: E402
from grow import *  # noqa: E402,F403

kit.OUT = HERE / 'out'


def crown(p, stems, heads, size, squash, reach, thick):
    """Grows branches from the stems into round heads of leaves and gives back the leafy ends."""
    rng, ends = p.rng, []
    for line, r, own in stems:
        i = rng.integers(0, len(own), 90 * len(own))
        q = unit(rng.normal(0, 1, (len(i), 3))) * rng.uniform(0, 1, (len(i), 1)) ** .4
        cloud = own[i] + q * [size, size * squash, size] * rng.uniform(.75, 1.2, (len(own), 1))[i]
        tree = grow(cloud, np.array(line), .26, reach, .40, (0, .12, 0), rng, .34)
        tree.thick(r, thick)
        tree.draw(p, .018, flare=(lambda t, y: 1 + np.exp(-np.maximum(y, 0) / .30) * (.75 + .34 * np.sin(5 * t + 1) + .14 * np.sin(8 * t))) if p.id == 'pond_apple' else None, every=2)
        ends.append(tree.ends(2)[:2])
    P, D = np.concatenate([e[0] for e in ends]), np.concatenate([e[1] for e in ends])
    return P, D, np.array([P[:, 0].mean(), P[:, 1].max() * .55, P[:, 2].mean()]), np.array([np.ptp(P[:, 0]) / 2, P[:, 1].max() * .5, np.ptp(P[:, 2]) / 2])


def pond_apple():
    p = Plant('pond_apple', seed=71)
    rng = p.rng
    p.shine = .55

    def bark(c):  # thin, grey-brown, with shallow cracks, pale lichens and a dark line where the water stands
        crack = smoothstep(.12, .02, voronoi(c.P * [1, .28, 1], 26)[1]) * .7
        col = mix(mix('#5f574c', '#8f8779', noise(c.P, 9, 4)), '#aeb0a2', smoothstep(.56, .68, noise(c.P + 17, 5, 4)) * .7)
        c.rgb = mix(col, '#393329', crack)
        c.height = -crack * .004 + noise(c.P, 34, 2) * .001
    p.bark(bark, .8, 1.6, 384)
    green = leafy('#17361c', '#345c2a', '#7d9550', 9, 1.2, '#4f7040', .3, None, .05)
    twig = plain('#6d6152', '#8b7e6a')
    OVAL = (.10, .62, .92, 1, .95, .78, .46, .05)
    spray = p.tile('spray', 74, 78, 704)
    main = curve([(0, 0), (2, 24), (-2, 48), (1, 66)], 30)
    spray.stem(main, [.7, .5, .3], twig, 20)
    for i, a, ln in ((8, 50, 22), (12, -54, 24), (18, 46, 19), (22, -44, 17)):
        b = np.radians(a)
        tip = main[i] + ln * np.array([np.sin(b), np.cos(b)])
        spray.stem([(*main[i], 0), (*tip, 1)], [.42, .26], twig, 8)
        for t in np.linspace(.25, 1, 6):
            for s in (-1, 1):
                spray.leaf((*(main[i] + (tip - main[i]) * t), rng.uniform(1, 4)), a + s * rng.uniform(30, 62), rng.uniform(9.5, 13), rng.uniform(4.6, 5.8), green, OVAL, s * -8, .3, rng.uniform(-.1, .2), .1, roll=s * rng.uniform(-30, 30), n=11, m=7)
    for k in range(9):
        spray.leaf((*main[-1 - k], rng.uniform(1, 5)), (k - 4) * 26 + rng.uniform(-9, 9), rng.uniform(10, 13.5), rng.uniform(4.8, 6), green, OVAL, 0, .3, .1, .15, roll=rng.uniform(-30, 30), n=11, m=7)
    skin = p.tile('skin', 10, 10, 64, True)
    skin.fill(plain('#8b9a3c', '#c2b04a', .5))
    stems = []
    for yaw, lift, ln, r in ((10, 78, 3.4, .17), (130, 58, 3.6, .10), (245, 54, 3.5, .10)):
        d = way(yaw, lift)
        line = [np.array([0, -.1, 0]), np.array([.02, .55, .01])] if r > .15 else [np.array([.02, .75, .01])]
        for j in range(4):
            d = unit(d + rng.normal(0, .20, 3) + UP * .05)
            line.append(line[-1] + d * ln * .22)
        stems.append((line, r, np.array([line[-1] + way(j * 137.5 + yaw, rng.uniform(-25, 50)) * rng.uniform(.5, 1.5) - UP * .25 for j in range(8)])))
    P, D, middle, reach = crown(p, stems, None, .72, .62, 3.0, .017)
    p.foliage(P, D, spray, (.72, 1.0), middle, reach, 3, .4, .45, .1, .12, .5, .5, 2, .04)
    for q in P[rng.permutation(len(P))[:9]]:
        p.ball(q - UP * .16, rng.uniform(.045, .058), skin, 1.12, UP, 10)
    print('pond apple', len(P), 'leafy ends', P[:, 1].max().round(2), 'm')
    p.save()


def coastal_plain_willow():
    p = Plant('coastal_plain_willow', seed=83)
    rng = p.rng
    p.bark(furrowed('#2f2821', '#5e5245', '#85786a', 24, .20, .014, '#7f8a63', .4), .8, 1.6, 384)
    green = leafy('#33522a', '#64853c', '#8fa355', 14, 1.5, '#6d8a4c', .2, None, .04)
    twig = plain('#7c6238', '#a5884c')
    LANCE = (.10, .72, 1, .96, .84, .64, .38, .12, .01)
    spray = p.tile('spray', 60, 92, 736)
    for x0, bend, ln in ((0, 3, 88), (-3, -20, 72), (3, 19, 76)):  # long whips with narrow leaves on both sides
        main = curve([(x0, 0), (x0 + bend * .45, ln * .4), (x0 + bend, ln)], 40)
        spray.stem(main, [.42, .28, .1], twig, 20)
        for k in range(24):
            i = 5 + int(k * 1.4)
            a = np.degrees(np.arctan2(main[min(i + 1, 39)][0] - main[i - 1][0], main[min(i + 1, 39)][1] - main[i - 1][1]))
            s = 1 if k % 2 else -1
            spray.leaf((*main[i], rng.uniform(0, 5)), a + s * rng.uniform(26, 62), rng.uniform(9, 13), rng.uniform(1.5, 2.1), green, LANCE, s * rng.uniform(-24, 6), .25, rng.uniform(-.2, .1), .35, roll=rng.uniform(-50, 50), n=11, m=5)
    stems = []
    for k in range(6):  # many leaning stems out of one root
        yaw, lift, ln = k * 61 + rng.uniform(-14, 14), rng.uniform(56, 82), rng.uniform(3.4, 4.8)
        d, line = way(yaw, lift), [way(yaw) * rng.uniform(.05, .22) - UP * .1]
        for j in range(5):
            d = unit(d + rng.normal(0, .13, 3) + UP * .06)
            line.append(line[-1] + d * ln * .2)
        axis = curve(np.array(line), 20)
        stems.append((line, rng.uniform(.045, .075), np.array([axis[9 + j] + way(j * 137.5 + yaw, rng.uniform(-10, 50)) * rng.uniform(.25, .85) for j in range(0, 11, 2)])))
    P, D, middle, reach = crown(p, stems, None, .52, .9, 2.4, .012)
    p.foliage(P, D, spray, (.75, 1.1), middle, reach, 3, .35, .4, .1, .20, .55, .5, 2, .04)
    print('willow', len(P), 'leafy ends', P[:, 1].max().round(2), 'm')
    p.save()


def mangrove_seedling():
    p = Plant('mangrove_seedling', seed=29)
    rng = p.rng
    p.shine = .6
    BLUNT = (.12, .52, .86, 1, .97, .76, .10)
    leaf = p.tile('leaf', 5.4, 11, 256)
    leaf.leaf((0, .1), 0, 10.8, 5.1, leafy('#2c4a20', '#54762f', '#a3b060', 0, 1.2, None, .5, '#7c8a34', .08, 1.2), BLUNT, cup=.15)
    young = p.tile('young', 5.4, 11, 128)
    young.leaf((0, .1), 0, 10.8, 4.6, leafy('#4a6c2b', '#6b863c', '#97a45f', 0, 1.2, None, .5), BLUNT, cup=.15)
    stick, stem = p.tile('stick', 2, 24, 64, True), p.tile('stem', 2, 24, 64, True)
    stick.fill(plain('#4a4527', '#66602f', 1))
    stem.fill(plain('#6b4a34', '#8e6a4a', 1))
    for k, (far, ln, more) in enumerate(((0, .26, .34), (.24, .22, .17), (.38, .27, .25), (.33, .20, .08), (.52, .24, .20))):
        yaw = k * 137.5 + rng.uniform(-20, 20)
        foot = way(yaw) * far
        d = unit(UP + way(rng.uniform(0, 360)) * rng.uniform(.04, .20))
        p.round(foot - d * .05, d, [(0, .0070), (ln * .3, .0085), (ln * .85, .0062), (ln, .0050)], stick, 6)
        q = foot + d * (ln - .05)
        up = unit(d + UP * .6)
        p.round(q, up, [(0, .0046), (more, .0030)], stem, 5)
        first = rng.uniform(0, 180)
        rows = max(1, int(round(more / .085)))
        for j in range(rows):  # a pair of leaves, and the next pair at right angles to it
            at, last = q + up * more * (j + 1) / rows, j == rows - 1
            for side in (0, 180):
                go = unit(way(first + j * 90 + side) + up * (.95 if last else .35))
                size = rng.uniform(.085, .115) * (.8 if last else 1)
                p.blade([at, at + go * size * .5 + UP * .006, at + go * size - UP * size * .10], size * .47, young if last else leaf, unit(up - go * .3), 3, 2, 0, rng.uniform(.85, 1), smooth=False)
    p.save()


{'pond_apple': pond_apple, 'coastal_plain_willow': coastal_plain_willow, 'mangrove_seedling': mangrove_seedling}[sys.argv[1]]()
