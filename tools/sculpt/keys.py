"""Plants of the pine rockland of the Lower Keys that Floridamon does not have, made with its plant kit, and the rock they stand on.
Usage: keys.py silver_palm|key_thatch_palm|rockland_pine|pine_snag|locustberry|pineland_croton|partridge_pea|caprock      writes out/<id>.glb
Shapes and sizes follow the floras: Coccothrinax argentata, Leucothrinax morrisii, Pinus elliottii var. densa as it grows on bare rock (the laser survey of
Big Pine Key found most crowns at 7 to 13 m), Byrsonima lucida, Croton linearis, and Chamaecrista lineata var. keyensis, which lives on these islands only."""
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(Path(os.environ.get('FLORIDAMON', HERE.parents[2] / 'floridamon')) / 'modelling/flora'))
import grow as kit  # noqa: E402
from grow import *  # noqa: E402,F403

kit.OUT = HERE / 'out'


def sheet(p, P, tile, toward, x, y, shade=1.0):
    """A surface through a net of points, wearing a tile: x and y say where on the picture each point lies (0..1)."""
    U = np.stack(np.broadcast_arrays(x, y), -1).astype(float)
    p.green.append((tile, *p._made(P, U, None, np.full(P.shape[:2], float(shade)), np.broadcast_to(np.asarray(toward, float), P.shape))))


HUB = 47  # where on the picture of a fan its segments meet (cm from the lower edge)


def fan_tile(p, name, n, open_, long, wide, paint, px, split=.42):
    """A round palm leaf from above, 100 cm wide: n segments over open_ degrees, grown together up to `split` of their length."""
    t = p.tile(name, 100, 100, px)
    for k in range(n):
        a = (k / (n - 1) - .5) * open_
        ln = long * (.80 + .20 * np.cos(np.radians(a) * .8)) * p.rng.uniform(.95, 1.03)
        t.leaf((0, HUB, k % 2 * .3), a, ln, wide, paint, (.10, .5, .95, 1, .92, .70, .42, .05), p.rng.normal(0, 3), .3, n=26, m=5)
    t.ball((0, HUB, 1), 1.5, plain('#a9ad68', '#c5c484'), 1.2)
    return t


def fan(p, foot, yaw, lift, stalk_len, size, tiles, stalk, nod=.5, cone=.16, fall=.16, light=1.0):
    """One leaf: a thin bare stalk and a round blade with its green side up and its silver side down."""
    d = way(yaw, lift)
    hub = foot + d * stalk_len - UP * .07 * stalk_len
    p.blade([foot, foot + d * stalk_len * .5, hub], (.022, .016, .012), stalk, UP + way(yaw) * .1, 4, 2, 0, light)
    go = unit(unit(hub - foot - d * stalk_len * .5) - UP * nod + p.rng.normal(0, .10, 3))
    side = unit(np.cross(go, UP) + 1e-6)
    up = np.cross(side, go)
    a = np.radians(np.linspace(-158, 158, 9))[None]
    for tile, r, under in ((tiles[0], np.array([.03, .42, .74, 1])[:, None], 0), (tiles[1], np.array([.03, .55, 1])[:, None], .012)):
        flat = side * (np.sin(a) * r)[..., None] + go * (np.cos(a) * r)[..., None]
        high = up * (cone * r * (1 - .35 * np.cos(a)))[..., None] - UP * (fall * r ** 2.6 * np.ones_like(a))[..., None]
        P = hub + (flat + high) * size - up * under
        sheet(p, P, tile, up if not under else -up, .5 + np.sin(a) * r * .5, (HUB + np.cos(a) * r * 50) / 100, light)


