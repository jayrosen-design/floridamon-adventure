"""Small fish that live in shoals and are drawn by the hundred, so they have few bones and few triangles.
Usage: shoal.py <id> [<id> ...]      writes out/<id>.glb
Shapes, fins and markings follow field photos (iNaturalist), FishBase and the Florida Museum. Everything is given in parts of the whole length,
from the snout (0) to the tip of the tail (1): rows of a body are [where, top, bottom, half width]."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from scipy.interpolate import PchipInterpolator  # noqa: E402

from kit import *  # noqa: E402,F403
from kit.core import _grid, _unit  # noqa: E402

TAU = 2 * np.pi


class Shoal(Animal):
    """Left and right wear the same piece of the picture, so that thin stripes stay sharp in a small one. Every part says itself how it lies flat (chart, in metres)."""

    def __init__(self, id, tex=1024):
        super().__init__(id, tex)
        self.charts = {}

    def lay(self, comp, share, flat, half=None):
        """share: parts with the same name wear the same piece. flat: (n, 2) places on it. half: triangles that paint it, when others only mirror them."""
        self.charts[comp.name] = (share, np.asarray(flat, float), half)

    def save(self):
        raw = [c.build('full') for c in self.comps]
        box, first = {}, {}
        for c in self.comps:
            share, flat, _ = self.charts[c.name]
            if share not in box:
                box[share], first[share] = np.ptp(flat, axis=0), c.name
        pad = 10 / self.tex
        order = sorted(box, key=lambda s: -box[s][1])

        def shelves(k):  # rows of pieces, the tallest first
            x = y = tall = 0
            at = {}
            for s in order:
                w, h = box[s] * k + pad
                if x + w > 1:
                    x, y, tall = 0, y + tall, 0
                at[s] = (x, y)
                x, tall = x + w, max(tall, h)
                if x > 1:
                    return None
            return at if y + tall <= 1 else None
        k = next(k for k in np.geomspace(4, .2, 400) / max(b[0] for b in box.values()) if shelves(k))
        at = shelves(k)
        full, bake = [], []
        for c, (V, F, N, u, v, side, W) in zip(self.comps, raw):
            share, flat, half = self.charts[c.name]
            uv = (flat - flat.min(0)) * k + at[share] + pad / 2
            m = dict(c=c, V=V, N=N, u=u, v=v, side=side, W=W, ao=np.ones(len(V), np.float32), uv=uv, F=F.astype(np.int64))
            full.append(m)
            if first[share] == c.name:
                bake.append({**m, 'F': m['F'] if half is None else m['F'][half]})
        info = self._write(full, self._bake(bake, self.tex), 'full')
        print(f'{self.id}: {info["tris"]} tris, {info["size"][2]:.3f} m long, {info["size"][1]:.3f} m high, {max(b[0] for b in box.values()) * k * 256:.0f} of 256 px long in the picture')


class Fish:
    """rows: the body. eye: (where, height, radius). mouth: points from the snout to its corner. gill: (where, height, half height) of the edge of the gill cover.
    joints: where the back bends; everything before the first is one piece."""

    def __init__(self, id, length, rows, eye, mouth, gill, joints, skin, iris, waves=1.0, tail=.075, head=.16):
        self.a, self.L, self.joints = Shoal(id), length, np.array(joints, float)
        self.eye, self.mouth, self.gill, self.skin, self.motion = eye, mouth, gill, skin, (waves, tail, head)
        R = np.array(rows, float)
        s = np.sqrt(R[:, 0])  # in this measure the snout comes out round
        self.outline = [PchipInterpolator(s, R[:, i]) for i in (1, 2, 3)]
        self.end = R[-1, 0]
        a = self.a
        a.bone('body', 'root', (0, 0, 0))
        self.names = a.chain('s', 'body', [(0, 0, self.z(t)) for t in joints])
        self.body()
        self.eyes(iris)

    def z(self, t):
        return (.5 - np.asarray(t, float)) * self.L

    def half(self, t):
        return [f(np.sqrt(np.clip(t, 0, self.end))) for f in self.outline]

    def bind(self, V, u=None, v=None):
        f = np.interp(.5 - V[:, 2] / self.L, self.joints, np.arange(len(self.joints)))
        return {n: np.clip(1 - np.abs(f - i), 0, 1) for i, n in enumerate(self.names)}

    # ---- body
    def body(self, along=44, around=32):
        t = np.r_[0, np.linspace(.035, 1, along - 1) ** 1.35] * self.end
        top, bot, w = self.half(t)
        th = np.linspace(0, TAU, around + 1)
        mid, high = (top + bot) / 2, (top - bot) / 2
        x = np.abs(np.sin(th)) ** 1.12 * np.sign(np.sin(th))  # a little sharper above and below than an egg
        P = np.stack([w[:, None] * x, mid[:, None] + high[:, None] * np.cos(th), np.broadcast_to(.5 - t[:, None], (len(t), len(th)))], -1) * self.L
        P[0, :, 0], P[0, :, 1] = 0, mid[0] * self.L
        P = np.concatenate([P, np.broadcast_to([0, mid[-1] * self.L, self.z(self.end + .004)], (1, len(th), 3))])
        g = _grid(P, closed_v=True)
        if (g[2] * (g[0] - np.repeat(P.mean(1), len(th), 0))).sum() < 0:
            g = _grid(P, closed_v=True, flip=True)
        arc = np.concatenate([np.zeros((len(P), 1)), np.cumsum(np.linalg.norm(np.diff(P[..., :2], axis=1), axis=2), 1)], 1)
        side = np.minimum(arc, arc[:, -1:] - arc)
        flat = np.stack([np.broadcast_to(.5 * self.L - P[:, :, 2], side.shape), side - arc[:, -1:] / 4], -1).reshape(-1, 2)
        comp = self.a._surf('body', [g], [1], self.bind, self.coat, 1.0, None, 1.0)
        F = comp.mesh[1]
        self.a.lay(comp, 'body', flat, comp.mesh[0][F][:, :, 0].mean(1) > 0)

    def coat(self, c):
        t, y = .5 - c.z / self.L, c.y / self.L
        top, bot, _ = self.half(t)
        k = np.clip((y - bot) / (top - bot + 1e-6), 0, 1)
        col = self.skin(self, c, t, y, k)
        # the edge of the gill cover, the mouth and the ring round the eye
        gt, gy, gh = self.gill
        s = (y - gy) / gh
        edge = t - gt + .30 * gh * np.minimum(s * s, 2)
        col = col * (1 - .30 * np.exp(-(edge / .0036) ** 2) * smoothstep(1.0, .3, np.abs(s)) + .06 * np.exp(-((edge + .010) / .007) ** 2) * smoothstep(1.0, .4, np.abs(s)))[:, None]
        m = np.array(self.mouth, float)
        near = np.min([self.off(t, y, m[i], m[i + 1]) for i in range(len(m) - 1)], 0)
        col = mix(col, '#3b2a28', smoothstep(.0044, .0012, near) * smoothstep(-.012, .012, t) * .72)
        r = np.hypot(t - self.eye[0], y - self.eye[1]) / self.eye[2]
        c.rgb = col * (1 - .22 * np.exp(-((r - 1.05) / .10) ** 2))[:, None]
        c.rough[:] = .34

    @staticmethod
    def off(t, y, a, b):
        q = np.stack([t, y], 1) - a
        d = b - a
        return np.linalg.norm(q - np.clip(q @ d / (d @ d), 0, 1)[:, None] * d, axis=1)

    def eyes(self, iris, n=5, m=12):
        """A low dome on each side. iris: (colour, ring round the pupil, shade above, share of the pupil)."""
        col, ring, shade, pupil = iris
        t, y, r = self.eye
        top, bot, w = [float(f) for f in self.half(t)]
        lie = np.sqrt(max(0, 1 - ((y - (top + bot) / 2) / ((top - bot) / 2)) ** 2)) ** 1.12
        slope = float(self.half(t + r)[2] - self.half(t - r)[2]) / (2 * r)

        def paint(c):
            u, v = (c.z / self.L - .5 + t) / r, (c.y / self.L - y) / r
            q = np.hypot(u, v)
            k = mix(col, shade, smoothstep(-.1, .9, v) * .75)
            k = mix(k, ring, np.exp(-((q - pupil - .07) / .07) ** 2) * .9)
            k = mix(k, '#08080a', smoothstep(pupil + .03, pupil - .03, q))
            c.rgb = mix(mix(k, '#1a1a1c', smoothstep(.88, .99, q) * .6), '#ffffff', smoothstep(.17, .10, np.hypot(u - .22, v - .30)) * .85)  # a spark of the sky
            c.rough[:] = .08
        e, ph = np.linspace(0, 1, n)[:, None], np.linspace(0, TAU, m + 1)[None]
        for q, S in both():
            dz, dy = e * np.cos(ph), e * np.sin(ph)
            out = w * lie * .985 - dz * r * slope + .42 * r * np.sqrt(np.clip(1.02 - e * e, 0, 1)) - .20 * r - (dy * r) * (y - (top + bot) / 2) / max(top - bot, .01) * .9
            P = np.stack([np.broadcast_to(q * out, dz.shape), np.broadcast_to(y + dy * r, dz.shape), np.broadcast_to(.5 - t + dz * r, dz.shape)], -1) * self.L
            g = _grid(P, closed_v=True)
            if (g[2][:, 0] * q).sum() < 0:
                g = _grid(P, closed_v=True, flip=True)
            comp = self.a._surf(f'eye{S}', [g], [1], self.names[0], paint, 1.0, None, 2.0)
            self.a.lay(comp, 'eye', np.stack([dz, dy], -1).reshape(-1, 2) * r * self.L * 1.5)

    # ---- fins
    def fin(self, name, root, tip, paint, nu=9, nv=4, mid=None, thick=.004, notch=0, rays=0):
        """A fin on the middle line between two curves of (where, height). notch: how far the skin sinks between spines."""
        A, B = (spline([[0, h, .5 - t] for t, h in r], nu)[0] for r in (root, tip))
        v = np.linspace(0, 1, nv)
        if notch:
            B = B + (A - B) * (notch * (np.arange(nu) % 2))[:, None]
        P = A[:, None] * (1 - v)[None, :, None] + B[:, None] * v[None, :, None]
        if mid is not None:
            M = spline([[0, h, .5 - t] for t, h in mid], nu)[0]
            P = P + ((M - (A + B) / 2)[:, None]) * (4 * v * (1 - v))[None, :, None]
        self.sheet(name, P * self.L, self.bind, paint, (1, 0, 0), thick, name, lambda V: V[:, [2, 1]] * [-1, 1])

    def sheet(self, name, P, bone, paint, face, thick, share, flat):
        nu, nv = P.shape[:2]
        t = np.broadcast_to(thick * self.L * (1 - .85 * np.linspace(0, 1, nv)), (nu, nv))
        comp = self.a.sheet(name, P, bone, paint, face, thickness=t)
        first = np.arange(len(comp.mesh[1])) < len(comp.mesh[1]) // 2
        self.a.lay(comp, share, flat(comp.mesh[0]), first)

    def paired(self, name, at, along, out, long, wide, paint, bone=None, nu=5, nv=5, tip=.35):
        """A fin on each side. at: root (where, height), along: the way its root runs, out: where it points, long and wide: its size."""
        t, y = at
        top, bot, w = [float(f) for f in self.half(t)]
        x = w * np.sqrt(max(.05, 1 - ((y - (top + bot) / 2) / ((top - bot) / 2)) ** 2)) * .96
        al, ou = _unit(along), _unit(out)
        u, v = np.linspace(0, 1, nu), np.linspace(0, 1, nv)
        spread = .34 + .66 * np.sin(np.pi * np.clip(v * .62 + .05, 0, 1)) ** 1.1
        reach = 1 - tip * np.abs(u - .18) ** 1.3 / .82
        for q, S in both():
            P = np.array([x, y, .5 - t]) + al * ((u - .2)[:, None, None] * spread[None, :, None] * wide) + ou * (v[None, :, None] * reach[:, None, None] * long)
            P = P * [q, 1, 1] * self.L
            b = self.names[0]
            if bone:
                b = self.a.bone(f'{bone}{S}', self.names[0], np.array([q * x, y, .5 - t]) * self.L)
            uv = np.stack(np.broadcast_arrays((u[:, None] - .2) * spread[None] * wide, v[None] * reach[:, None] * long), -1).reshape(-1, 2) * self.L
            self.sheet(f'{name}{S}', P, b, paint, (q, 0, 0), .003, name, lambda V, uv=uv: np.concatenate([uv, uv]))

    # ---- movement
    def swim(self, p, w, power, bend=0.0):
        """w: where in the beat (radians). The wave runs from head to tail and grows on its way. power 1: a steady cruise."""
        waves, tail, head = self.motion
        at = np.append(self.joints, 1.0)
        env = tail * power * (head + (1 - head) * (np.maximum(at - .2, 0) / .8) ** 1.8)
        x = env * np.sin(w - TAU * waves * at)
        ang = -np.degrees(np.arctan2(np.diff(x), np.diff(at)))
        ang[0] *= .5
        for i, b in enumerate(self.names):
            p.rot(b, y=ang[i] - (ang[i - 1] if i else 0) + (bend * .4 if i == 0 else -bend / (len(self.names) - 1)))
        p.move('body', x=x[0] * self.L)

    def row(self, p, u, out, sweep, lift=0.0):
        """The side fins paddle, one a little after the other."""
        for q, S in both():
            a = TAU * (u + (0 if q > 0 else .42))
            p.rot(f'pec{S}', y=-q * (out + sweep * np.sin(a)), z=q * lift * np.cos(a), x=lift * np.cos(a))

    def finish(self, beat, stride=.62, rows=False):
        """beat: tail beats per second at a cruise, stride: how far one carries it, in lengths. rows: wrasses and damselfish swim with their side fins and use the tail as well."""
        def idle(t, p):
            w = TAU * t
            self.swim(p, 2 * w, .22, bend=3 * np.sin(w))
            p.rot('body', x=1.6 * np.sin(w + .6), y=2.2 * np.sin(w), z=1.2 * np.sin(w + 2))
            self.row(p, 4 * t, 26, 17, 9)

        def move(t, p):
            w = TAU * t
            self.swim(p, w, .62 if rows else 1)
            p.rot('body', z=1.2 * np.sin(w - 1.2))
            if rows:
                self.row(p, t, 30, 30, 16)
            else:
                for q, S in both():
                    p.rot(f'pec{S}', y=-q * (5 + 3 * np.sin(w)))
        self.a.animate(idle, seconds=4, fps=8)
        self.a.clip('move', move, seconds=1 / beat, fps=16 * beat, speed=stride * self.L * beat)
        self.a.save()


def rays(root, tip, line, n, edge=None, strength=.45, extra=None):
    """Fin skin: colours from root to tip with rays that fork on their way out."""
    def paint(c):
        x = c.u * n
        one, two = (np.exp(-((f * x - np.floor(f * x) - .5) / .2) ** 2) for f in (1, 2))
        fork = smoothstep(.45, .6, c.v)
        ray = (one * (1 - fork) + two * fork) * smoothstep(0, .3, c.v)
        col = mix(mix(root, tip, smoothstep(.05, .95, c.v)), line, ray * strength)
        if edge:
            col = mix(col, edge[0], smoothstep(edge[1] - .06, edge[1] + .04, c.v))
        c.rgb = extra(c, col) if extra else col
        c.rough[:] = .4
    return paint


def plates(c, col, t, k, many, rows, dark=.20, light=.10):
    """Rows of scales: a darker free edge, and each a little different."""
    h, e, i = scales(t + 2, k, many, rows)
    return col * (1 + (light * (i - .5) + .06 * h - dark * e) * smoothstep(.17, .27, t))[:, None]


# ==== the kinds ===================================================================================================

def yellowtail_snapper():
    def skin(f, c, t, y, k):
        n, m = noise(c.P / f.L, 9, 3), noise(c.P / f.L, 34, 2)
        col = ramp(k + (n - .5) * .08, [(0, '#f4f1ee'), (.30, '#efeaea'), (.46, '#d6d6e0'), (.58, '#a9b0cc'), (.74, '#8f96bb'), (.90, '#7f83a4'), (1, '#737690')])
        col = mix(col, '#e9b7bb', np.exp(-((k * 26 - np.floor(k * 26) - .5) / .2) ** 2) * smoothstep(.40, .28, k) * smoothstep(.16, .26, t) * .42)  # fine pink lines below
        col = plates(c, col, t, k, 62, 22, .10)
        dots = voronoi(np.stack([t * 21, y * 25, 0 * t], 1), 1, .75)[0]
        col = mix(col, '#f0c62c', smoothstep(.44, .30, dots) * smoothstep(.62, .70, k) * smoothstep(.985, .93, k) * smoothstep(.20, .26, t) * .92)
        line = np.interp(t, [0, .10, .24, .45, .62, .75], [.010, .016, .016, .010, .006, 0])  # from the mouth through the eye, wider and wider to the tail
        wide = np.interp(t, [0, .10, .24, .45, .60, .70, .75], [.004, .006, .011, .017, .025, .034, .06])
        col = mix(col, '#f4c81a', smoothstep(1.18, .86, np.abs(y - line) / wide + (m - .5) * .25))
        return mix(col, '#f2c824', smoothstep(.50, .68, t) * smoothstep(.72, .88, k))
    f = Fish('yellowtail_snapper', .36, [[0, .004, -.008, .005], [.02, .021, -.021, .015], [.06, .045, -.042, .028], [.12, .077, -.066, .041], [.20, .104, -.090, .050], [.30, .117, -.104, .053], [.40, .111, -.103, .050], [.50, .092, -.088, .041],
                                         [.60, .062, -.064, .029], [.68, .040, -.042, .018], [.745, .031, -.031, .005]],
             (.108, .021, .0195), [(-.01, -.006), (.022, -.014), (.052, -.027)], (.222, -.005, .070), [.24, .40, .53, .64, .735, .85], skin, ('#d9cdb8', '#f6efe0', '#8f7f79', .52), tail=.080)
    gold = ('#f3cb2c', '#eebc14', '#c98f12')
    f.fin('dorsal', [(.275, .108), (.40, .104), (.53, .078), (.655, .042)], [(.315, .150), (.42, .160), (.56, .122), (.690, .072)], rays('#c9c3a4', '#f2c623', '#d59a1a', 11, strength=.4), nu=21, nv=3, notch=.12)
    f.fin('anal', [(.525, -.078), (.59, -.063), (.655, -.044)], [(.575, -.128), (.625, -.104), (.685, -.070)], rays('#f1ecdc', '#efe2ae', '#cfc49a', 9), nu=7, nv=3)
    f.fin('caudal', [(.725, .032), (.750, 0), (.725, -.032)], [(1.0, .165), (.905, .092), (.822, .004), (.900, -.086), (.975, -.150)], rays(*gold, 15, edge=('#d79a10', .96)), nu=17, nv=5, mid=[(.875, .082), (.83, .045), (.785, 0), (.83, -.042), (.865, -.078)])
    f.paired('pec', (.238, -.026), (0, -1, -.1), (.42, -.10, -1), .165, .042, rays('#f3e2d2', '#f4e3c2', '#d8b8a0', 7), 'pec', tip=.5)
    f.paired('pel', (.300, -.098), (0, .12, -1), (.16, -.85, -.70), .105, .05, rays('#f7f1ea', '#f0e6d2', '#d3c9b4', 5), nu=4, nv=4)
    f.finish(1.9)


def french_grunt():
    def skin(f, c, t, y, k):
        top, bot, _ = f.half(t)
        lat = top - (top - bot) * np.interp(t, [.18, .35, .6, .78], [.30, .27, .34, .45])  # the lateral line follows the back
        n = noise(c.P / f.L, 12, 2)
        above = (top - y) / (top - lat)
        up = np.sin(TAU * (above * 3.6 + .10 + .05 * np.sin(t * 90)))  # along the back above the line
        slope = PchipInterpolator([0, .14, .22, .34, .50, .64, .80], np.cumsum([0, .02, .045, .085, .070, .028, .012]))  # below it they run down towards the head, steep in front
        low = np.sin(TAU * ((y - slope(t)) / .0295 + .3 + .06 * np.sin(t * 85)))
        blue = np.where(y > lat, smoothstep(-.05, .55, up), smoothstep(-.10, .50, low))
        cheek = smoothstep(.235, .20, t)
        blue = blue * (1 - cheek) + cheek * smoothstep(.05, .6, np.sin(TAU * ((y - .012 - t * .12) / .024))) * .9
        col = mix('#f3cf1f', '#d9ab16', smoothstep(.72, 1, k) * .8 + (n - .5) * .3)
        col = mix(col, mix('#c9e6ea', '#a9cfda', smoothstep(.5, .95, k)), blue * smoothstep(1.03, .94, k) * .95)
        col = mix(col, '#f1eee0', smoothstep(.22, .06, k) * .75)
        col = plates(c, col, t, k, 44, 17, .11)
        return mix(col, '#e2b71c', smoothstep(.70, .79, t) * .5)
    f = Fish('french_grunt', .20, [[0, .002, -.010, .006], [.02, .030, -.027, .018], [.07, .076, -.054, .034], [.13, .116, -.079, .047], [.22, .143, -.106, .057], [.32, .155, -.127, .059], [.45, .140, -.129, .053], [.56, .106, -.108, .041],
                                   [.66, .062, -.068, .025], [.74, .042, -.046, .015], [.79, .042, -.044, .005]],
             (.128, .030, .033), [(-.01, -.012), (.03, -.022), (.066, -.037)], (.222, -.010, .082), [.24, .40, .53, .65, .76, .88], skin, ('#d8ece6', '#8fd6e6', '#7f9aa0', .50), tail=.078)
    gold = ('#f0cc26', '#e8b90f', '#bd8d10')
    f.fin('dorsal', [(.262, .146), (.40, .143), (.55, .106), (.69, .050)], [(.330, .194), (.44, .194), (.555, .140), (.62, .134), (.735, .078)], rays(*gold, 12, edge=('#f8dc3c', .9)), nu=23, nv=3, notch=.10)
    f.fin('anal', [(.555, -.104), (.61, -.086), (.665, -.066)], [(.605, -.176), (.66, -.142), (.70, -.092)], rays(*gold, 7), nu=7, nv=3)
    f.fin('caudal', [(.775, .043), (.795, 0), (.775, -.045)], [(1.0, .140), (.955, .070), (.895, 0), (.955, -.070), (.995, -.136)], rays(*gold, 15), nu=17, nv=5, mid=[(.895, .078), (.865, .038), (.842, 0), (.865, -.038), (.89, -.078)])
    f.paired('pec', (.240, -.030), (0, -1, -.1), (.42, -.12, -1), .165, .056, rays('#f3df7e', '#eed64e', '#c2a63a', 7), 'pec', tip=.5)
    f.paired('pel', (.300, -.118), (0, .12, -1), (.16, -.85, -.70), .125, .06, rays(*gold, 5), nu=4, nv=4)
    f.finish(2.4)


def sergeant_major():
    def skin(f, c, t, y, k):
        n, m = noise(c.P / f.L, 10, 3), noise(np.stack([t * 0, y, y * 0], 1), 46, 2)
        col = ramp(k + (n - .5) * .06, [(0, '#f0f3f2'), (.40, '#dfe7e6'), (.60, '#d3dcd6'), (.80, '#cbd3b8'), (1, '#b9c29a')])
        col = mix(col, '#f5d91b', smoothstep(.55, .78, k + (n - .5) * .16) * smoothstep(.23, .30, t) * smoothstep(.72, .62, t) * .96)
        col = mix(col, '#9fb0a2', smoothstep(.24, .16, t) * smoothstep(.45, .85, k) * .7)  # gray-green crown
        col = plates(c, col, t, k, 34, 15, .13, .08)
        for at, wide, low in ((.268, .0175, .16), (.382, .0200, .12), (.498, .0195, .10), (.608, .0165, .10), (.706, .0130, .12)):  # five bars, narrower towards the belly
            w = wide * np.interp(k, [0, .25, .8, 1], [.35, .62, 1, 1.12]) * (1 + (m - .5) * .5)
            col = mix(col, '#101216', smoothstep(1.12, .82, np.abs(t - at + .012 * (k - .5)) / w) * smoothstep(low - .06, low + .10, k) * .97)
        return mix(col, '#101216', smoothstep(.020, .012, np.hypot(t - .247, y - .004)))  # a spot where the side fin begins
    f = Fish('sergeant_major', .15, [[0, .004, -.014, .006], [.02, .040, -.042, .021], [.07, .100, -.086, .041], [.13, .155, -.124, .056], [.22, .196, -.168, .068], [.33, .226, -.200, .071], [.45, .218, -.202, .063], [.56, .172, -.168, .047],
                                     [.65, .106, -.110, .029], [.71, .069, -.072, .019], [.77, .062, -.064, .005]],
             (.122, .026, .0335), [(-.01, -.012), (.018, -.020), (.042, -.036)], (.232, -.020, .105), [.25, .40, .53, .65, .755, .87], skin, ('#e9e6d8', '#f4e6b0', '#8b8f86', .47), tail=.070)
    pale = ('#c3ccc8', '#dfe5e3', '#8f9a98')
    f.fin('dorsal', [(.255, .202), (.40, .218), (.54, .176), (.68, .086)], [(.290, .264), (.42, .292), (.545, .254), (.65, .238), (.775, .152)], rays('#aab39a', '#c9d2cc', '#7f8a88', 12), nu=23, nv=3, notch=.12)
    f.fin('anal', [(.525, -.182), (.60, -.146), (.68, -.090)], [(.555, -.246), (.655, -.232), (.765, -.150)], rays(*pale, 9), nu=9, nv=3)
    f.fin('caudal', [(.755, .063), (.775, 0), (.755, -.065)], [(1.0, .172), (.955, .088), (.880, 0), (.955, -.088), (1.0, -.172)], rays(*pale, 15), nu=17, nv=5, mid=[(.885, .105), (.855, .050), (.828, 0), (.855, -.050), (.885, -.105)])
    f.paired('pec', (.250, -.022), (0, -1, -.1), (.46, -.14, -1), .180, .085, rays('#cfd8d6', '#e6ecea', '#9aa5a4', 8), 'pec')
    f.paired('pel', (.290, -.186), (0, .12, -1), (.15, -.85, -.70), .150, .06, rays('#dbe2e0', '#eaf0ee', '#9aa5a4', 5), nu=4, nv=4)
    f.finish(2.6, .55, rows=True)


def blue_chromis():
    def skin(f, c, t, y, k):
        n = noise(c.P / f.L, 12, 2)
        col = ramp(k + (n - .5) * .08, [(0, '#5fa6f2'), (.22, '#3b8df0'), (.50, '#1f74ec'), (.72, '#1560dc'), (.84, '#0f45ae'), (1, '#0b2a66')])
        col = plates(c, col, t, k, 34, 15, .19, .10)
        back = np.interp(t, [0, .10, .25, .5, .69], [.70, .80, .84, .84, .74])  # black from the forehead along the back
        return mix(col, '#0a0e1c', smoothstep(-.05, .07, k - back + (n - .5) * .08) * .96)
    f = Fish('blue_chromis', .11, [[0, .002, -.010, .006], [.02, .031, -.029, .018], [.07, .070, -.058, .035], [.14, .098, -.084, .047], [.24, .127, -.112, .055], [.34, .133, -.124, .055], [.45, .115, -.112, .045], [.55, .082, -.083, .031],
                                   [.63, .053, -.056, .019], [.69, .042, -.043, .006]],
             (.110, .018, .030), [(-.01, -.012), (.022, -.020), (.044, -.034)], (.212, -.012, .080), [.23, .37, .49, .59, .68, .81], skin, ('#1b2a4e', '#3f7fd8', '#0a1024', .58), tail=.082)
    blue, black = ('#2a7ae6', '#4d95ee', '#143f96'), '#0a0c16'
    f.fin('dorsal', [(.245, .124), (.38, .124), (.52, .088), (.625, .052)], [(.285, .162), (.42, .168), (.55, .134), (.66, .124), (.735, .112)], rays('#1b5fd0', '#3a86ea', '#143f96', 11, edge=(black, .62)), nu=21, nv=3, notch=.10)
    f.fin('anal', [(.500, -.096), (.565, -.076), (.625, -.054)], [(.550, -.158), (.635, -.150), (.700, -.110)], rays(*blue, 8, extra=lambda c, col: mix(col, black, smoothstep(.30, .10, c.u) * .95)), nu=9, nv=3)

    def lobes(c, col):  # black runs out along the upper and the lower edge of the tail
        return mix(mix(col, '#9cc6ee', smoothstep(.16, .0, np.abs(c.u - .5)) * .5), black, smoothstep(.27, .37, np.abs(c.u - .5)))
    f.fin('caudal', [(.675, .044), (.695, 0), (.675, -.045)], [(1.0, .168), (.885, .082), (.782, 0), (.880, -.080), (.985, -.150)], rays(*blue, 15, extra=lobes), nu=19, nv=5, mid=[(.830, .092), (.785, .046), (.740, 0), (.785, -.045), (.825, -.086)])
    f.paired('pec', (.228, -.022), (0, -1, -.1), (.44, -.14, -1), .180, .070, rays('#3f8bea', '#76aef0', '#1d57b8', 7), 'pec')
    f.paired('pel', (.275, -.112), (0, .12, -1), (.15, -.85, -.70), .125, .05, rays('#3b86e6', '#5f9fee', '#163f92', 5), nu=4, nv=4)
    f.finish(3.0, .55, rows=True)


def bluehead():
    """The small yellow fish that make up most of a shoal: females, and males that look like them. The big blue-headed males are few."""
    def skin(f, c, t, y, k):
        n, m = noise(c.P / f.L, 12, 2), noise(np.stack([t, y * .8, y * 0], 1), 26, 3)
        col = ramp(k + (n - .5) * .05, [(0, '#fbfaf5'), (.40, '#f7f4e8'), (.50, '#f3ecc4'), (.60, '#f3dc3a'), (.78, '#efce1e'), (.92, '#d6b11e'), (1, '#b3942a')])
        col = plates(c, col, t, k, 40, 15, .10, .06)
        line = np.interp(t, [.18, .35, .6, .8], [.535, .535, .53, .52])
        band = smoothstep(1.15, .80, np.abs(k - line) / (np.interp(t, [.18, .3, .6, .8], [.075, .115, .125, .11]) * (.90 + 1.1 * (m - .5))))
        col = mix(col, '#1b1a16', band * smoothstep(.165, .215, t) * (.80 + .20 * smoothstep(.35, .50, m)))
        dash = np.maximum(np.exp(-((t - .058) / .017) ** 2 - ((y - .004) / .008) ** 2), np.exp(-((t - .162) / .022) ** 2 - ((y - .006) / .009) ** 2))
        return mix(col, '#d98a86', dash * .85)  # pale red dashes before and behind the eye
    f = Fish('bluehead', .09, [[0, .001, -.006, .005], [.03, .021, -.021, .015], [.08, .045, -.041, .027], [.15, .066, -.061, .037], [.25, .082, -.078, .043], [.38, .087, -.086, .044], [.50, .082, -.083, .039], [.62, .069, -.071, .031],
                               [.72, .054, -.055, .021], [.80, .049, -.050, .006]],
             (.110, .012, .0165), [(-.01, -.008), (.025, -.012), (.045, -.018)], (.205, -.012, .055), [.22, .38, .52, .64, .76, .88], skin, ('#e08a3a', '#f3d9a0', '#a35c28', .45), waves=1.1, tail=.066)
    clear = ('#dfe9e6', '#cfe0e2', '#a9bcbe')
    f.fin('dorsal', [(.235, .078), (.40, .085), (.58, .073), (.745, .051)], [(.262, .118), (.42, .128), (.62, .116), (.785, .086)],
          rays('#e6ddb0', '#d3e2e2', '#a9b7b2', 13, extra=lambda c, col: mix(col, '#0f0f12', smoothstep(.040, .026, np.abs(.5 - c.z / .09 - .275)) * smoothstep(.05, .25, c.v))), nu=15, nv=4)
    f.fin('anal', [(.460, -.082), (.60, -.071), (.735, -.054)], [(.495, -.116), (.64, -.110), (.775, -.084)], rays(*clear, 11), nu=11, nv=3)
    f.fin('caudal', [(.785, .050), (.805, 0), (.785, -.051)], [(1.0, .090), (.980, .045), (.968, 0), (.980, -.045), (1.0, -.090)], rays('#eadf9a', '#d6e4e4', '#a7b9ba', 12), nu=11, nv=4)
    f.paired('pec', (.225, -.012), (0, -1, -.1), (.50, -.10, -1), .120, .062, rays('#eef2ee', '#dfe9ea', '#b7c4c6', 7), 'pec')
    f.paired('pel', (.265, -.076), (0, .12, -1), (.14, -.75, -.85), .070, .03, rays('#f4f4ee', '#e6ecea', '#bcc6c6', 4), nu=4, nv=3)
    f.finish(3.4, .55, rows=True)


def reef_silverside():
    def skin(f, c, t, y, k):
        n, m = noise(c.P / f.L, 10, 2), noise(c.P / f.L * [1, 1, .3], 40, 2)
        col = ramp(k + (n - .5) * .05, [(0, '#dfe9e8'), (.25, '#cfe0df'), (.46, '#b9d3cf'), (.64, '#a3c2b4'), (.80, '#86a892'), (1, '#64836d')])
        col = mix(col, '#eef7f6', smoothstep(.46, .30, t) * smoothstep(.60, .35, k) * .8)  # the bright sac round the gut
        h, e, i = scales(t + 2, k, 40, 11)
        col = mix(col, '#3f5a4c', e * smoothstep(.70, .82, k) * .55)  # dots of pigment along the scales of the back
        line = np.interp(t, [.18, .5, .82], [.60, .58, .54])
        col = mix(col, '#fbffff', smoothstep(1.2, .75, np.abs(k - line) / .080) * smoothstep(.17, .24, t) * (.85 + .3 * (m - .5)))  # a band like a mirror from head to tail
        col = mix(col, '#2f6a6c', smoothstep(1.3, .6, np.abs(k - line - .115) / .032) * smoothstep(.17, .24, t) * .85)
        return mix(col, '#e8f3f3', smoothstep(.20, .14, t) * smoothstep(.72, .5, k) * .75)
    f = Fish('reef_silverside', .065, [[0, .004, -.008, .009], [.03, .027, -.025, .022], [.08, .044, -.042, .034], [.16, .056, -.057, .038], [.28, .061, -.068, .038], [.42, .056, -.065, .034], [.55, .045, -.053, .026], [.68, .032, -.036, .017],
                                       [.78, .024, -.026, .011], [.825, .023, -.024, .007]],
             (.087, .006, .0300), [(-.01, .000), (.020, -.008), (.040, -.020)], (.182, -.006, .048), [.22, .38, .52, .65, .77, .89], skin, ('#c3d0cc', '#e9efe9', '#5d7f74', .50), waves=1.15, tail=.080)
    clear = ('#c9dad6', '#d6e4e2', '#9db4b0')
    f.fin('dorsal', [(.415, .054), (.44, .053), (.465, .051)], [(.445, .100), (.475, .083), (.485, .062)], rays(*clear, 5), nu=5, nv=3)
    f.fin('dorsal2', [(.580, .040), (.63, .036), (.675, .031)], [(.615, .090), (.665, .062), (.705, .046)], rays(*clear, 7), nu=6, nv=3)
    f.fin('anal', [(.565, -.050), (.63, -.042), (.685, -.034)], [(.600, -.100), (.665, -.070), (.715, -.050)], rays(*clear, 8), nu=6, nv=3)
    f.fin('caudal', [(.810, .024), (.828, 0), (.810, -.025)], [(1.0, .096), (.955, .048), (.902, 0), (.955, -.048), (1.0, -.096)], rays(*clear, 13, edge=('#8ea39e', .92)), nu=13, nv=4, mid=[(.905, .052), (.885, .025), (.865, 0), (.885, -.025), (.905, -.052)])
    f.paired('pec', (.205, .016), (0, -1, -.1), (.45, .12, -1), .115, .036, rays(*clear, 6), 'pec')
    f.paired('pel', (.375, -.064), (0, .12, -1), (.14, -.75, -.85), .065, .03, rays(*clear, 4), nu=4, nv=3)
    f.finish(4.6, .60)


def gray_snapper():
    def skin(f, c, t, y, k):
        n, m = noise(c.P / f.L, 10, 3), noise(c.P / f.L, 40, 2)
        col = ramp(k + (n - .5) * .08, [(0, '#e6ded0'), (.22, '#d8ccba'), (.45, '#b9ae9c'), (.68, '#8f8a7b'), (.88, '#6b6a5e'), (1, '#55564c')])
        h, e, i = scales(t + 2, k, 46, 19)
        body = smoothstep(.17, .30, t)
        col = mix(col, '#a4572e', smoothstep(.15, .5, h) * (1 - e) * body * smoothstep(.06, .30, k) * smoothstep(1.0, .75, k) * .46)  # each scale has a rusty middle: rows of spots
        col = col * (1 + .14 * (i - .5) * body - .18 * e * body)[:, None]
        cheek = 1 - body
        col = mix(col, '#c9b9a4', cheek * smoothstep(.62, .35, k) * .35)
        line = np.interp(t, [0, .06, .135, .24], [-.002, .012, .031, .074])  # a dark band from the snout through the eye up to the nape
        col = mix(col, '#4a3f35', smoothstep(1.25, .7, np.abs(y - line) / .0145) * smoothstep(.25, .20, t) * .72)
        return col * (.95 + .1 * m)[:, None]
    f = Fish('gray_snapper', .36, [[0, .001, -.012, .007], [.03, .022, -.031, .019], [.08, .049, -.054, .033], [.15, .088, -.079, .047], [.24, .122, -.103, .057], [.34, .132, -.116, .059], [.46, .121, -.114, .053], [.58, .092, -.095, .039],
                                   [.68, .061, -.065, .024], [.76, .049, -.051, .014], [.805, .049, -.050, .005]],
             (.138, .029, .0205), [(-.01, -.012), (.035, -.024), (.080, -.043)], (.232, -.012, .074), [.25, .41, .54, .66, .775, .89], skin, ('#b4562a', '#e8b25c', '#6b2f1c', .50), tail=.074)
    f.fin('dorsal', [(.285, .124), (.42, .122), (.56, .096), (.700, .055)], [(.340, .174), (.45, .180), (.565, .134), (.655, .134), (.755, .084)], rays('#7c7767', '#6a6054', '#4a443b', 12, edge=('#4b2a26', .86)), nu=23, nv=3, notch=.12)
    f.fin('anal', [(.575, -.094), (.63, -.080), (.690, -.062)], [(.620, -.166), (.690, -.150), (.742, -.092)], rays('#b9a08a', '#a05f4a', '#7a4a3a', 8, edge=('#d8c7b6', .93)), nu=8, nv=4)
    f.fin('caudal', [(.790, .050), (.810, 0), (.790, -.051)], [(1.0, .125), (.970, .062), (.945, 0), (.970, -.062), (1.0, -.125)], rays('#7a7264', '#4b443e', '#332f2b', 15, edge=('#2b2624', .9)), nu=15, nv=4)
    f.paired('pec', (.250, -.034), (0, -1, -.1), (.42, -.14, -1), .150, .055, rays('#d3bca4', '#d9c4ac', '#a8917a', 7), 'pec', tip=.5)
    f.paired('pel', (.305, -.108), (0, .12, -1), (.16, -.85, -.70), .120, .055, rays('#d9c6b2', '#c9a08a', '#a07a66', 5), nu=4, nv=4)
    f.finish(1.8)


def pinfish():
    def skin(f, c, t, y, k):
        n = noise(c.P / f.L, 10, 3)
        col = ramp(k + (n - .5) * .06, [(0, '#f6f7f4'), (.30, '#e6ece8'), (.55, '#d2dcd4'), (.78, '#aeb9a2'), (1, '#7f8c6a')])
        rows = np.sin(TAU * (k * 9.5 + .1 + .04 * np.sin(t * 120)))
        side = smoothstep(.20, .26, t) * smoothstep(.10, .24, k)
        col = mix(col, '#e8cf3e', smoothstep(.10, .75, rows) * side * .85)  # thin yellow lines with blue between them
        col = mix(col, '#a5d2e6', smoothstep(-.35, -.85, rows) * side * .60)
        cheek = smoothstep(.235, .19, t) * smoothstep(.02, .06, t)
        col = mix(col, '#b8dce2', cheek * smoothstep(.2, .8, np.sin(TAU * (y / .021 + t * 2))) * smoothstep(.75, .3, k) * .5)
        for at in (.262, .355, .448, .541, .634, .722):  # six faint bars
            col = mix(col, '#6f6a4a', smoothstep(1.3, .3, np.abs(t - at) / .022) * smoothstep(.22, .55, k) * .30)
        col = plates(c, col, t, k, 48, 19, .12)
        return mix(col, '#1d1a18', smoothstep(.030, .014, np.hypot((t - .262), y - .068) + (noise(c.P / f.L, 60, 2) - .5) * .012) * .92)  # the dark spot on the shoulder
    f = Fish('pinfish', .15, [[0, .001, -.012, .006], [.02, .024, -.029, .015], [.07, .070, -.060, .031], [.14, .120, -.092, .043], [.24, .158, -.130, .051], [.34, .165, -.148, .053], [.46, .149, -.143, .047], [.58, .108, -.110, .035],
                              [.68, .060, -.063, .021], [.75, .041, -.043, .013], [.79, .041, -.043, .008]],
             (.138, .038, .0290), [(-.01, -.014), (.018, -.020), (.040, -.032)], (.234, -.012, .085), [.25, .40, .53, .65, .765, .88], skin, ('#d9c06a', '#f4e6b0', '#7d6b3a', .50), tail=.076)
    fine = ('#cfd7b8', '#e0c84a', '#9aa77e')
    f.fin('dorsal', [(.285, .156), (.42, .153), (.56, .113), (.700, .051)], [(.325, .222), (.45, .220), (.60, .168), (.745, .086)], rays('#b9cfd2', '#d9c65a', '#6f8c96', 12, edge=('#7fb2cf', .9)), nu=23, nv=3, notch=.13)
    f.fin('anal', [(.550, -.118), (.62, -.092), (.695, -.056)], [(.585, -.166), (.655, -.136), (.735, -.086)], rays('#d8dcae', '#e6c23c', '#9a9a58', 9, edge=('#6fb0d6', .82)), nu=9, nv=3)
    f.fin('caudal', [(.775, .042), (.795, 0), (.775, -.044)], [(1.0, .142), (.950, .072), (.882, 0), (.950, -.072), (.995, -.138)], rays(*fine, 15, edge=('#8a8a58', .93)), nu=17, nv=5, mid=[(.890, .080), (.862, .040), (.835, 0), (.862, -.040), (.888, -.080)])
    f.paired('pec', (.252, -.030), (0, -1, -.1), (.40, -.16, -1), .190, .050, rays('#e3e2c0', '#ecd98a', '#b0a878', 7), 'pec', tip=.5)
    f.paired('pel', (.300, -.136), (0, .12, -1), (.15, -.85, -.70), .125, .055, rays('#dfe6d6', '#e8d47a', '#9fb0a8', 5), nu=4, nv=4)
    f.finish(2.7)


def bay_anchovy():
    def skin(f, c, t, y, k):
        n = noise(c.P / f.L, 10, 2)
        col = ramp(k + (n - .5) * .05, [(0, '#dadfda'), (.30, '#cfd4cc'), (.55, '#bdbfb2'), (.75, '#a8a694'), (.90, '#8a8a72'), (1, '#6d705a')])
        gut = smoothstep(.50, .42, t + .10 * (k - .4)) * smoothstep(.16, .20, t) * smoothstep(.66, .52, k)
        col = mix(col, '#f4f6f6', gut * .92)  # the silver belly shines through the clear skin
        line = np.interp(t, [.16, .5, .8], [.62, .58, .54])
        col = mix(col, '#fdffff', smoothstep(1.25, .7, np.abs(k - line) / np.interp(t, [.16, .4, .8], [.07, .10, .15])) * smoothstep(.17, .24, t) * .92)  # a narrow silver band
        col = mix(col, '#4d5a50', smoothstep(1.4, .5, np.abs(k - line - np.interp(t, [.16, .8], [.10, .19])) / .035) * smoothstep(.19, .26, t) * .5)
        dots = voronoi(np.stack([t * 46, k * 16, 0 * t], 1), 1, .8)[0]
        col = mix(col, '#4e4636', smoothstep(.34, .20, dots) * np.maximum(smoothstep(.84, .92, k), smoothstep(.12, .05, k) * smoothstep(.45, .52, t)) * .7)
        head = smoothstep(.175, .14, t)
        col = mix(col, '#e9efef', head * smoothstep(.78, .6, k) * .85)
        return mix(col, '#8f8a5c', head * smoothstep(.74, .92, k) * .6)
    f = Fish('bay_anchovy', .06, [[0, .017, .001, .010], [.02, .035, -.012, .021], [.06, .048, -.038, .032], [.12, .057, -.064, .036], [.20, .063, -.082, .037], [.30, .065, -.088, .036], [.42, .060, -.080, .032], [.52, .052, -.064, .027],
                                  [.63, .041, -.046, .020], [.73, .032, -.034, .014], [.80, .028, -.029, .008]],
             (.076, .010, .0290), [(.012, -.004), (.055, -.030), (.135, -.050)], (.185, -.012, .062), [.22, .38, .52, .64, .76, .88], skin, ('#c9cfca', '#eceeea', '#7d8579', .50), waves=1.15, tail=.082)
    clear = ('#c4c8bc', '#d2d6cc', '#a0a598')
    f.fin('dorsal', [(.480, .056), (.53, .051), (.575, .046)], [(.520, .118), (.565, .086), (.605, .060)], rays(*clear, 7), nu=6, nv=3)
    f.fin('anal', [(.520, -.064), (.62, -.047), (.725, -.034)], [(.560, -.116), (.65, -.082), (.750, -.052)], rays(*clear, 11), nu=9, nv=3)
    f.fin('caudal', [(.785, .029), (.803, 0), (.785, -.030)], [(1.0, .112), (.945, .056), (.885, 0), (.945, -.056), (1.0, -.112)], rays('#c2c4ae', '#c4c6b0', '#96987f', 13, edge=('#8d8e72', .93)), nu=13, nv=4, mid=[(.892, .060), (.868, .030), (.845, 0), (.868, -.030), (.892, -.060)])
    f.paired('pec', (.205, -.052), (0, -1, -.1), (.36, -.35, -1), .110, .034, rays(*clear, 6), 'pec')
    f.paired('pel', (.385, -.080), (0, .12, -1), (.14, -.75, -.85), .055, .026, rays(*clear, 4), nu=4, nv=3)
    f.finish(4.8, .58)


if __name__ == '__main__':
    for name in sys.argv[1:]:
        globals()[name]()
