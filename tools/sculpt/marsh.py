"""Plants of the salt marsh and its edge that Floridamon does not have yet, made with its plant kit.
Usage: marsh.py southern_red_cedar saltbush periwinkle_rush      writes out/<id>.glb
Shapes and sizes follow the University of Florida plant pages (IFAS): southern red cedar, Juniperus virginiana, and saltbush, Baccharis halimifolia.
The periwinkles are Littoraria irrorata, snails of 2 to 2.5 cm that climb the stems when the tide comes in."""
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(Path(os.environ.get('FLORIDAMON', HERE.parents[2] / 'floridamon')) / 'modelling/flora'))
import grow as kit  # noqa: E402
from grow import *  # noqa: E402,F403

kit.OUT = HERE / 'out'


def southern_red_cedar():
    """A dark, dense evergreen, broad and a little lopsided from the wind off the bay."""
    p = Plant('southern_red_cedar', seed=37)
    rng = p.rng
    p.bark(furrowed('#4b382c', '#84695a', '#b0a194', 30, .12, .008, '#8e9684', .3), .8, 1.6, 384)
    spray = p.tile('spray', 40, 46, 640)
    green = [plain(a, b, 1.2) for a, b in (('#23391f', '#3d5a30'), ('#2c4526', '#4a6a37'), ('#34502b', '#587843'))]
    main = curve([(0, 0), (1, 14), (-1, 28), (0, 40)], 40)
    spray.stem(main, [.5, .4, .28], plain('#5d4a38', '#77614b'), 20)
    for k in range(26):  # flat feathers of fine, scaly twigs
        i, s = 3 + int(k * 1.35), 1 if k % 2 else -1
        ln, a = (17 - k * .42) * rng.uniform(.8, 1.1), np.radians(s * rng.uniform(34, 60))
        side = curve([main[i], main[i] + ln * .55 * np.array([np.sin(a), np.cos(a)]), main[i] + ln * np.array([np.sin(a * .8), np.cos(a * .8)])], 24)
        spray.stem([(*q, 2) for q in side], [.42, .36, .24], green[k % 3], 14)
        for j in range(3, 24, 2):
            t = 1 if (j // 2) % 2 else -1
            b = a + t * np.radians(rng.uniform(28, 52))
            n = rng.uniform(3, 5.6) * (1.15 - j / 34)
            spray.stem([(*side[j], 3), (*(side[j] + n * .6 * np.array([np.sin(b), np.cos(b)])), 4), (*(side[j] + n * np.array([np.sin(b * .85), np.cos(b * .85)])), 3)], [.40, .36, .22], green[(k + j) % 3], 8)
    lean = np.array([-.35, 0, .15])
    trunk = np.array([[0, -.15, 0], [.03, 1, 0], [-.05, 2.4, .05], [-.2, 4.2, .1], [-.32, 5.9, .15]])
    # the crown begins low, is widest at a third of its height and ends in a blunt tip
    wide = lambda y: np.interp(y, [.9, 1.5, 2.6, 4.2, 5.6, 6.7], [.5, 1.6, 2.05, 1.7, 1.05, .15])
    middle = np.array([-.15, 3.4, .05])
    cloud = crown(rng, 1500, lambda P: (np.hypot(P[:, 0] - lean[0] * P[:, 1] / 6, P[:, 2] - lean[2] * P[:, 1] / 6) < wide(P[:, 1]) * (.80 + .34 * noise(P, 1.1, 2))) * 1., ((-2.7, .9, -2.7), (2.7, 6.8, 2.7)))
    tree = grow(cloud, trunk, .24, 2.6, .36, (0, .10, 0), rng, .22)
    tree.thick(.17, .012)
    tree.draw(p, .016, every=2)
    P, D = tree.ends(2)[:2]
    p.foliage(P, D, spray, (.95, 1.35), middle, (2.1, 3.3, 2.1), 3, .7, .35, .15, .10, .62, .6, 2, .03)
    print('cedar', len(P), 'leafy ends', P[:, 1].max().round(2), 'm')
    p.save()


def saltbush():
    """A loose gray-green shrub with small, coarsely toothed leaves; its white tufts come in the fall."""
    p = Plant('saltbush', seed=41)
    rng = p.rng
    p.bark(furrowed('#4c4337', '#80735f', '#a89c88', 20, .25, .006, '#8e9684', .3), .8, 1.6, 256)
    green = leafy('#34472a', '#586a42', '#7f8c66', 3, 2.2, '#6c7a56', .2, None, .03)
    spray = p.tile('spray', 44, 56, 640)
    for x0, bend, ln in ((0, 2, 52), (-1, -15, 40), (1, 14, 43)):
        main = curve([(x0, 0), (x0 + bend * .5, ln * .45), (x0 + bend, ln)], 30)
        spray.stem(main, [.34, .26, .14], plain('#6f7b4c', '#8c955f'), 18)
        for k in range(26):
            i = 3 + int(k)
            spray.leaf((*main[min(i, 29)], rng.uniform(1, 5)), (1 if k % 2 else -1) * rng.uniform(22, 66) + bend, rng.uniform(4.6, 7) * (1.1 - k / 60), rng.uniform(2.0, 3.0) * (1.1 - k / 60), green, (.10, .35, .72, 1, .92, .82, .40, .08), 0, .15, rng.uniform(-.1, .2), .1, roll=rng.uniform(-40, 40), n=11, m=5)
    P, D = [], []
    for k in range(7):
        yaw, lift, ln = k * 53 + rng.uniform(-14, 14), rng.uniform(48, 82), rng.uniform(1.4, 2.0)
        d, line = way(yaw, lift), [way(yaw) * rng.uniform(.04, .14) - UP * .1]
        for j in range(5):
            d = unit(d + rng.normal(0, .18, 3) + UP * .06)
            line.append(line[-1] + d * ln * .2)
        axis = curve(np.array(line), 20)
        own = np.array([axis[7 + j] + way(j * 137.5 + yaw, rng.uniform(-10, 60)) * rng.uniform(.10, .45) for j in range(0, 13, 2)])
        i = rng.integers(0, len(own), 90 * len(own))
        cloud = own[i] + unit(rng.normal(0, 1, (len(i), 3))) * rng.uniform(0, 1, (len(i), 1)) ** .4 * [.34, .30, .34]
        tree = grow(cloud, np.array(line), .17, 1.8, .27, (0, .16, 0), rng, .30)
        tree.thick(rng.uniform(.018, .030), .007)
        tree.draw(p, .007, every=2)
        e = tree.ends(2)
        P.append(e[0])
        D.append(e[1])
    P, D = np.concatenate(P), np.concatenate(D)
    p.foliage(P, D, spray, (.62, .95), np.array([0, P[:, 1].max() * .5, 0]), np.array([np.ptp(P[:, 0]) / 2, P[:, 1].max() * .55, np.ptp(P[:, 2]) / 2]), 3, .35, .4, .2, .12, .4, .5, 2, .04)
    print('saltbush', len(P), 'leafy ends', P[:, 1].max().round(2), 'm')
    p.save()


def periwinkle_rush():
    """A few gray stems of needlerush with marsh periwinkles on them."""
    p = Plant('periwinkle_rush', seed=53)
    rng = p.rng
    stem, shell = p.tile('stem', 2, 12, 48, True), p.tile('shell', 6, 6, 192, True)
    stem.fill(plain('#4d5134', '#8a8558', 3))

    def rings(c):  # gray-white, with rows of little reddish dashes along the whorls
        dash = smoothstep(.62, .8, noise(c.P * [9, 1, 1], 1.6, 2)) * smoothstep(.2, .5, np.abs(np.sin(c.v * np.pi * 7)))
        c.rgb = mix(mix('#a59d8c', '#d6cfbd', noise(c.P, 1.4, 3)), '#6e4a38', dash * .75)
    shell.fill(rings)
    for k in range(7):
        yaw = k * 137.5 + rng.uniform(-20, 20)
        foot, up, ln = way(yaw) * rng.uniform(.01, .10) - UP * .03, unit(UP + way(rng.uniform(0, 360)) * rng.uniform(.04, .22)), rng.uniform(.55, .85)
        line = curve([foot, foot + up * ln * .5, foot + up * ln + way(yaw) * rng.uniform(.0, .06)], 5)
        p.blade(line, .0036, stem, way(yaw), 5, 2, 0, 1)
        p.blade(line, .0036, stem, way(yaw + 90), 5, 2, 0, 1)
        if k > 4:
            continue
        at = foot + up * rng.uniform(.10, .42)
        out = way(yaw + rng.uniform(-60, 60))
        big = rng.uniform(.85, 1.1)
        axis = unit(up * rng.choice([-1, 1]) + out * .35)  # the mouth holds on to the stem, the tip points up or down
        p.round(at + out * .009 * big - axis * .010 * big, axis, [(0, .001), (.0015 * big, .0065 * big), (.006 * big, .0088 * big), (.0115 * big, .0070 * big), (.0165 * big, .0042 * big), (.0225 * big, .0006)], shell, 7)
    p.save()


for name in sys.argv[1:]:
    globals()[name]()
