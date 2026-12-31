"""What a free-tailed bat catches: a corn earworm moth and a June beetle, for their pictures in the field guide.
Usage: night.py <corn_earworm|june_beetle> ...      writes out/<id>.glb
The moth follows UF/IFAS EENY-145: forewings yellowish brown with a small dark spot and a darker band, hind wings cream with a blackish edge. The beetle follows UF/IFAS EENY-045: 12 to 25 mm, oblong, glossy, reddish brown."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import *  # noqa: E402,F403


def moth():
    a = Animal('corn_earworm', tex=1024)
    s = a.solid('body', None, tris=2600, res=150, detail=1.6)
    s.add(Loft([[0, .0040, -.0100, .0006, .0006], [0, .0042, -.0075, .0017, .0016], [0, .0044, -.0035, .0022, .0021], [0, .0046, .0000, .0022, .0022]]), k=.0010, tag='tail')
    s.add(Loft([[0, .0046, -.0010, .0022, .0022], [0, .0049, .0025, .0031, .0030], [0, .0048, .0055, .0024, .0023]]), k=.0010, tag='fur')
    s.add(Ellipsoid((0, .0046, .0072), (.0018, .0016, .0016)), k=.0006, tag='head')

    def paint(c):
        n, fine = noise(c.P, 500, 3), noise(c.P * [1, 1, .35], 2600, 2)
        c.rgb = mix(mix('#a5834f', '#d6bd8b', n), '#7d6038', .45 * fine)
        c.rgb = mix(c.rgb, '#8b6c42', .35 * c.tag('tail', .001) * smoothstep(.2, .5, np.abs((c.z * 520) % 1 - .5)))
        c.height = .00022 * fine
        c.rough[:] = .95
    s.paint = paint

    def fore(c):
        u = np.sin(c.u * np.pi / 2)  # how far out on the wing, 0 to 1
        n = noise(c.P, 420, 3)
        c.rgb = mix(mix('#b08d55', '#dcc592', n), '#8d6f40', .35 * smoothstep(.35, .5, np.abs((c.v * 9) % 1 - .5)))
        band = np.exp(-(((u - .76 - .03 * np.sin(c.v * 9)) / .055) ** 2))
        c.rgb = mix(c.rgb, '#6f5531', .7 * band)
        c.rgb = mix(c.rgb, '#7a5e37', .4 * np.exp(-(((u - .33 - .03 * np.sin(c.v * 8)) / .02) ** 2)))
        c.rgb = mix(c.rgb, '#3d2c1a', .95 * smoothstep(.055, .03, np.hypot((u - .54) * 1.2, (c.v - .36) * .75)))
        c.rgb = mix(c.rgb, '#8f7143', smoothstep(.96, 1, u))
        c.rough[:] = .9

    def hind(c):
        u = np.sin(c.u * np.pi / 2)
        c.rgb = mix(mix('#e9dfc4', '#d8c9a4', noise(c.P, 500, 2)), '#3c3225', .9 * smoothstep(.60, .78, u + .05 * np.sin(c.v * 7)))
        c.rgb = mix(c.rgb, '#4a3d2b', .7 * smoothstep(.05, .025, np.hypot((u - .46) * 1.1, (c.v - .45) * .7)))
        c.rgb = mix(c.rgb, '#e2d6b6', smoothstep(.95, .99, u))
        c.rough[:] = .9

    def horn(c):
        c.rgb = np.broadcast_to(np.array([.42, .32, .2], np.float32), c.rgb.shape).copy()
        c.rough[:] = .8

    along = np.sin(np.linspace(0, np.pi / 2, 19))  # close together at the tip
    for q, L in both():
        def wing(front, rear, lift):
            A, B = (np.stack([np.interp(along, np.linspace(0, 1, 60), line) for line in spline(np.array(e, float) * [q, 1, 1], 60)[0].T], 1)[:, None] for e in (front, rear))
            v = np.linspace(0, 1, 7)[None, :, None]
            P = A * (1 - v) + B * v
            mid = P.mean(axis=1, keepdims=True)
            P = mid + (P - mid) * np.sqrt(1 - np.clip((along - .72) / .285, 0, 1) ** 2)[:, None, None]  # a round tip
            P[..., 1] += lift * np.sin(np.pi * v[..., 0]) * (.3 + along[:, None])
            return P
        a.sheet(f'hind{L}', wing([[.0016, .0054, .0014], [.0080, .0060, .0010], [.0148, .0064, -.0028]], [[.0014, .0052, -.0030], [.0066, .0054, -.0092], [.0132, .0060, -.0088]], .0004), 'root', hind, (0, 1, 0), thickness=.00012)
        a.sheet(f'fore{L}', wing([[.0018, .0062, .0046], [.0100, .0080, .0074], [.0198, .0088, .0068]], [[.0016, .0058, .0004], [.0090, .0070, -.0020], [.0176, .0080, -.0012]], .0005), 'root', fore, (0, 1, 0), thickness=.00014)
        a.tube(f'feeler{L}', [[q * .0008, .0056, .0084, .00016], [q * .0040, .0072, .0128, .00012], [q * .0076, .0076, .0150, .00007]], 'root', horn, sides=4, segments=8)
        for i, (z, out, back) in enumerate([(.0050, .0050, .0040), (.0026, .0058, .0000), (.0004, .0056, -.0050)]):
            a.tube(f'leg{i}{L}', [[q * .0012, .0030, z, .00034], [q * out * .7, .0026, z + back * .4, .00026], [q * out, .0004, z + back, .00014]], 'root', horn, sides=5, segments=5)
        a.eye((q * .0014, .0050, .0078), .00055, (q * .8, .2, .5), bone='root', iris='#3a5a3c', pupil='black')
    a.animate(lambda t, p: p.move('root', y=0), seconds=1, fps=2)
    a.save()


def beetle():
    a = Animal('june_beetle', tex=1024)
    s = a.solid('body', None, tris=3600, res=170, detail=1.6)
    s.add(Loft([[0, .0062, -.0112, .0020, .0014], [0, .0066, -.0080, .0050, .0044], [0, .0068, -.0030, .0057, .0052], [0, .0066, .0022, .0052, .0046]]), k=.0010, tag='wings')
    s.add(Loft([[0, .0064, .0020, .0050, .0043], [0, .0062, .0048, .0044, .0036], [0, .0058, .0070, .0028, .0023]]), k=.0004, tag='neck')
    s.add(Ellipsoid((0, .0056, .0082), (.0023, .0016, .0019)), k=.0003, tag='head')

    def paint(c):
        n, dots = noise(c.P, 260, 2), noise(c.P, 1500, 2)
        c.rgb = mix(mix('#5a2512', '#8f4320', n), '#3f190c', .25 * smoothstep(.45, .8, dots))
        c.rgb = mix(c.rgb, '#45190c', np.maximum(c.tag('neck', .0004) * .6, c.tag('head', .0004) * .8))
        seam = smoothstep(.00035, .0001, np.abs(c.x)) * c.tag('wings', .0004) * (c.y > .0070)
        under = smoothstep(.0052, .0040, c.y)
        c.rgb = mix(mix(c.rgb, '#20100a', seam), '#b07a45', .55 * under)
        c.height = .00003 * dots - .00025 * seam
        c.rough[:] = .3 + .4 * under
    s.paint = paint

    def leg(c):
        c.rgb = mix('#6a3018', '#93502a', noise(c.P, 400, 2))
        c.rough[:] = .4
    for q, L in both():
        for i, (z, out, back, long) in enumerate([(.0046, .0082, .0036, 1), (.0004, .0100, -.0010, 1), (-.0036, .0094, -.0072, 1.1)]):
            a.tube(f'thigh{i}{L}', [[q * .0030, .0036, z, .0010], [q * out * .66, .0050, z + back * .35, .0009], [q * out * .92, .0034, z + back * .7, .0006]], 'root', leg, sides=6, segments=6)
            a.tube(f'foot{i}{L}', [[q * out * .92, .0034, z + back * .7, .0006], [q * out, .0008, z + back, .0004], [q * (out + .0016 * long), .0004, z + back * 1.35, .00018]], 'root', leg, sides=5, segments=5)
        a.tube(f'horn{L}', [[q * .0014, .0058, .0092, .0003], [q * .0030, .0066, .0108, .00024]], 'root', leg, sides=5, segments=4)
        for k in (-1, 0, 1):  # the club of an antenna is a little fan of three leaves
            a.tube(f'fan{k}{L}', [[q * .0030, .0066, .0108, .0003], [q * (.0044 + .0004 * k), .0070 + .0006 * k, .0122 - .0005 * k, .00034], [q * (.0050 + .0006 * k), .0072 + .0009 * k, .0130 - .0008 * k, .00014]], 'root', leg, sides=5, segments=4, flat=.4)
        a.eye((q * .0021, .0060, .0086), .0006, (q * .8, .4, .5), bone='root', iris='#120a06', pupil='black')
    a.animate(lambda t, p: p.move('root', y=0), seconds=1, fps=2)
    a.save()


for name in sys.argv[1:]:
    {'corn_earworm': moth, 'june_beetle': beetle}[name]()
