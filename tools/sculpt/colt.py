"""The young of the sandhill crane, a colt of some five weeks: half as tall as its parents, all legs, cinnamon down with the first gray feathers on back and wings.
Usage: colt.py      writes out/sandhill_crane_young.glb
Looks follow the UF/IFAS sheet WEC448, Animal Diversity Web and field photos (iNaturalist). Its size at this age is an estimate between a hatchling and a young bird that can fly at about ten weeks."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import *  # noqa: E402,F403

a = Animal('sandhill_crane_young')
HIP, HOCK, SOLE = (.030, .238, -.006), (.031, .124, -.026), (.033, .010, -.002)
a.bone('body', 'root', (0, .262, 0))
a.bone('neck0', 'body', (0, .300, .062))
a.bone('neck1', 'neck0', (0, .348, .090))
a.bone('neck2', 'neck1', (0, .400, .096))
a.bone('head', 'neck2', (0, .446, .098))
a.bone('jaw', 'head', (0, .447, .124))
a.bone('tail', 'body', (0, .268, -.098))
for q, L in both():
    a.bone(f'wing{L}', 'body', (q * .046, .302, .044))
    a.bone(f'leg{L}', 'body', (q * HIP[0], *HIP[1:]))
    a.bone(f'shin{L}', f'leg{L}', (q * HOCK[0], *HOCK[1:]))
    a.bone(f'foot{L}', f'shin{L}', (q * SOLE[0], *SOLE[1:]))

UP = (0, 1, -.25)
s = a.solid('body', None, tris=4200, res=190, detail=1.2)
s.add(Loft([[0, .268, -.142, .010, .009], [0, .272, -.112, .032, .026, .028], [0, .273, -.062, .053, .045, .050], [0, .270, .000, .061, .051, .060], [0, .280, .046, .053, .046, .054], [0, .306, .078, .034, .033, .036], [0, .332, .090, .0225, .022, .023]], up=UP),
      bone=['tail', 'tail', 'body', 'body', 'body', 'neck0', 'neck0'], k=.02, tag='torso')
s.add(Loft([[0, .318, .082, .0250, .025], [0, .350, .094, .0180, .018], [0, .396, .097, .0145, .0145], [0, .440, .096, .0160, .016]], up=(0, 0, 1)), bone=['neck0', 'neck1', 'neck2', 'head'], k=.018, tag='neck')
s.add(Ellipsoid((0, .457, .102), (.0205, .0200, .0275)), bone='head', k=.012, tag='head')
s.add(Ellipsoid((0, .450, .124), (.0125, .0120, .0140)), bone='head', k=.010, tag='face')
for q, L in both():  # the wing is still a small paddle that hangs at the side
    s.add(Loft([[q * .047, .304, .046, .012, .016], [q * .060, .284, .010, .012, .027], [q * .059, .268, -.040, .010, .025], [q * .046, .262, -.084, .005, .013]], up=UP), bone=f'wing{L}', k=.008, tag='wing')
    s.add(Loft([[q * .032, .250, .002, .026, .032], [q * .031, .206, -.008, .0190, .0220], [q * .031, .166, -.018, .0105, .0115], [q * .031, .146, -.022, .0065, .0070]]), bone=['body', f'leg{L}', f'leg{L}', f'leg{L}'], k=.02, tag='thigh')
s.displace(lambda P: .0016 * (noise(P, 70, 3) - .5) + .0022 * (streaks(P, [0, -.55, -.8], 210, 6) - .5) * smoothstep(.44, .40, P[:, 1]))


def down(c):
    n, fine = noise(c.P, 26, 3), noise(c.P, 150, 2)
    st = streaks(c.P, [0, -.55, -.8], 330, 7)
    u, v = c.uv('torso')
    h, edge, cid = scales(u, v, 17, 7)
    top = smoothstep(.62, .20, np.abs(v)) * smoothstep(.40, .34, c.y)
    col = mix('#a3774f', '#bd9166', n)
    col = mix(col, '#e0c6a0', smoothstep(.62, .95, np.abs(v)) * smoothstep(.34, .29, c.y) * .8)  # pale below
    col = mix(col, '#664329', top * .75)
    head = np.maximum(c.tag('head', .010), c.tag('face', .010))
    neck = smoothstep(.315, .345, c.y)
    col = mix(col, mix('#98693f', '#b3855a', n), neck)
    col = mix(col, '#6f4a2c', neck * smoothstep(.094, .080, c.z))  # a dark line down the nape
    col = mix(col, '#d3b48c', neck * smoothstep(.104, .116, c.z) * (1 - head) * .7)
    col = mix(col, mix('#7f5230', '#6b4226', fine), head * smoothstep(.455, .466, c.y))
    col = mix(col, '#d8b27f', head * smoothstep(.452, .442, c.y) * .8)
    # the first gray feathers, each with a rusty edge
    wing = c.tag('wing', .005)
    gray = np.clip(np.maximum(wing * smoothstep(.066, .036, c.z), top * smoothstep(.052, .020, c.z) * smoothstep(-.135, -.100, c.z)), 0, 1) * smoothstep(.22, .46, cid * .5 + n * .6)
    col = mix(col, mix(mix('#7f8184', '#9b9da0', cid), '#a96f3f', smoothstep(.55, .95, edge)), gray * .88)
    col = mix(col, '#8c5c33', c.tag('thigh', .006) * smoothstep(.215, .150, c.y) * .5)
    c.rgb = col * (.84 + .20 * st + .12 * fine)[:, None]
    c.height = st * .0011 + h * .0009 * gray
    c.rough[:] = .9


s.paint = down


def shanks(c):
    ring = np.sin(c.y * 1500) * .5 + .5
    c.rgb = mix(mix('#4d463f', '#6b6157', noise(c.P, 60, 2)), '#8a7a69', band(c.y, .124, .010, .010) * .5) * (.86 + .14 * ring)[:, None]
    c.rough[:] = .7


for q, L in both():  # legs much too long and too thick for the rest of it, with big hocks
    a.tube(f'shank{L}', [[q * .031, .158, -.020, .0062], [q * .031, .140, -.0235, .0066], [q * HOCK[0], HOCK[1], HOCK[2], .0088], [q * .0315, .106, -.0225, .0068], [q * .032, .060, -.012, .0056], [q * .033, .022, -.003, .0062], [q * .033, .010, -.001, .0058]],
           [f'leg{L}', f'leg{L}', f'shin{L}', f'shin{L}', f'shin{L}', f'foot{L}', f'foot{L}'], shanks, sides=8, segments=16)
    for i, (dx, dz) in enumerate([(-.017, .044), (.002, .056), (.021, .042), (.001, -.016)]):
        a.tube(f'toe{L}{i}', [[q * .033, .009, 0, .0052], [q * (.033 + dx * .5), .0068, dz * .5, .0044], [q * (.033 + dx), .0036, dz, .0022]], f'foot{L}', shanks, sides=6, segments=5)


def bill(c):
    k = np.clip((c.z - .126) / .046, 0, 1)
    c.rgb = mix(mix('#d59a86', '#b98270', noise(c.P, 200, 2)), '#4d4742', smoothstep(.30, .85, k))
    c.rough[:] = .45


up_ = a.solid('bill', bill, tris=420, res=70, detail=2.0)
up_.add(Loft([[0, .4530, .118, .0085, .0068], [0, .4505, .134, .0062, .0052], [0, .4465, .154, .0040, .0034], [0, .4425, .172, .0014, .0013]], n=64), bone='head')
low = a.solid('lower', bill, tris=260, res=60, detail=1.6)
low.add(Loft([[0, .4455, .118, .0072, .0036], [0, .4425, .136, .0052, .0028], [0, .4400, .154, .0034, .0022], [0, .4390, .169, .0012, .0010]], n=64), bone='jaw')
for q, L in both():
    a.eye((q * .0168, .4590, .1130), .0050, (q, .10, .40), iris='#4a3020', pupil_size=.6)

TAU = 2 * np.pi
sin, cos = np.sin, np.cos


def ease(t, *keys):
    """A value that runs smoothly from key to key: (time, value), ..."""
    ts, vs = zip(*keys)
    i = int(np.clip(np.searchsorted(ts, t, 'right') - 1, 0, len(ts) - 2))
    w = np.clip((t - ts[i]) / (ts[i + 1] - ts[i]), 0, 1)
    return vs[i] + (vs[i + 1] - vs[i]) * w * w * (3 - 2 * w)


def sink(p, dy, lean=0.0):
    """Lowers the body while the feet stay."""
    p.move('body', y=-dy)
    p.rot('body', x=lean)
    for _, L in both():
        p.step(f'leg{L}', f'shin{L}', f'foot{L}', dz=0, dy=dy)
        p.rot(f'leg{L}', x=-lean)


def nod(p, k, side=0.0):
    """The bill goes to the ground. k: 0 upright, 1 down."""
    sink(p, .062 * k, 36 * k)
    p.rot('neck0', x=62 * k, y=side)
    p.rot('neck1', x=32 * k, y=side)
    p.rot('neck2', x=2 * k)
    p.rot('head', x=-30 * k)


def idle(t, p):
    w = sin(TAU * t)
    turn = ease(t, (0, 0), (.08, 1), (.30, 1), (.38, -.7), (.62, -.7), (.70, .3), (.92, .3), (1, 0))
    p.rot('neck1', y=14 * turn)
    p.rot('head', y=26 * turn, x=2 * sin(TAU * 2 * t))
    p.rot('body', x=.8 * w)
    p.rot('tail', y=6 * sin(TAU * 3 * t) * ease(t, (0, 0), (.4, 0), (.5, 1), (.6, 0), (1, 0)))
    for q, L in both():
        p.rot(f'wing{L}', z=q * (1.5 + 1.5 * w))


def move(t, p):
    p.move('body', y=-.007 + .005 * cos(TAU * 2 * t), z=0)
    bob = sin(TAU * 2 * t)
    p.rot('body', x=3 + 1.5 * bob, z=2.5 * sin(TAU * t))
    p.rot('neck0', x=10 - 7 * bob)
    p.rot('neck1', x=-4 + 5 * bob)
    p.rot('head', x=-9 + 4 * bob)
    for q, L in both():
        dz, dy = gait(t, 0 if q > 0 else .5, .19, .045, .58)
        p.step(f'leg{L}', f'shin{L}', f'foot{L}', dz=dz, dy=dy + .006, toe=22 * smoothstep(.004, .04, dy))
        p.rot(f'wing{L}', z=q * (5 + 3 * bob))


def eat(t, p):
    k = ease(t, (0, 0), (.14, 1), (.24, .72), (.32, 1.02), (.42, .74), (.50, 1), (.64, 0), (1, 0))
    nod(p, k, 5 * sin(TAU * t))
    p.rot('jaw', x=14 * ease(t, (0, 0), (.10, 0), (.14, 1), (.18, 0), (.64, 0), (.70, 1), (.78, 0), (1, 0)))


def beg(t, p):
    """Neck up, bill open, the small wings shivering."""
    q0 = sin(TAU * 2 * t)
    p.rot('body', x=-9)
    for _, L in both():
        p.rot(f'leg{L}', x=9)
    p.rot('neck0', x=-10 + 3 * q0)
    p.rot('neck1', x=-2 - 3 * q0)
    p.rot('head', x=-24 + 5 * q0, y=6 * sin(TAU * t))
    p.rot('jaw', x=15 + 8 * q0)
    for q, L in both():
        p.rot(f'wing{L}', z=q * (26 + 9 * sin(TAU * 6 * t + q)), y=q * -8)


def hide(t, p):
    """Flat on the ground, the neck stretched out, only the breath moves it."""
    w = sin(TAU * t)
    sink(p, .185, 0)
    p.move('body', y=-.185 + .0012 * w)
    p.rot('neck0', x=98)
    p.rot('neck1', x=2)
    p.rot('neck2', x=-14)
    p.rot('head', x=-84)
    for q, L in both():
        p.rot(f'wing{L}', z=q * 3)


def rest(t, p):
    """Down on its folded legs, the neck drawn in and the bill on its breast."""
    w = sin(TAU * t)
    sink(p, .170, 0)
    p.move('body', y=-.170 + .0020 * w)
    p.rot('neck0', x=-44 + .6 * w)
    p.rot('neck1', x=30)
    p.rot('neck2', x=52)
    p.rot('head', x=-16)


def doze(t, p):
    """Asleep on its feet in the shallow water, the neck drawn in and the bill sunk on its breast."""
    w = sin(TAU * t)
    sink(p, .012, 0)
    p.move('body', y=-.012 + .0018 * w, x=.002 * w)
    p.rot('neck0', x=-40 + .8 * w)
    p.rot('neck1', x=30)
    p.rot('neck2', x=50)
    p.rot('head', x=-6 + 1.5 * w)


def hop(t, p):
    """It dances too: a crouch, a leap with both stubs out, and a bow that is much too deep."""
    fly = np.clip((t - .20) / .30, 0, 1)
    high = .20 * 4 * fly * (1 - fly)
    low = ease(t, (0, 0), (.15, .06), (.21, 0), (.49, 0), (.56, .05), (.66, .02), (.90, .02), (1, 0))
    bow = ease(t, (0, 0), (.58, 0), (.74, .8), (.80, .8), (.95, 0), (1, 0))
    sink(p, low + .035 * bow, 26 * bow - 12 * sin(np.pi * fly))
    p.move('body', y=high - low - .035 * bow)
    if 0 < fly < 1:
        for q, L in both():
            p.rot(f'leg{L}', x=30 * sin(np.pi * fly) * (1 if q > 0 else .3))
            p.rot(f'shin{L}', x=-44 * sin(np.pi * fly))
            p.rot(f'foot{L}', x=30 * sin(np.pi * fly))
    p.rot('neck0', x=46 * bow - 8 * sin(np.pi * fly))
    p.rot('neck1', x=30 * bow)
    p.rot('head', x=-10 * bow - 14 * sin(np.pi * fly))
    for q, L in both():
        p.rot(f'wing{L}', z=q * (62 * ease(t, (0, 0), (.14, .8), (.26, .3), (.34, 1.1), (.42, .4), (.50, 1), (.80, .7), (.95, 0), (1, 0))), y=q * -20 * ease(t, (0, 0), (.14, 1), (.85, 1), (1, 0)))


a.animate(idle, seconds=6, fps=12)
a.clip('move', move, seconds=.62, fps=36, speed=.19 / (.58 * .62))
a.clip('eat', eat, seconds=2.4, fps=20)
a.clip('beg', beg, seconds=1.1, fps=30)
a.clip('hide', hide, seconds=3, fps=6)
a.clip('rest', rest, seconds=4, fps=6)
a.clip('doze', doze, seconds=4, fps=6)
a.clip('hop', hop, seconds=1.5, fps=28)
a.save()