def panicle(p, name, pale, bright):
    """A branched spray of small cream-colored flowers."""
    t = p.tile(name, 26, 60, 176)
    t.stem([(0, 0), (1, 30), (-1, 58)], [.5, .35, .12], plain('#a7ab74', '#c6c793'), 14)
    for k in range(18):
        y, s = 14 + k * 2.4, 1 if k % 2 else -1
        ln = 11 * (1 - .5 * k / 18)
        end = np.array([s * ln, y + ln * .55])
        t.stem([(0, y), (s * ln * .5, y + ln * .4), end], [.14, .08], plain('#b9bb88', '#d2d2a4'), 6)
        for q in np.linspace(.2, 1, 9):
            t.ball((s * ln * q + p.rng.normal(0, .25), y + ln * .55 * q + p.rng.normal(0, .3) + .3, 1), p.rng.uniform(.38, .6), plain(pale, bright, 2))
    return t


def palm(id, seed, tall, r, crown, stalk_len, size, tiles, bark, nod, fall, sprays):
    p = Plant(id, seed)
    rng = p.rng
    p.shine = .55
    p.bark(bark, .5, 1.0, 256)
    top, under, dry = tiles(p)
    stalk = p.tile('stalk', 2, 40, 32)
    stalk.stem([(0, 0), (0, 40)], [.75, .6], bladed('#7f9455', '#b4bf82', lines=2), 12)
    spray = panicle(p, 'spray', *sprays)
    lean = way(rng.uniform(0, 360)) * tall * .05
    line = p.limb([-UP * .08, UP * tall * .35 + lean * .5, UP * tall * .7 + lean * .9, UP * tall + lean], (r * 1.25, r, r * .92, r * 1.12), 9, 9)
    for i in range(crown):
        age = i / (crown - 1)
        foot = line[-1] - UP * .24 * age
        fan(p, foot, i * 137.5 + rng.uniform(-14, 14), 84 - 92 * age ** .85 + rng.uniform(-5, 5), stalk_len * rng.uniform(.85, 1.1), size * rng.uniform(.88, 1.06), (top, under), stalk, nod, .22, fall, 1 - .22 * age)
    for i in range(2):  # old leaves hang against the trunk
        fan(p, line[-1] - UP * .26, i * 160 + 40, -58, stalk_len * .7, size * .85, (dry, dry), stalk, .5, .1, .3, .8)
    for i in range(3):
        d = way(i * 120 + 70, 48)
        q = line[-1] - UP * .1
        p.blade([q, q + d * .42, q + d * .74 - UP * .10], (.13, .24, .20), spray, UP, 5, 2)
    p.save()


def silver(p):
    """The leaf of the silver palm: from above, from below, and dead."""
    return (fan_tile(p, 'top', 37, 316, 46, 3.0, bladed('#2b4d2c', '#6d9152', '#a59a62', 5), 400), fan_tile(p, 'under', 37, 316, 46, 3.0, bladed('#6f7d6e', '#a3ae9f', '#948a69', 5), 320),
            fan_tile(p, 'dry', 26, 300, 44, 3.0, bladed('#8b7350', '#bda67c', '#6b5638', 5), 144))


def silver_palm():
    """Dark and shining above, silver below: when the trade wind turns a leaf, it flashes."""
    def bark(c):  # gray and smooth, with the woven fibers of old leaf bases
        weave = .5 + .5 * np.sin(c.P[:, 1] * 420 + 3 * np.sin(c.v * 40)) * np.sin(c.v * 160)
        ring = smoothstep(.35, 0, np.abs(((c.P[:, 1] * 16 + noise(c.P, 6, 2) * .8) % 1) - .5))
        c.rgb = mix(mix(mix('#6e675c', '#a39c8d', noise(c.P, 9, 4)), '#8a7050', smoothstep(.5, .7, noise(c.P + 4, 5, 2)) * weave * .7), '#4b443b', ring * .3)
        c.height = weave * .003 - ring * .003

    palm('silver_palm', 61, 2.45, .046, 22, .60, .47, silver, bark, .95, .42, ('#e9e4c8', '#fffdf0'))


