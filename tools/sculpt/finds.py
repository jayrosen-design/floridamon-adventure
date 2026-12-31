"""What a sandhill crane has in its bill: a tawny mole cricket from the ground, and the dry grass it throws about when it dances.
Usage: finds.py <tawny_mole_cricket|grass_tuft> ...      writes out/<id>.glb
The mole cricket follows UF/IFAS EENY-235 and the photos in it: a dark pronotum, a yellowish brown body, forelegs like shovels."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import *  # noqa: E402,F403


def cricket():
    a = Animal('tawny_mole_cricket', tex=512)
    for q, L in both():
        a.bone(f'dig{L}', 'root', (q * .0035, .0052, .0085))
        a.bone(f'kick{L}', 'root', (q * .0030, .0048, -.0030))
    s = a.solid('body', None, tris=1500, res=130, detail=1.6)
    s.add(Loft([[0, .0052, -.0185, .0016, .0014], [0, .0054, -.0140, .0036, .0032], [0, .0056, -.0070, .0041, .0037], [0, .0058, .0000, .0038, .0035]]), k=.0012, tag='belly')
    s.add(Loft([[0, .0062, -.0010, .0036, .0034], [0, .0066, .0035, .0045, .0043], [0, .0064, .0082, .0040, .0038], [0, .0060, .0104, .0026, .0025]]), k=.0008, tag='neck')
    s.add(Ellipsoid((0, .0056, .0122), (.0028, .0025, .0033)), k=.0006, tag='head')
    for q, L in both():
        s.add(Loft([[q * .0030, .0048, .0088, .0017, .0019], [q * .0062, .0040, .0112, .0019, .0024], [q * .0068, .0030, .0142, .0013, .0022]]), bone=f'dig{L}', k=.0005, tag='shovel')
        s.add(Loft([[q * .0028, .0050, -.0030, .0014, .0016], [q * .0066, .0066, -.0072, .0014, .0018], [q * .0080, .0046, -.0112, .0006, .0007]]), bone=f'kick{L}', k=.0005, tag='thigh')

    def paint(c):
        n, fine = noise(c.P, 420, 3), noise(c.P, 1500, 2)
        rings = smoothstep(.25, .5, np.abs((c.z * 480) % 1 - .5)) * c.tag('belly', .0006)
        c.rgb = mix(mix('#8a6236', '#c39a5c', n), '#6d4a27', rings * .5)
        c.rgb = mix(c.rgb, mix('#3e2a1b', '#6b4b30', fine), c.tag('neck', .0008) * .95)
        c.rgb = mix(c.rgb, '#5a3e26', c.tag('head', .0006) * .8)
        c.rgb = mix(c.rgb, mix('#7c5429', '#b2813f', n), np.maximum(c.tag('shovel', .0004), c.tag('thigh', .0004)))
        c.height = .00012 * fine
        c.rough[:] = .55
    s.paint = paint

    def wing(c):
        c.rgb = mix('#6d4f2c', '#b99663', noise(c.P, 300, 2)) * (.75 + .35 * smoothstep(.2, .5, np.abs((c.u * 7) % 1 - .5)))[:, None]
        c.rough[:] = .5
    for q, L in both():
        v = np.linspace(0, 1, 4)[None, :, None]
        A, B = (spline(np.array(e, float) * [q, 1, 1], 9)[0][:, None] for e in ([[.0002, .0102, -.0008], [.0002, .0096, -.0070], [.0004, .0082, -.0125]], [[.0036, .0086, -.0010], [.0043, .0074, -.0062], [.0020, .0076, -.0125]]))
        a.sheet(f'wing{L}', A * (1 - v) + B * v, 'root', wing, (0, 1, 0), thickness=.0002)
        a.tube(f'feeler{L}', [[q * .0010, .0066, .0150, .00028], [q * .0032, .0086, .0195, .00022], [q * .0060, .0084, .0225, .00012]], 'root', wing, sides=4, segments=5)
        a.tube(f'tail{L}', [[q * .0008, .0056, -.0180, .00034], [q * .0026, .0060, -.0235, .00016]], 'root', wing, sides=4, segments=3)
        a.tube(f'shin{L}', [[q * .0080, .0046, -.0112, .0006], [q * .0086, .0012, -.0150, .0005], [q * .0092, .0004, -.0180, .0002]], f'kick{L}', wing, sides=5, segments=4)
        a.tube(f'mid{L}', [[q * .0030, .0044, .0020, .0008], [q * .0072, .0052, .0004, .0006], [q * .0084, .0006, -.0014, .0003]], 'root', wing, sides=5, segments=5)
        a.eye((q * .0018, .0066, .0138), .0007, (q * .6, .4, .6), bone='root', iris='#1a120c', pupil='round')

    def struggle(t, p):
        for q, L in both():
            p.rot(f'dig{L}', y=q * 16 * np.sin(2 * np.pi * (t + .25 * q)))
            p.rot(f'kick{L}', x=14 * np.sin(2 * np.pi * (t + .25 * q)))
    a.animate(struggle, seconds=.6, fps=12)
    a.save()


def tuft():
    """Dry stems that hold together at one end, as they do when a bill has pulled them out."""
    a = Animal('grass_tuft', tex=256)
    rng = np.random.default_rng(4)

    def paint(c):
        c.rgb = mix(mix('#8d7a45', '#d8c58a', noise(c.P, 60, 2)), '#7f8f4a', .5 * smoothstep(.7, 1, c.v))
        c.rough[:] = .85
    for i in range(13):
        side, up, long = rng.uniform(-1, 1), rng.uniform(-.6, 1), rng.uniform(.10, .19)
        root = np.array([rng.uniform(-.006, .006), rng.uniform(-.004, .004), rng.uniform(-.035, -.015)])
        tip = root + long * np.array([.55 * side, .5 * up, .8])
        mid = (root + tip) / 2 + np.array([-.10 * side, .16, 0]) * long
        a.tube(f'stem{i}', [[*root, .0022], [*mid, .0032], [*tip, .0008]], 'root', paint, sides=3, segments=5, flat=.35)
    a.animate(lambda t, p: p.move('root', y=0), seconds=1, fps=2)
    a.save()


for name in sys.argv[1:]:
    {'tawny_mole_cricket': cricket, 'grass_tuft': tuft}[name]()
