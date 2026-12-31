"""Insects that come in swarms or sit on many plants at once: few bones and few triangles.
Usage: swarm.py <id> [<id> ...]      writes out/<id>.glb
Shapes and markings follow field photos (iNaturalist) and UF/IFAS Featured Creatures. Everything is in millimetres here. The feet stand on y = 0; what lives on water has its surface there.
The first pose (rest) has the wings spread, idle folds them, move beats them once."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from scipy.interpolate import PchipInterpolator  # noqa: E402
from scipy.spatial.transform import Rotation  # noqa: E402

from kit import *  # noqa: E402,F403
from kit.core import _grid  # noqa: E402
from shoal import Shoal  # noqa: E402

TAU = 2 * np.pi
SIDES = (('L', 1), ('R', -1))
sin, cos = (lambda t: np.sin(TAU * t)), (lambda t: np.cos(TAU * t))


def turn(p, bone, *steps):
    """Turns a bone about the axes of the whole animal, one step after another: turn(p, 'wingL', 'y', 80, 'x', -5)."""
    r = Rotation.identity()
    for axis, deg in zip(steps[::2], steps[1::2]):
        r = Rotation.from_euler(axis, deg, degrees=True) * r
    p.rot(bone, *r.as_euler('xyz', degrees=True))


def curve(points, n):
    return spline(points, n)[0]


class Bug:
    def __init__(self, id, size=1.0):
        self.a, self.k = Shoal(id), size * .001

    def bones(self, **at):
        """name=(parent, x, y, z). A name that ends in _ makes one on each side."""
        for name, (parent, *xyz) in at.items():
            for S, q in (SIDES if name.endswith('_') else (('', 1),)):
                self.a.bone(name.rstrip('_') + S, parent, np.array(xyz, float) * [q, 1, 1] * self.k)

    def pod(self, name, rows, bone, paint, along=12, around=10):
        """A round part along z. rows: z, height, half width, half height."""
        R = np.array(rows, float)
        knots = np.r_[0, np.cumsum(np.sqrt(np.hypot(np.diff(R[:, 0]), np.diff(R[:, 2]))))]
        R = PchipInterpolator(knots, R)(np.linspace(0, knots[-1], along))
        th = np.linspace(0, TAU, around + 1)
        w = np.maximum(R[:, 2:], .02)
        P = np.stack([w[:, :1] * np.sin(th), R[:, 1:2] + w[:, 1:] * np.cos(th), np.broadcast_to(R[:, :1], (along, around + 1))], -1)
        ends = [np.broadcast_to([0, R[i, 1], R[i, 0]], (1, around + 1, 3)) for i in (0, -1)]
        P = np.concatenate([ends[0], P, ends[1]]) * self.k
        g = _grid(P, closed_v=True)
        if (g[2] * (g[0] - np.repeat(P.mean(1), around + 1, 0))).sum() < 0:
            g = _grid(P, closed_v=True, flip=True)
        arc = np.concatenate([np.zeros((len(P), 1)), np.cumsum(np.linalg.norm(np.diff(P[..., :2], axis=1), axis=2), 1)], 1)
        side = np.minimum(arc, arc[:, -1:] - arc)
        comp = self.a._surf(name, [g], [1], bone, self.paint(paint), 1.0, None, 1.0)
        F = comp.mesh[1]
        self.a.lay(comp, name, np.stack([-P[..., 2], side - arc[:, -1:] / 4], -1).reshape(-1, 2), comp.mesh[0][F][:, :, 0].mean(1) > 0)

    def bead(self, name, at, r, bone, paint, n=5, m=8):
        """An eye on each side."""
        t, f = np.linspace(0, np.pi, n)[:, None], np.linspace(0, TAU, m + 1)[None]
        D = np.stack(np.broadcast_arrays(np.cos(t), np.sin(t) * np.cos(f), np.sin(t) * np.sin(f)), -1)
        for S, q in SIDES:
            g = _grid((np.array(at) + D * r) * [q, 1, 1] * self.k, closed_v=True, flip=q > 0)
            if (g[2] * (D.reshape(-1, 3) * [q, 1, 1])).sum() < 0:
                g = _grid((np.array(at) + D * r) * [q, 1, 1] * self.k, closed_v=True, flip=q < 0)
            comp = self.a._surf(f'{name}{S}', [g], [1], bone, self.paint(paint), 1.0, None, 1.0)
            F = comp.mesh[1]
            self.a.lay(comp, name, (D * r * self.k * 1.4)[..., 1:].reshape(-1, 2), D.reshape(-1, 3)[F][:, :, 0].mean(1) > 0)

    def limb(self, name, rows, bone, paint, sides=3, segments=6, piece='leg', long=8):
        """A leg or feeler on each side: x, y, z, thickness. All with the same piece wear the same strip of the picture. long: how much of the picture's length it gets, in mm. bone: ends in _ when each side has its own."""
        for S, q in SIDES:
            rows_ = np.array(rows, float) * [q, 1, 1, 1] * self.k
            comp = self.a.tube(f'{name}_leg{S}', rows_, bone[:-1] + S if bone.endswith('_') else bone, self.paint(paint), sides=sides, segments=segments)
            self.a.lay(comp, piece, np.stack([comp.mesh[3] * long, comp.mesh[4] * long * .15], 1) * self.k)

    def wing(self, name, hinge, front, back, bone, paint, nu=9, nv=4, opacity=1.0, camber=.3):
        """A wing on each side between two edges, given from the hinge outwards as (x, z)."""
        A, B = (curve([[x, 0, z] for x, z in e], nu) for e in (front, back))
        v = np.linspace(0, 1, nv)[None, :, None]
        P = A[:, None] * (1 - v) + B[:, None] * v
        P[..., 1] = camber * np.sin(np.pi * v[..., 0]) * np.sin(np.pi * np.linspace(0, 1, nu))[:, None] ** .5
        for S, q in SIDES:
            comp = self.a.sheet(f'{name}{S}', (P + hinge) * [q, 1, 1] * self.k, bone + S, self.paint(paint), (0, 1, 0), thickness=.05 * self.k, opacity=opacity)
            flat = comp.mesh[0][:, [0, 2]] * [q, 1]
            self.a.lay(comp, name, flat, np.arange(len(comp.mesh[1])) < len(comp.mesh[1]) // 2)

    def paint(self, f):
        def g(c):
            c.mm = c.P / self.k
            c.rough[:] = .5
            c.rgb = f(c)
        return g

    def finish(self, idle, move, seconds, beat, fps, idle_fps=8, speed=None):
        self.a.animate(idle, seconds=seconds, fps=idle_fps)
        self.a.clip('move', move, seconds=beat, fps=fps, speed=speed)
        self.a.save()


def plain(col, wild=.2, scale=2.0):
    return lambda c: mix(col, col, 0 * c.u) * (1 - wild / 2 + wild * noise(c.P * 1000, scale, 2))[:, None]


def lovebug():
    b = Bug('lovebug')
    b.bones(body=('root', 0, 2.1, 1.2), head=('body', 0, 2.0, 2.9), ab=('body', 0, 2.0, .2), wing_=('body', .75, 2.75, 1.5), legF_=('body', .4, 1.5, 2.2), legM_=('body', .6, 1.4, 1.2), legH_=('body', .5, 1.4, .4))
    black = '#1b191b'

    def back(c):  # the red back that every lovebug wears
        y = c.mm[:, 1] + .25 * (noise(c.mm, 1.3, 2) - .5)
        col = mix(black, '#a63414', smoothstep(1.95, 2.2, y))
        return mix(col, '#bd4a1c', smoothstep(2.7, 3.1, y) * .6)

    def rings(c):
        z = c.mm[:, 2]
        return mix(black, '#3b3638', smoothstep(.3, .0, np.abs((z * 1.55) % 1 - .5)) * .5)

    def smoke(c):
        x, z = np.abs(c.mm[:, 0]) - .75, c.mm[:, 2] - 1.5
        col = mix('#4a4648', '#2a272b', smoothstep(-1.2, .1, z))
        for (x0, z0), (x1, z1) in (((0, -.1), (6.2, -.25)), ((.8, -.25), (5.9, -1.0)), ((.6, -.5), (4.2, -1.95))):
            col = mix(col, '#17151a', smoothstep(.13, .05, np.abs(z - (z0 + (z1 - z0) * np.clip((x - x0) / (x1 - x0), 0, 1)))) * .8)
        return mix(col, '#121014', smoothstep(.25, .5, z + .02 * x))
    b.pod('head', [[4.3, 1.85, .1, .1], [4.1, 1.9, .5, .5], [3.55, 2.0, .68, .68], [3.0, 2.05, .42, .45], [2.75, 2.05, .2, .2]], 'head', plain(black), along=6, around=8)
    b.bead('eye', (.40, 2.12, 3.62), (.42, .50, .50), 'head', plain('#3a2420'), n=5, m=7)
    b.pod('thorax', [[2.95, 2.0, .1, .1], [2.7, 2.1, .6, .55], [1.9, 2.25, 1.0, .95], [.9, 2.25, .95, .98], [.2, 2.15, .55, .6], [-.05, 2.1, .1, .1]], 'body', back, along=9)
    b.pod('ab', [[.5, 2.0, .3, .4], [-.3, 1.95, .68, .72], [-1.8, 1.72, .68, .66], [-3.2, 1.52, .55, .55], [-4.1, 1.42, .42, .44], [-4.5, 1.4, .06, .06]], 'ab', rings, along=9, around=8)
    b.wing('wing', (.75, 2.75, 1.5), [(0, .15), (1.6, .42), (4.0, .30), (5.8, -.20), (6.6, -.95)], [(0, -.45), (1.6, -1.65), (4.0, -2.25), (5.6, -1.95), (6.55, -1.15)], 'wing', smoke, nu=8, nv=3)
    dark = plain(black, .3)
    b.limb('fore', [[.4, 1.5, 2.2, .20], [1.5, 2.1, 3.3, .17], [2.2, .8, 4.3, .13], [2.7, .08, 5.2, .10]], 'legF_', dark)
    b.limb('mid', [[.6, 1.4, 1.2, .20], [2.3, 2.1, 1.0, .17], [3.2, .7, .5, .13], [4.0, .08, .2, .10]], 'legM_', dark)
    b.limb('hind', [[.5, 1.4, .4, .20], [1.9, 2.3, -1.4, .20], [2.7, .8, -2.9, .16], [3.3, .08, -4.0, .10]], 'legH_', dark)
    b.limb('feeler', [[.16, 2.2, 4.1, .12], [.5, 2.5, 4.9, .11], [.7, 2.35, 5.4, .06]], 'head', dark, segments=3)

    def idle(t, p):
        for S, q in SIDES:  # the wings lie flat on the back, the left over the right
            turn(p, f'wing{S}', 'y', q * (84 + .8 * sin(2 * t)), 'x', -7 + (3 if q > 0 else 0))
        turn(p, 'head', 'y', 9 * sin(t), 'x', 4 * sin(2 * t))
        turn(p, 'ab', 'x', 1.5 * sin(2 * t + .2))
        turn(p, 'legFL', 'y', 5 * max(0, sin(2 * t)))

    def move(t, p):  # a slow flight with the tail hanging and the legs trailing
        turn(p, 'body', 'x', -28)
        turn(p, 'ab', 'x', -10)
        turn(p, 'head', 'x', 16)
        for S, q in SIDES:
            turn(p, f'wing{S}', 'x', 22 * cos(t), 'z', q * (12 + 52 * sin(t)))
            turn(p, f'legF{S}', 'z', -q * 20, 'x', 16)
            turn(p, f'legM{S}', 'z', -q * 34, 'x', 26)
            turn(p, f'legH{S}', 'z', -q * 18, 'x', 24)
    b.finish(idle, move, 4, 1 / 30, 300)


def dragonfly(id, size, thorax, tail, face, eye, membrane, idle, legs='#1d1814'):
    b = Bug(id, size)
    b.bones(body=('root', 0, 10, 2), head=('body', 0, 9.4, 9.6), ab0=('body', 0, 9.9, -3.6), ab1=('ab0', 0, 9.4, -14), fore_=('body', 1.7, 12.9, 3.4), hind_=('body', 1.7, 12.6, -.6), legF=('body', 0, 7.2, 6), legH=('body', 0, 7.2, 2.4))
    b.pod('head', [[13.5, 8.7, .3, .3], [13.0, 8.9, 1.5, 1.4], [11.8, 9.2, 2.3, 1.9], [10.4, 9.4, 2.0, 1.7], [9.4, 9.4, .5, .5]], 'head', face, along=7, around=8)
    b.bead('eye', (1.45, 10.1, 11.6), (1.75, 1.75, 2.0), 'head', eye, n=5, m=8)
    b.pod('thorax', [[9.4, 9.3, .4, .4], [8.4, 9.5, 1.6, 1.8], [5.5, 9.9, 2.5, 3.2], [1.5, 10.3, 2.7, 3.4], [-2.2, 10.2, 2.0, 2.3], [-4.4, 9.9, 1.2, 1.3]], 'body', thorax, along=9)
    b.pod('tail', [[-3.4, 9.9, 1.3, 1.3], [-5.5, 9.85, 1.55, 1.7], [-9, 9.65, 1.2, 1.25], [-14, 9.4, 1.05, 1.0], [-21, 9.0, 1.2, 1.05], [-27, 8.7, 1.1, .95], [-29.6, 8.5, .65, .6], [-30.5, 8.4, .1, .1]],
          lambda V, u, v: (lambda w: {'ab0': 1 - w, 'ab1': w})(smoothstep(-11, -17, V[:, 2] / b.k)), tail, along=15, around=7)
    b.wing('fore', (1.7, 12.9, 3.4), [(0, .3), (8, .8), (17, .55), (26, -.1), (31.5, -1.5), (33.3, -3.6)], [(0, -1.3), (5, -4.2), (13, -6.6), (22, -7.7), (29.5, -6.8), (33.0, -4.3)], 'fore', membrane('fore'), nu=9, nv=4, opacity=.4)
    b.wing('hind', (1.7, 12.6, -.6), [(0, .3), (8, .6), (16, .2), (25, -.9), (30.2, -2.4), (31.8, -4.4)], [(0, -4.6), (3.5, -9.6), (10, -11.0), (20, -9.8), (28, -8.0), (31.5, -5.2)], 'hind', membrane('hind'), nu=9, nv=4, opacity=.4)
    dark = plain(legs, .3)
    for name, bone, rows in (('fore', 'legF', [[1.2, 7.6, 6.6, .42], [3.3, 5.6, 8.0, .36], [1.9, 1.4, 6.6, .28], [1.6, .15, 6.4, .2]]), ('mid', 'legF', [[1.4, 7.4, 4.8, .42], [4.4, 5.6, 5.2, .36], [2.7, 1.4, 4.0, .28], [2.3, .15, 3.6, .2]]),
                             ('back', 'legH', [[1.4, 7.4, 2.4, .42], [4.8, 6.2, .8, .36], [3.2, 1.6, .0, .28], [2.8, .15, -.4, .2]])):
        b.limb(name, rows, bone, dark, segments=5)

    def move(t, p):  # four wings, the hind pair a quarter of a beat ahead
        for pair, lag in (('fore', 0), ('hind', .25)):
            for S, q in SIDES:
                turn(p, f'{pair}{S}', 'x', 16 * cos(t + lag), 'z', q * (6 + 32 * sin(t + lag)))
        turn(p, 'legF', 'x', -62)
        turn(p, 'legH', 'x', 52)
    b.finish(idle, move, 6, 1 / 30, 300)


def veins(c, name, dark='#3a2f22'):
    """The main veins and a hint of the net between them. Returns how dark a place is and where it lies: x out, z back from the front edge."""
    x, z = np.abs(c.mm[:, 0]) - 1.7, c.v
    lines = np.max([smoothstep(w, w * .35, np.abs(z - at - bend * (x / 33) ** 2)) * k for at, bend, w, k in ((.02, 0, .035, 1), (.14, -.05, .028, .9), (.36, .16, .020, .55), (.62, .10, .020, .45), (.97, 0, .03, .8))], 0)
    cells = np.maximum(smoothstep(.16, .05, np.abs((x * .62) % 1 - .5) * .9), 0) * .22
    return np.clip(lines + cells, 0, 1), x, z


def halloween_pennant():
    """Yellow wings with brown bands. The young male and the female are yellow and brown, old males turn red along the back; this one is in between."""
    brown, gold = '#35180c', '#e2a51e'

    def membrane(which):
        def f(c):
            v, x, z = veins(c, which)
            x = x + .9 * (noise(np.stack([x, z * 9, x * 0], 1), .30, 2) - .5) * 2.2
            col = mix(gold, '#d9b544', smoothstep(14, 32, x))
            col = mix(col, '#7a4a18', v * .55)

            def patch(x0, x1, z0, z1):
                return smoothstep(x0 - .6, x0 + .6, x) * smoothstep(x1 + .6, x1 - .6, x) * smoothstep(z0 - .07, z0 + .07, z) * smoothstep(z1 + .07, z1 - .07, z)
            spots = [(25, 28.4, -1, 2), (15.2, 19.8, -1, .72), (7.2, 10.0, .02, .42), (1.0, 3.0, -1, .5)] if which == 'fore' else [(23.6, 27.0, -1, 2), (12.8, 17.4, -1, .46), (10.6, 15.6, .60, .95), (4.6, 8.4, .30, .58), (3.4, 7.4, .72, .97), (1.0, 3.4, -1, .30)]
            for s in spots:
                col = mix(col, brown, patch(*s))
            return mix(col, '#c2452c', smoothstep(.10, .05, np.abs(z - .06)) * smoothstep(28.8, 29.4, x) * smoothstep(32.2, 31.6, x))  # a red mark near the tip
        return f

    def thorax(c):
        x, y, z = c.mm.T
        n = noise(c.mm, .8, 2)
        col = mix('#4a2a16', '#a9701f', smoothstep(.45, .62, n + .15 * smoothstep(1.2, .2, np.abs(x)) * (y > 10)))
        return mix(col, '#d99a2c', smoothstep(.28, .15, np.abs((z * .30 + y * .08) % 1 - .5)) * smoothstep(12.4, 11.2, y) * .75)

    def tail(c):
        x, y, z = c.mm.T
        top = smoothstep(.62, .3, np.abs(x)) * smoothstep(8.6, 9.6, y + .04 * (z + 30))
        col = mix('#201713', '#d06a24', top * smoothstep(-28, -24, z))
        return mix(col, '#1a1210', smoothstep(.12, .05, np.abs((z / 3.3) % 1 - .5)) * .7)

    def idle(t, p):  # it hangs on the tip of a stem like a flag, front wings up, hind wings flat, and the wind moves it
        turn(p, 'root', 'x', -9 + 2.0 * sin(t), 'z', 2.2 * sin(2 * t + .1))
        flick = np.exp(-((t - .62) / .03) ** 2)
        for S, q in SIDES:
            turn(p, f'fore{S}', 'y', q * 10, 'z', q * (44 - 24 * flick + 2 * sin(2 * t)))
            turn(p, f'hind{S}', 'y', q * 2, 'z', q * (9 - 6 * flick))
        turn(p, 'head', 'y', 22 * (smoothstep(.1, .14, t) - smoothstep(.34, .38, t)) - 18 * (smoothstep(.7, .74, t) - smoothstep(.88, .92, t)))
        turn(p, 'ab0', 'x', 2 + 1.2 * sin(2 * t))
        turn(p, 'ab1', 'x', 2 + 1.0 * sin(2 * t - .1))
    dragonfly('halloween_pennant', .88, thorax, tail, plain('#7a4a26', .3, .8), lambda c: mix('#7b2a1c', '#4a5a4c', smoothstep(10.4, 9.0, c.mm[:, 1])), membrane, idle)


def eastern_pondhawk():
    """The female: bright green, with black rings and pale squares on the tail. Old males are powder blue all over."""
    green, black = '#7cc02c', '#17170f'

    def membrane(which):
        def f(c):
            v, x, z = veins(c, which)
            col = mix('#cfcfc0', '#d8c89a', smoothstep(24, 32, x) * .4)
            col = mix(col, '#2c2619', v * .92)
            return mix(col, '#4a3218', smoothstep(.12, .07, np.abs(z - .07)) * smoothstep(27.6, 28.2, x) * smoothstep(31.4, 30.8, x))
        return f

    def thorax(c):
        x, y, z = c.mm.T
        col = mix('#a9cf62', green, smoothstep(7, 10, y))
        col = mix(col, black, smoothstep(.22, .06, np.abs(x)) * (y > 10) * .55)
        return mix(col, '#2c3a10', smoothstep(.13, .04, np.abs((z * .28 - y * .10) % 1 - .5)) * smoothstep(12.5, 11, y) * .6)

    def tail(c):
        x, y, z = c.mm.T
        s = (-z - 3.2) / 2.75  # one step for each ring of the tail
        col = mix(green, '#e4ecc2', smoothstep(2.4, 5.0, s))
        dark = np.maximum(smoothstep(.62, .74, s % 1), smoothstep(.62, .30, y - 9.9 + .035 * (-z - 3)) * smoothstep(1.4, 2.2, s) * 0)
        col = mix(col, black, np.where(s < 2.2, dark, np.maximum(smoothstep(.45, .6, s % 1), np.maximum(smoothstep(.34, .12, np.abs(x)) * .9, smoothstep(6.1, 6.6, s)))))
        return mix(col, '#e6e8d8', smoothstep(9.45, 9.65, s))

    def idle(t, p):  # it sits flat, with the wings a little down and forward
        flick = np.exp(-((t - .4) / .025) ** 2)
        for S, q in SIDES:
            turn(p, f'fore{S}', 'y', -q * 14, 'z', q * (-7 + 16 * flick))
            turn(p, f'hind{S}', 'y', -q * 6, 'z', q * (-5 + 10 * flick))
        turn(p, 'head', 'y', -24 * (smoothstep(.16, .20, t) - smoothstep(.40, .44, t)) + 20 * (smoothstep(.6, .64, t) - smoothstep(.82, .86, t)))
        turn(p, 'body', 'x', -3 + .8 * sin(t))
        turn(p, 'ab0', 'x', 1.5 * sin(2 * t))
        turn(p, 'ab1', 'x', 1.5 * sin(2 * t - .1))
    dragonfly('eastern_pondhawk', .97, thorax, tail, plain('#8cc84a', .15, .8), lambda c: mix('#5a7a3a', '#3a2a1c', smoothstep(9.4, 10.8, c.mm[:, 1])), membrane, idle)


def southern_carpenter_bee():
    """The female: black with a blue gleam. The male is golden brown with green eyes."""
    b = Bug('southern_carpenter_bee', .93)
    b.bones(body=('root', 0, 6.4, 1), head=('body', 0, 6.0, 5.2), ab=('body', 0, 6.1, -2.7), wing_=('body', 3.0, 8.6, 2.4), legF=('body', 0, 4.4, 3.8), legM=('body', 0, 4.0, 1.2), legH=('body', 0, 4.0, -1.2))

    def fur(c):
        n = noise(c.mm, 1.6, 3)
        return mix('#121216', '#2b2c34', smoothstep(.45, .8, n) + .5 * smoothstep(9.3, 10.8, c.mm[:, 1]) * n)

    def shell(c):
        x, y, z = c.mm.T
        s = (-z - 2.6) / 1.75
        col = mix('#0f1118', '#27406a', smoothstep(5.6, 9.0, y) * (.35 + .5 * noise(c.mm, .5, 2)))
        col = mix(col, '#0b0b0e', smoothstep(.80, .92, s % 1) * .9)
        return mix(col, '#3a3a40', smoothstep(4.4, 3.2, y) * noise(c.mm, 2.2, 2) * .6)

    def smoke(c):
        x, z = np.abs(c.mm[:, 0]) - 3.0, c.v
        col = mix('#7d6a58', '#5a4a4c', smoothstep(9, 15, x))
        v = np.max([smoothstep(w, w * .4, np.abs(z - at - bend * (x / 16) ** 2)) for at, bend, w in ((.03, 0, .06), (.22, .02, .035), (.50, .05, .03), (.74, -.05, .03))], 0) * smoothstep(14.5, 11, x)
        return mix(col, '#1e1713', np.maximum(v * .9, smoothstep(.10, .03, z)))
    b.pod('head', [[9.3, 4.7, .5, .6], [8.7, 5.0, 2.4, 1.9], [7.2, 5.6, 3.3, 2.7], [5.8, 6.0, 2.5, 2.3], [5.0, 6.1, .6, .6]], 'head', fur, along=7)
    b.bead('eye', (2.55, 5.8, 7.5), (.95, 1.9, 1.25), 'head', plain('#4a4644', .15), n=4, m=8)
    b.pod('thorax', [[5.7, 6.2, .6, .6], [5.0, 6.4, 2.7, 2.6], [2.4, 6.9, 4.3, 3.9], [-.6, 6.7, 4.1, 3.7], [-2.6, 6.2, 2.2, 2.2], [-3.3, 6.0, .7, .7]], 'body', fur, along=9, around=12)
    b.pod('ab', [[-2.5, 6.0, 1.0, 1.0], [-3.3, 6.0, 2.9, 2.4], [-5.6, 5.9, 4.4, 3.4], [-8.2, 5.4, 4.1, 3.0], [-10.2, 4.9, 2.6, 2.0], [-11.2, 4.5, .5, .4]], 'ab', shell, along=10, around=12)
    b.wing('wing', (3.0, 8.6, 2.4), [(0, .2), (4, .9), (9, .7), (13.5, -.7), (15.6, -2.8)], [(0, -2.0), (3.4, -5.8), (7.5, -6.6), (12, -5.6), (15.2, -3.6)], 'wing', smoke, nu=8, nv=4, opacity=.6)
    dark = plain('#17161a', .5, 1.4)
    b.limb('fore', [[1.5, 4.4, 4.0, .75], [3.6, 3.6, 5.6, .70], [3.9, 1.4, 6.8, .50], [4.1, .25, 7.8, .26]], 'legF', dark, sides=4)
    b.limb('mid', [[2.2, 4.0, 1.2, .80], [5.2, 3.8, 1.4, .75], [6.2, 1.4, .8, .55], [6.6, .25, .2, .28]], 'legM', dark, sides=4)
    b.limb('hind', [[2.0, 4.0, -1.2, .85], [5.0, 4.2, -2.8, .90], [5.9, 1.6, -4.8, .75], [6.3, .25, -6.6, .30]], 'legH', dark, sides=4)
    b.limb('feeler', [[.9, 6.6, 8.7, .26], [1.5, 7.8, 9.8, .24], [2.9, 7.3, 11.2, .20]], 'head', dark, segments=4)

    def idle(t, p):  # at a flower: the head dips for nectar, the tail pumps, the wings lie back along the body
        dip = .5 - .5 * cos(t)
        turn(p, 'head', 'x', 4 + 13 * dip, 'y', 5 * sin(2 * t))
        turn(p, 'body', 'x', 3 * dip)
        turn(p, 'ab', 'x', 5 + 3 * sin(6 * t))
        for S, q in SIDES:
            turn(p, f'wing{S}', 'y', q * (68 + 1.5 * sin(3 * t)), 'x', -4, 'z', -q * 5)
        turn(p, 'legF', 'x', 6 * sin(3 * t))

    def move(t, p):
        turn(p, 'body', 'x', -10 + .8 * sin(t))
        turn(p, 'head', 'x', 8)
        turn(p, 'ab', 'x', 8)
        for S, q in SIDES:
            turn(p, f'wing{S}', 'x', 30 * cos(t), 'y', q * 6, 'z', q * (14 + 50 * sin(t)))
        turn(p, 'legF', 'x', 30)
        turn(p, 'legM', 'x', 38)
        turn(p, 'legH', 'x', 30)
    b.finish(idle, move, 4, 1 / 30, 300)


def water_strider():
    b = Bug('water_strider')
    b.bones(body=('root', 0, 3.3, 1), fore_=('body', .6, 2.9, 4.4), mid_=('body', 1.0, 2.9, .4), hind_=('body', .9, 2.8, -.8))

    def velvet(c):
        x, y, z = c.mm.T
        n = noise(c.mm, 1.4, 3)
        col = mix('#2f2a20', '#57503c', smoothstep(.4, .75, n) * .7)
        col = mix(col, '#8b7a4e', smoothstep(.16, .06, np.abs(np.abs(x) - .62)) * smoothstep(-4.5, -2, z) * smoothstep(3.6, 3.2, y - .3) * .55)
        return mix(col, '#c9cbc0', smoothstep(3.1, 2.75, y))  # silvery hairs below keep it dry
    b.pod('body', [[7.4, 3.2, .15, .15], [6.9, 3.25, .50, .45], [6.1, 3.35, .60, .52], [5.2, 3.3, .72, .62], [3.4, 3.4, 1.15, .90], [.4, 3.45, 1.30, 1.0], [-2.6, 3.35, 1.10, .88], [-5.6, 3.15, .62, .58], [-7.0, 3.05, .12, .12]], 'body', velvet, along=13, around=8)
    b.bead('eye', (.55, 3.45, 6.35), (.32, .32, .42), 'body', plain('#1a1210'), n=4, m=6)
    leg = lambda c: mix('#4a3f2c', '#2a241a', c.u) * (.9 + .2 * noise(c.mm, 2, 2))[:, None]
    b.limb('fore', [[.6, 2.9, 4.4, .26], [1.9, 3.1, 5.6, .24], [1.9, 1.2, 7.4, .18], [1.6, .05, 8.4, .14]], 'fore_', leg)
    b.limb('mid', [[1.0, 2.9, .4, .30], [5.2, 4.1, 2.4, .26], [9.4, 3.6, 3.4, .22], [15.5, .35, .8, .17], [20.0, .05, -1.6, .13]], 'mid_', leg, segments=8)
    b.limb('hind', [[.9, 2.8, -.8, .30], [4.2, 4.0, -4.6, .26], [7.6, 3.4, -8.2, .22], [12.0, .35, -13.8, .17], [14.6, .05, -17.4, .13]], 'hind_', leg, segments=8)
    b.limb('feeler', [[.3, 3.4, 7.1, .13], [1.0, 4.1, 8.5, .12], [1.9, 3.9, 9.9, .09]], 'body', leg, segments=3)

    def idle(t, p):  # it stands on the skin of the water and rides the small waves
        p.move('body', y=.00012 * sin(t))
        turn(p, 'body', 'x', .8 * sin(t + .2), 'z', .8 * sin(2 * t))
        tap = max(0, sin(3 * t)) * (t < .34)
        for S, q in SIDES:
            turn(p, f'fore{S}', 'x', -10 * tap if q > 0 else 0)
            turn(p, f'mid{S}', 'y', q * 1.2 * sin(t))

    def move(t, p):  # one stroke of the middle legs, a long glide, and the legs come forward again just above the water
        back = smoothstep(.0, .16, t) - smoothstep(.45, .95, t)
        lift = smoothstep(.40, .55, t) * smoothstep(1.0, .85, t)
        push = np.exp(-((t - .10) / .07) ** 2)
        p.move('body', y=.0004 * push)
        turn(p, 'body', 'x', -3.5 * push)
        for S, q in SIDES:
            turn(p, f'mid{S}', 'y', q * (-16 + 52 * back), 'z', q * (7 * lift - 3 * push))
            turn(p, f'hind{S}', 'y', q * (3 * push - 2 * back))
            turn(p, f'fore{S}', 'x', -4 * push)
    b.finish(idle, move, 4, .5, 32, speed=.16)


def whirligig_beetle():
    b = Bug('whirligig_beetle')
    b.bones(body=('root', 0, .4, 0), fore_=('body', 1.5, .1, 3.0), oar_=('body', 1.6, -.8, -.4))

    def shell(c):
        x, y, z = c.mm.T
        n = noise(c.mm * [1, 1, .4], 1.1, 2)
        col = mix('#141311', '#3a3428', smoothstep(1.0, 2.2, y) * (.5 + .5 * n))
        col = mix(col, '#2c3631', smoothstep(1.6, .7, y) * smoothstep(.1, .6, y) * .7)  # a greenish gleam along the rim
        seam = np.maximum(smoothstep(.10, .03, np.abs(x)) * (z < 2.0) * (y > .5), smoothstep(.12, .03, np.abs(z - 2.05 + .05 * x * x)) * (y > .1))
        col = mix(col, '#050504', np.maximum(seam, smoothstep(.10, .03, np.abs(z - 4.0 + .10 * x * x)) * (y > .1) * .8) * .9)
        return mix(col, '#4a2c18', smoothstep(-.2, -.7, y) * .6)
    b.pod('body', [[5.6, .25, .35, .2], [5.1, .30, 1.45, .75], [3.8, .42, 2.25, 1.25], [1.5, .5, 2.85, 1.65], [-1.5, .45, 2.9, 1.7], [-3.8, .3, 2.2, 1.35], [-5.0, .15, 1.1, .7], [-5.7, .05, .2, .2]], 'body', shell, along=14, around=14)
    b.bead('eye', (1.25, .72, 4.35), (.42, .32, .42), 'body', plain('#4a2622'), n=4, m=6)
    leg = plain('#5a2c16', .3)
    b.limb('fore', [[1.5, .1, 3.0, .32], [3.3, .25, 4.2, .28], [3.5, .05, 5.8, .22], [2.9, -.05, 7.0, .14]], 'fore_', leg, segments=5)

    def oar(c):
        return mix('#7a4420', '#a9713a', c.u)
    for S, q in SIDES:  # the four hind legs are short flat oars
        for i, z in enumerate((-.2, -1.7)):
            P = np.array([[[1.5, -.85, z + .45], [1.5, -.95, z - .45]], [[3.0, -.95, z + .15], [3.0, -1.05, z - .85]], [[4.3, -1.0, z - .5], [4.2, -1.05, z - 1.3]]]) * [q, 1, 1] * b.k
            comp = b.a.sheet(f'oar{S}{i}', P, f'oar{S}', b.paint(oar), (0, 1, 0), thickness=.12 * b.k)
            b.a.lay(comp, 'oar', comp.mesh[0][:, [0, 2]] * [q, 1] - [0, z * b.k], np.arange(len(comp.mesh[1])) < len(comp.mesh[1]) // 2)

    def idle(t, p):
        p.move('body', y=.00012 * sin(t))
        turn(p, 'body', 'x', 1.2 * sin(t + .2), 'y', 3 * sin(t), 'z', 1.5 * sin(2 * t))
        for S, q in SIDES:
            turn(p, f'oar{S}', 'y', q * 10 * sin(2 * t + (0 if q > 0 else .5)))
            turn(p, f'fore{S}', 'y', q * 6 * sin(t + .3))

    def move(t, p):  # the oars beat together, the beetle rocks a little
        turn(p, 'body', 'x', -2.5 + 1.2 * sin(t), 'y', 2.5 * sin(t + .25))
        for S, q in SIDES:
            turn(p, f'oar{S}', 'y', q * (10 + 38 * sin(t)), 'z', -q * 12 * cos(t))
            turn(p, f'fore{S}', 'y', q * 24)
    b.finish(idle, move, 4, .05, 200, speed=.2)


if __name__ == '__main__':
    for name in sys.argv[1:]:
        globals()[name]()