def young_palm():
    """Silver palms grow slowly: for many years the fans stand on the rock without a trunk."""
    p = Plant('young_palm', 58)
    p.shine = .55
    top, under, dry = silver(p)
    stalk = p.tile('stalk', 2, 40, 32)
    stalk.stem([(0, 0), (0, 40)], [.75, .6], bladed('#7f9455', '#b4bf82', lines=2), 12)
    for i in range(11):
        age = i / 10
        foot = way(i * 137.5) * .03 - UP * .04
        old = i > 9
        fan(p, foot, i * 137.5 + p.rng.uniform(-14, 14), 84 - 48 * age + p.rng.uniform(-5, 5), .62 * (1 - .35 * age) * p.rng.uniform(.8, 1.15), .42 * p.rng.uniform(.8, 1.08), (dry, dry) if old else (top, under), stalk, .18, .34, .30, 1 - .18 * age)
    p.save()


def key_thatch_palm():
    """Stiffer and paler than the silver palm, with leaves that are grown together halfway out."""
    def bark(c):
        ring = smoothstep(.22, 0, np.abs(((c.P[:, 1] * 11 + noise(c.P, 4, 2) * .6) % 1) - .5))
        c.rgb = mix(mix('#8d877b', '#b9b3a4', noise(c.P, 8, 4)), '#6b655a', np.maximum(ring * .45, smoothstep(.6, .75, noise(c.P * [1, .3, 1] + 7, 16, 3)) * .5))
        c.height = -ring * .004

    def tiles(p):
        return (fan_tile(p, 'top', 47, 326, 49, 3.7, bladed('#48694a', '#8fa97d', '#b3a771', 5), 400), fan_tile(p, 'under', 47, 326, 49, 3.7, bladed('#7f8f76', '#b0bba4', '#9c9170', 5), 320),
                fan_tile(p, 'dry', 30, 300, 46, 3.6, bladed('#8f7a59', '#c2ad86', '#6b5638', 5), 144))
    palm('key_thatch_palm', 74, 3.9, .075, 21, .76, .58, tiles, bark, .60, .20, ('#ece8d2', '#fffef4'))


def pine_world(until):
    """Floridamon's slash pine up to the point where it starts to grow: its bark, needles and cones."""
    world = {}
    exec(Path(kit.__file__).with_name('slash_pine.py').read_text().split(until)[0], world)
    return world


def rockland_pine():
    """The slash pine of southern Florida on bare rock: a thin, slightly bent trunk under a small, flat, open crown."""
    w = pine_world('# ---- How it grows')
    p, H = w['p'], 11.0
    p.id, rng = 'rockland_pine', np.random.default_rng(40)
    line = [(0, -.05, 0), (.16, H * .28, -.05), (.05, H * .52, .14), (-.14, H * .76, .10), (.02, H * .93, 0)]
    middle, reach = np.array([0, H * .83, 0]), np.array([2.3, H * .19, 2.3])
    cloud = clumps(rng, 380, middle, reach, 12, .36, .40, -.9, .66)
    tree = grow(cloud, line, .30, 2.9, .52, (0, .10, 0), rng, .30)
    tree.thick(.135, .012)
    tree.draw(p, .014, flare=lambda t, y: 1 + np.exp(-y / .22) * (.30 + .08 * np.sin(4 * t)), every=3)
    for y, a, ln in ((4.1, 40, .5), (5.0, 200, .8), (5.8, 310, .35), (6.4, 120, .7)):  # dead stubs below the crown
        q = np.array([.1, y, .05])
        p.limb([q, q + way(a, 14) * ln * .6, q + way(a + 8, 4) * ln], (.028, .018, .008), 5, 3, shade=.85)
    P, D, _ = tree.ends(2)
    for q, d in zip(P, D):
        away = unit((q - middle) / reach)
        d = unit(d * .7 + away * .5 + UP * .4 + rng.normal(0, .22, 3))
        light, warm = (.55 + .45 * np.clip(np.linalg.norm((q - middle) / reach), 0, 1) ** 1.5) * rng.uniform(.85, 1), rng.normal(0, .05)
        size, first, puff, tint = rng.uniform(.80, 1.05), rng.uniform(0, 180), away + UP * .35, (1 + warm, 1, 1 - warm)
        for k in range(2):
            p.card(q - d * .3, d, w['bough'], size, turn(around(d)[0], d, first + k * 90), .12, .10, 2, 3, light, puff, .5, 0, tint)
        p.card(q + d * (.84 * size - .3), turn(around(d)[0], d, first + 45), w['star'], size * 1.05, d, 0, .12, 2, 3, light, puff, .5, .5, tint)
    outer = [i for i in range(len(P)) if np.linalg.norm((P[i] - middle) / reach) > .6]
    for i in rng.permutation(outer)[:12]:
        p.round(P[i] + unit((P[i] - middle) / reach) * .3, unit(-UP * .8 + way(rng.uniform(0, 360)) * .6), [(0, .012), (.03, .042), (.07, .048), (.11, .034), (.14, .004)], w['cone'], 7, .9)
    print(len(P), 'tufts')
    p.save()


