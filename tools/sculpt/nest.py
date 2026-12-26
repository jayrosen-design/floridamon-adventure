"""The nest of the Florida scrub-jay with one of its young, and what a jay finds in the sand: an acorn, and a peanut that a visitor left.
Usage: nest.py <florida_scrub_jay_nest|florida_scrub_jay_young|acorn|peanut> ...      writes out/<id>.glb
The nest is 18 to 20 cm wide and 8 to 9 cm inside, coarse oak twigs round a cup of palmetto fibers (US Fish and Wildlife Service, Species Status Assessment)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import *  # noqa: E402,F403


def still(t, p):
    p.move('root', y=0)


def nest():
    a = Animal('florida_scrub_jay_nest')
    rng = np.random.default_rng(5)

    def fibers(c):  # round and round, darker at the bottom
        turn = np.arctan2(c.x, c.z)
        r = np.hypot(c.x, c.z)
        f = streaks(np.stack([turn * .1, c.y, r], 1), [1, 0, .05], 420, 12)
        cup = smoothstep(.062, .050, r) * smoothstep(-.2, .3, c.N[:, 1] + .6)
        col = mix(mix('#4a3a29', '#7b6449', f), mix('#6b4a2b', '#b08a58', f), cup)
        c.rgb = col * (1 - .45 * smoothstep(.050, .018, c.y) * cup)[:, None]
        c.height = f * .0014
        c.rough[:] = .9
    s = a.solid('bowl', fibers, tris=1100, res=90, detail=1.2)
    s.add(Torus((0, .046, 0), .066, .023), k=.01, tag='rim')
    s.add(Ellipsoid((0, .030, 0), (.074, .030, .074)), k=.02, tag='floor')
    s.cut(Ellipsoid((0, .066, 0), (.045, .046, .045)), k=.008)

    def bark(c):
        n = noise(c.P, 160, 3)
        c.rgb = mix(c.tone, '#b5aa9a', smoothstep(.55, .8, n) * .5) * (.75 + .5 * n)[:, None]
        c.height = n * .0004
        c.rough[:] = .9
    for i in range(110):  # twigs laid round the bowl, their ends sticking out
        at, y = rng.uniform(0, 2 * np.pi), rng.uniform(.010, .066)
        r = .070 + .020 * np.sin(np.pi * y / .075) + rng.uniform(-.004, .008)
        half, lift, out = rng.uniform(.030, .062), rng.uniform(-.012, .016), rng.uniform(.000, .016)
        mid = np.array([np.sin(at) * r, y, np.cos(at) * r])
        along = np.array([np.cos(at), 0, -np.sin(at)])
        away = np.array([np.sin(at), 0, np.cos(at)])
        w = rng.uniform(.0011, .0024)
        tone = ('#4d3d2f', '#6a5844', '#857562', '#59483a')[i % 4]

        def paint(c, tone=tone):
            c.tone = tone
            bark(c)
        a.tube(f'twig{i}', [[*(mid - along * half + away * out + [0, -lift, 0]), w * .6], [*(mid - along * half * .3), w], [*(mid + along * half * .4), w], [*(mid + along * half + away * out * .8 + [0, lift, 0]), w * .5]], 'root', paint, sides=5, segments=5, detail=.7)
    a.animate(still, seconds=1, fps=2)
    a.save()


def young():
    """About two weeks old: quills on the wings, down on the head, and a mouth as wide as the head."""
    a = Animal('florida_scrub_jay_young')
    a.bone('body', 'root', (0, .028, 0))
    a.bone('neck', 'body', (0, .040, .020))
    a.bone('head', 'neck', (0, .064, .027))
    a.bone('jaw', 'head', (0, .064, .034))
    s = a.solid('body', None, tris=1500, res=110, detail=1.3)
    s.add(Ellipsoid((0, .026, -.006), (.026, .024, .038)), bone='body', k=.012, tag='trunk')
    s.add(Loft([[0, .036, .014, .015], [0, .050, .024, .0090], [0, .064, .028, .0100]], n=60), bone=['body', 'neck', 'head'], k=.008, tag='neck')
    s.add(Ellipsoid((0, .068, .030), (.0125, .0118, .0150)), bone='head', k=.006, tag='head')

    def down(c):
        n, st = noise(c.P, 260, 3), streaks(c.P, [0, -.2, -1], 420, 9)
        up = smoothstep(-.1, .5, c.N[:, 1])
        col = mix('#a98f86', '#8b8580', up * .8 + .2 * n)  # bare pinkish skin below, grey down above
        wing = smoothstep(.010, .017, np.abs(c.x)) * smoothstep(-.036, -.020, c.z) * smoothstep(.018, .006, c.z) * smoothstep(.012, .024, c.y) * smoothstep(.052, .046, c.y)
        col = mix(col, mix('#3f5f8d', '#6f93bd', st), wing)
        c.rgb = col * (.82 + .36 * st)[:, None]
        c.height = st * .0007
        c.rough[:] = .9
    s.paint = down

    def bill(inside):
        def paint(c):
            lip = smoothstep(.0068, .0086, np.abs(c.x)) * smoothstep(.050, .044, c.z)
            col = mix('#3a3431', '#e8d9b0', lip)  # pale corners that the parents can see in the dark of the nest
            c.rgb = mix(col, '#d8505a', smoothstep(.25, .6, inside * c.N[:, 1]) * (1 - .5 * lip))
            c.rough[:] = .55
        return paint
    m = a.solid('upper', bill(-1), tris=260, res=60, detail=1.6)
    m.add(Loft([[0, .0690, .0330, .0108, .0040], [0, .0685, .0430, .0088, .0032], [0, .0675, .0545, .0026, .0016]], n=50), bone='head', tag='b')
    m = a.solid('lower', bill(1), tris=260, res=60, detail=1.6)
    m.add(Loft([[0, .0635, .0330, .0104, .0032], [0, .0635, .0430, .0084, .0026], [0, .0640, .0535, .0024, .0012]], n=50), bone='jaw', tag='b')
    a.ball('throat', (0, .0662, .0385), (.0084, .0046, .0060), 'head', lambda c: (setattr(c, 'rgb', mix('#7e1f2a', '#d8505a', .5 + .5 * c.N[:, 2])), c.rough.__setitem__(slice(None), .5)), n=8, detail=1.2)
    for q, _ in both():
        a.eye((q * .0108, .0705, .0335), .0027, (q, .1, .25), iris='#241a14', pupil='black')

    def doze(t, p):
        w = np.sin(2 * np.pi * t)
        p.move('body', y=.0010 * w)
        p.rot('neck', x=58 + 1.5 * w)
        p.rot('head', x=-46)

    def beg(t, p):  # stretched up, trembling, the bill as wide open as it goes
        w, q = np.sin(2 * np.pi * t), np.sin(2 * np.pi * 7 * t)
        p.move('body', y=.006 + .002 * w)
        p.rot('neck', x=-14 + 5 * w, z=6 * np.sin(2 * np.pi * t + 1))
        p.rot('head', x=-50 + 5 * w, z=2.5 * q)
        p.rot('jaw', x=44 + 5 * q)
    a.animate(doze, seconds=2.4, fps=8)
    a.clip('eat', beg, seconds=1.2, fps=24)
    a.save()


def acorn():
    a = Animal('acorn', tex=256)
    s = a.solid('nut', None, tris=500, res=70, detail=1.4)
    s.add(Loft([[0, 0, -.0070, .0052], [0, 0, .0000, .0060], [0, 0, .0070, .0046], [0, 0, .0104, .0010]], n=60), tag='nut')
    s.add(Loft([[0, 0, -.0098, .0030], [0, 0, -.0075, .0064], [0, 0, -.0040, .0068]], n=50), k=.0006, tag='cup')

    def paint(c):
        n = noise(c.P, 700, 3)
        cup = c.tag('cup', .0006)
        c.rgb = mix(mix('#5d3a1c', '#8a5d2e', streaks(c.P, [0, 0, 1], 900, 8)), mix('#8d8171', '#b3a892', n), cup)
        c.height = n * .0004 * cup
        c.rough[:] = .4 + .5 * cup
    s.paint = paint
    a.animate(still, seconds=1, fps=2)
    a.save()


def peanut():
    a = Animal('peanut', tex=256)
    s = a.solid('shell', None, tris=600, res=70, detail=1.4)
    s.add(Loft([[0, 0, -.0200, .0020], [0, 0, -.0125, .0078], [0, 0, .0000, .0060], [0, 0, .0120, .0082], [0, 0, .0195, .0022]], n=70), tag='shell')

    def paint(c):
        turn = np.arctan2(c.x, c.y)
        net = np.maximum(np.cos(turn * 5) ** 8, np.cos(c.z * 700 + np.sin(turn * 5) * .8) ** 8)
        c.rgb = mix('#b58b55', '#dcbc88', net) * (.85 + .3 * noise(c.P, 500, 2))[:, None]
        c.height = net * .0005
        c.rough[:] = .9
    s.paint = paint
    a.animate(still, seconds=1, fps=2)
    a.save()


for name in sys.argv[1:]:
    {'florida_scrub_jay_nest': nest, 'florida_scrub_jay_young': young, 'acorn': acorn, 'peanut': peanut}[name]()