def pine_snag():
    """A pine that the salt water of a hurricane or a fire has killed: gray wood, broken off at the top. Woodpeckers nest in such trunks."""
    p = Plant('pine_snag', seed=8)
    rng = p.rng

    def bark(c):  # weathered wood with long cracks, some charred bark left
        fine = streaks(c.P, [0, 1, 0], 70, 4, 4)
        crack = smoothstep(.62, .70, streaks(c.P + 3, [0, 1, 0], 34, 3, 3))
        left = smoothstep(.56, .62, noise(c.P * [1, .5, 1] + 9, 4, 3))
        c.rgb = mix(mix(mix('#8b8478', '#c3bcae', fine), '#4a433a', crack * .8), mix('#2b2521', '#6b5a4b', fine), left * .85)
        c.height = -crack * .008 + left * .012
    p.bark(bark, .9, 1.8, 384)
    chip = p.tile('chip', 10, 30, 48)
    chip.leaf((0, 0), 0, 29, 8, lambda c: setattr(c, 'rgb', mix('#5b4a3d', '#8b7968', noise(c.P, .6, 3))), (.5, 1, .9, .8, .5, .2), n=10, m=4)
    H = 7.6
    line = p.limb([(0, -.05, 0), (.10, H * .35, .04), (.02, H * .7, .16), (.16, H, .10)], (.135, .115, .09, .05), 9, 10, flare=lambda t, y: 1 + np.exp(-y / .22) * (.30 + .08 * np.sin(4 * t)))
    for k in range(9):
        q = line[4 + k % 5] + UP * rng.uniform(-.3, .3)
        d = way(k * 137.5, rng.uniform(8, 40))
        ln = rng.uniform(.3, 1.5)
        p.limb([q, q + d * ln * .55, q + d * ln + UP * rng.uniform(-.1, .25)], (.034, .022, .006), 5, 4)
    for k in range(5):  # bark that hangs loose
        q = line[2 + k] + way(k * 100) * .10
        p.card(q, -UP + way(k * 100) * .25, chip, 1.1, way(k * 100))
    p.save()


def shrub(id, seed, bark, make, stems, tall, spread_, cloud_n, size, per=2, twig=.004):
    """A shrub from several stems: make(p) prints its leafy twig."""
    p = Plant(id, seed)
    rng = p.rng
    p.bark(bark, .4, .8, 128)
    tile = make(p)
    P, D = [], []
    for k in range(stems):
        yaw = k * 360 / stems + rng.uniform(-16, 16)
        ln, d = tall * rng.uniform(.75, 1), way(yaw, rng.uniform(52, 78))
        foot = way(yaw) * rng.uniform(.01, .05) * tall
        end = foot + d * ln * .72
        cloud = end + unit(rng.normal(0, 1, (cloud_n, 3))) * rng.uniform(0, 1, (cloud_n, 1)) ** .4 * spread_
        tree = grow(cloud, [foot - UP * .03, foot + d * ln * .3 + UP * .02, foot + d * ln * .55], tall * .085, tall * .9, tall * .13, (0, .15, 0), rng, .3)
        tree.thick(tall * .010, twig)
        tree.draw(p, twig * .9, every=2)
        e = tree.ends(2)
        P.append(e[0])
        D.append(e[1])
    P, D = np.concatenate(P), np.concatenate(D)
    p.foliage(P, D, tile, size, (0, P[:, 1].max() * .5, 0), (np.abs(P[:, 0]).max(), P[:, 1].max() * .55, np.abs(P[:, 2]).max()), per, .35, .4, .15, .12, .35, .5, 2, .04)
    print(id, len(P), 'leafy ends')
    p.save()


def locustberry():
    """Its flowers open white and turn pink, then red, so one bunch has all the colors. Blooms in spring and early summer."""
    def make(p):
        rng = p.rng
        t = p.tile('spray', 18, 22, 448)
        t.stem([(0, 0), (.6, 9), (0, 17)], [.28, .22, .14], plain('#7b6a56', '#9f8c74'), 12)
        green = leafy('#2f5a2c', '#6a9a4a', '#a9c07c', 6, 1.2, '#85a35f', .3, '#a8553c', .05)
        for k in range(20):
            y, s = 2 + k * .78, 1 if k % 2 else -1
            t.leaf((0, y, rng.uniform(0, 3)), s * rng.uniform(28, 82), rng.uniform(4.0, 5.6), rng.uniform(1.7, 2.3), green, (.12, .42, .72, .95, 1, .86, .3), 0, .3, rng.uniform(-.1, .2), .1, n=12)
        for k in range(15):
            q = np.array([rng.normal(0, 1.7), 17.6 + rng.uniform(-1.6, 3.2)])
            pale, bright = (('#f2ece4', '#ffffff'), ('#eaa9b0', '#f7cfd0'), ('#c84a4e', '#de7470'))[k % 3]
            for i in range(5):
                t.leaf((*q, 5), i * 72 + rng.uniform(-9, 9), .95, .72, plain(pale, bright), (.25, .5, 1, 1, .5), n=6, m=4)
            t.ball((*q, 6), .22, plain('#d9b640', '#f0d468'))
        return t
    shrub('locustberry', 33, furrowed('#5b5046', '#8d8171', '#b3a898', 18, .4, .004), make, 6, 1.5, .36, 36, (1.0, 1.4))


def pineland_croton():
    """The one plant on which two rare butterflies of the pine rocklands lay their eggs."""
    def make(p):
        rng = p.rng
        t = p.tile('spray', 13, 20, 320)
        t.stem([(0, 0), (.4, 9), (0, 18)], [.16, .13, .08], plain('#8f8a72', '#b4ae94'), 12)
        top, under = leafy('#35562c', '#6f9150', '#a7b685', 0, 1, None, .3), plain('#c7cab2', '#e3e4d2')
        for k in range(34):
            y, s = 1.5 + k * .47, 1 if k % 2 else -1
            t.leaf((0, y, rng.uniform(0, 3)), s * rng.uniform(22, 70), rng.uniform(3.8, 6.2), .48, under if k % 6 == 0 else top, (.4, .9, 1, .95, .8, .2), rng.normal(0, 14), .3, 0, .1, n=10, m=4)
        for k in range(16):  # spikes of small white flowers
            t.ball((rng.normal(0, .25), 15.6 + k * .27, 5), rng.uniform(.18, .30), plain('#e8e6d4', '#ffffff'))
        return t
    shrub('pineland_croton', 27, plain('#7c7260', '#a59b85', 9), make, 9, .85, .19, 20, (.85, 1.15), 2, .003)


def partridge_pea():
    """Low and sprawling between the rocks; its feathery leaves fold up when they are touched."""
    p = Plant('partridge_pea', seed=19)
    rng = p.rng
    p.bark(plain('#7a5a3e', '#9c7a55', 40), .02, .2, 32)
    leaf = p.tile('leaf', 5, 7, 128)
    leaf.stem([(0, 0), (0, 6.6)], [.07, .04], plain('#8f9a56', '#a8b06a'), 8)
    for k in range(9):
        for s in (-1, 1):
            leaf.leaf((0, .7 + k * .68), s * 62, 1.9 - .06 * abs(k - 4), .62, leafy('#4a7434', '#86ab55', '#b2c480', 0, 1, None, .2), (.4, .95, 1, .95, .7, .15), n=7, m=4)
    bloom = p.tile('bloom', 4, 4, 112)
    for i in range(5):
        bloom.leaf((0, 2), i * 72 + 8, 1.75, 1.6, lambda c: setattr(c, 'rgb', mix('#e2b418', '#f8dc4c', c.u)), (.2, .6, .95, 1, .8, .3), 0, .25, n=9, m=5)
    for i in range(8):
        bloom.leaf((0, 2, 1), i * 45, .62, .16, plain('#7a2f1c', '#a8502c'), (.5, 1, .8, .2), n=5, m=3)
    for k in range(13):
        yaw, ln = k * 137.5 + rng.uniform(-15, 15), rng.uniform(.14, .27)
        d = way(yaw, rng.uniform(18, 58))
        C = p.limb([-UP * .01, d * ln * .5 + UP * .01, d * ln + UP * rng.uniform(-.02, .02)], (.0022, .0016, .0009), 4, 6)
        for i in range(1, 6):
            for s in (-1, 1):
                p.card(C[i], unit(way(yaw + s * rng.uniform(50, 85), rng.uniform(4, 38))), leaf, rng.uniform(.8, 1.15), UP, .15, n=3, puff=UP, soft=.6)
        if k % 2 == 0:
            p.card(C[4] + UP * .012, unit(way(yaw + 40, 20)), bloom, rng.uniform(.9, 1.1), unit(UP + d * .5), 0, -.1, 2, 2, back=.5)
    p.save()


def caprock():
    """A knob of the old coral reef that is the ground here: gray and black from algae outside, pale where it broke, full of sharp-edged holes."""
    p = Plant('caprock', seed=52)
    W = 1.5  # metres

    def pits(x, z):
        q = np.stack([x, z, x * 0], -1).reshape(-1, 3)
        q = q + np.stack([noise(q + s, 5, 3) - .5 for s in (0, 9, 0)], 1) * .16
        out = np.zeros(len(q))
        for f, deep in ((5.5, 1), (11, .55), (21, .3)):
            _, e, cell = voronoi(q + f, f)
            out = np.maximum(out, deep * smoothstep(.10, .42, e) * smoothstep(.25, .5, cell))
        return out.reshape(np.shape(x))

    def land(x, z):
        far = np.hypot(x / .70, z / .56) * (1 + .5 * (noise(np.stack([x * 2.2, z * 2.2, x * 0], -1).reshape(-1, 3) + 3, 1, 3).reshape(np.shape(x)) - .5))
        dome = .27 * np.clip(1 - far ** 2, -.5, 1)  # the rim lies below the ground
        lump = (noise(np.stack([x * 5, z * 5, x * 0], -1).reshape(-1, 3) + 11, 1, 3).reshape(np.shape(x)) - .5) * .20
        return dome + lump * np.clip(1.1 - far, 0, 1) - .13 * pits(x, z) * np.clip(1.15 - far, 0, 1)

    def paint(c):
        x, z = c.P[:, 0] / 100, W / 2 - c.P[:, 1] / 100
        hole, n = pits(x, z), noise(np.stack([x, z, x * 0], 1) + 2, 26, 4)
        col = mix(mix('#76736a', '#b3ae9f', n), '#45443f', smoothstep(.52, .68, noise(np.stack([x, z, x * 0], 1) + 8, 7, 4)) * .75)
        col = mix(col, '#d3cdbb', smoothstep(.64, .74, noise(np.stack([x, z, x * 0], 1) + 5, 9, 3)) * .6)
        c.rgb = mix(col, '#3a3228', smoothstep(.35, .95, hole) * .85)
    t = p.tile('rock', W * 100, W * 100, 720)
    t.fill(paint)
    m = 47
    s = np.linspace(-W / 2, W / 2, m)
    z, x = np.meshgrid(s, s, indexing='ij')
    P = np.stack([x, land(x, z), z], -1)
    sheet(p, P, t, UP, x / W + .5, .5 - z / W)
    p.save()


for name in sys.argv[1:]:
    globals()[name]()
