"""Birds that fly in flocks. flyers.py gives a bird every feather, which is too much for hundreds of them: here a wing is one plate with its feathers painted on.
Usage: flock.py <id> [<id> ...]      writes out/<id>_flying.glb
Sizes follow Audubon's field guide, colours field photos (iNaturalist). The wing beats per second are estimates. Everything is in millimetres: x out, y up, z ahead, from the middle of the trunk."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import *  # noqa: E402,F403
from swarm import SIDES, TAU, Bug, curve, plain, turn  # noqa: E402


class Flyer(Bug):
    """tail: where it is hinged. wing: shoulder, elbow and wrist."""

    def __init__(self, id, neck, head, tail, wing, legs=None):
        super().__init__(f'{id}_flying')
        self.bones(body=('root', 0, 0, 0), neck=('body', *neck), head=('neck', *head), tail=('body', *tail), arm_=('body', *wing[0]))
        for S, _ in SIDES:
            self.a.bone(f'fore{S}', f'arm{S}', np.array(wing[1], float) * [1 if S == 'L' else -1, 1, 1] * self.k)
            self.a.bone(f'hand{S}', f'fore{S}', np.array(wing[2], float) * [1 if S == 'L' else -1, 1, 1] * self.k)
        if legs:
            self.bones(legs=('body', *legs))
        self.joints = wing

    def trunk(self, rows, paint, neck, head, along=15, around=12):
        """neck, head: where along z the bend begins and is complete."""
        def bend(V, u, v):
            z = V[:, 2] / self.k
            n, h = smoothstep(*neck, z), smoothstep(*head, z)
            return {'body': 1 - n, 'neck': n * (1 - h), 'head': n * h}
        self.pod('body', rows, bend, paint, along=along, around=around)

    def plate(self, front, back, upper, lower, nu=17, nv=5, camber=5.0):
        """The wing between its front and back edge, both given from the shoulder outwards as (x, z). upper, lower: colours of its two sides."""
        (sx, sy, sz), (ex, _, _), (wx, _, wz) = self.joints
        A, B = (curve([[x, 0, z] for x, z in e], nu) for e in (front, back))
        v = np.linspace(0, 1, nv)[None, :, None] ** 1.25
        P = A[:, None] * (1 - v) + B[:, None] * v
        P[..., 1] = camber * np.sin(np.pi * v[..., 0] ** .7) * np.linspace(1, .35, nu)[:, None]
        reach = front[-1][0]

        def f(c):
            x, z = np.abs(c.mm[:, 0]) - sx, c.mm[:, 2] - sz
            wrist = (wx - sx, wz - sz)
            ang = np.degrees(np.arctan2(wrist[1] - z, np.maximum(x - wrist[0], .01)))  # the ten long feathers fan out from the wrist, the others lie side by side
            lane = np.where(x > wrist[0], 14 + (90 - ang) / 9.5, x / wrist[0] * 14)
            c.lane, c.out, c.back = lane % 1, x / reach, np.clip(c.v, 0, 1)
            c.rgb = np.where((c.side > 0)[:, None], upper(c), lower(c))
            c.rough = .6
        for S, q in SIDES:
            def bend(V, u, v, S=S):
                x = np.abs(V[:, 0]) / self.k
                e, w = smoothstep(ex - .22 * (ex - sx), ex + .22 * (wx - ex), x), smoothstep(wx - .22 * (wx - ex), wx + .22 * (wx - ex), x)
                return {f'arm{S}': 1 - e, f'fore{S}': e * (1 - w), f'hand{S}': e * w}
            comp = self.a.sheet(f'wing{S}', (P + [sx, sy, sz]) * [q, 1, 1] * self.k, bend, self.colour(f), (0, 1, 0), thickness=.8 * self.k)
            flat = comp.mesh[0][:, [0, 2]] * [q, 1]
            flat[comp.mesh[5] < 0, 1] -= np.ptp(flat[:, 1]) + 2 * self.k  # the lower side has its own piece of the picture, below the upper one
            self.a.lay(comp, 'wing', flat)

    def fan(self, at, length, root, end, paint, fork=0.0, keel=0.0, nu=5, nv=7):
        """The tail: length, half width where it begins and where it ends. fork: how much longer the outer feathers are (below 0: a round tail). keel: how far its sides rise, as in a boat."""
        t, s = np.linspace(0, 1, nu)[:, None], np.linspace(-1, 1, nv)[None]
        w = root + (end - root) * t ** .8
        P = np.stack([w * s, at[1] + keel * np.abs(s) * w * t, at[2] - length * t * (1 + fork * (s * s - (fork > 0)))], -1) * self.k
        comp = self.a.sheet('tail', P, 'tail', self.paint(paint), (0, 1, 0), thickness=.8 * self.k)
        self.a.lay(comp, 'tail', np.abs(comp.mesh[0][:, [0, 2]]), comp.mesh[0][comp.mesh[1]][:, :, 0].mean(1) > 0)

    def colour(self, f):
        def g(c):
            c.mm = c.P / self.k
            f(c)
        return g

    def fly(self, beat, amp, speed, bow=-9, legs=0):
        def stroke(u, down=.55):
            u %= 1
            if u < down:
                return np.cos(np.pi * u / down), 0.0
            w = (u - down) / (1 - down)
            return -np.cos(np.pi * w), np.sin(np.pi * w) ** 2
        size = self.joints[2][0] * .06

        def flap(t, p):  # as in flyers.py: the wing folds a little on its way up
            s0, s1, s2 = stroke(t), stroke(t - .06), stroke(t - .12)
            pull = np.sin(TAU * (t - .02))
            for S, q in SIDES:
                p.rot(f'arm{S}', z=q * (6 + amp * s0[0]), x=7 * pull)
                p.rot(f'fore{S}', z=q * (bow * .5 + .24 * amp * s1[0] - 10 * s1[1]), x=4 * pull, y=-q * 9 * s1[1])
                p.rot(f'hand{S}', z=q * (bow + .38 * amp * s2[0] - 18 * s2[1]), x=3 * pull, y=q * 26 * s2[1])
            lift = np.sin(TAU * (t - .30))
            p.move('body', y=size * lift * self.k)
            p.rot('body', x=-1.6 * lift)
            p.rot('head', x=1.6 * lift)
            if legs:
                p.rot('legs', x=1.5 * np.sin(TAU * (t - .45)))

        def glide(t, p):
            w = np.sin(TAU * t)
            for S, q in SIDES:
                p.rot(f'arm{S}', z=q * (8 + 1.4 * w))
                p.rot(f'fore{S}', z=q * bow * .7)
                p.rot(f'hand{S}', z=q * (bow * 1.1 + 2.0 * np.sin(TAU * t - .8)))
            p.rot('tail', x=1.2 * np.sin(TAU * t + 1), z=2 * w)
            p.move('body', y=.2 * size * w * self.k)
        self.finish(glide, flap, 3, 1 / beat, 10 * beat, speed=speed)


def quills(c, col, line, pale=None, share=.55):
    """Long feathers with a dark line where one lies over the next."""
    col = mix(col, line, smoothstep(.14, .02, np.minimum(c.lane, 1 - c.lane)) * smoothstep(share - .15, share + .1, c.back) * .8)
    return col if pale is None else mix(col, pale, smoothstep(.24, .10, np.abs(c.lane - .22)) * smoothstep(share, share + .2, c.back) * .5)


def rows(c, col, line, n=3.0, share=.55):
    """The short feathers that cover the front of the wing, like tiles."""
    k = (c.back / share) ** .9 * n
    edge = smoothstep(.72, .97, (k + .30 * np.abs(((c.out * 26 + np.floor(k) * .5) % 1) - .5) * 2) % 1)
    return mix(col, line, edge * smoothstep(share + .05, share - .05, c.back) * .55)


def tailed(col, line, n=6):
    """Tail feathers side by side."""
    def f(c):
        t = np.abs(c.v * 2 - 1) * n
        return mix(mix(col, col, 0 * c.u) * (.9 + .2 * noise(c.mm, .2, 2))[:, None], line, smoothstep(.16, .03, np.minimum(t % 1, 1 - t % 1)) * .8)
    return f


def red_winged_blackbird():
    """The male: all black, with a red shoulder and a yellow border behind it."""
    b = Flyer('red_winged_blackbird', (0, 5, 42), (0, 7, 60), (0, 6, -50), [(16, 11, 26), (42, 13, 34), (82, 13, 44)])
    black, line = '#1a1a1f', '#08080a'
    b.trunk([[86, 4, 2.6, 3], [83, 5, 8, 8], [73, 7, 12.6, 12.8], [60, 6.6, 13.6, 14], [46, 4, 16, 17.5], [26, 1, 21, 22], [4, 0, 21, 21.5], [-20, 2.5, 17, 16], [-42, 5.5, 10.5, 9], [-58, 7, 5.5, 4], [-66, 7, 1.2, 1]],
            lambda c: mix(black, '#2b2c38', smoothstep(8, 24, c.mm[:, 1]) * .6) * (.88 + .24 * noise(c.mm, .16, 3))[:, None], (34, 50), (54, 66))
    b.pod('bill', [[108, 2.2, .3, .3], [98, 3, 1.9, 2.1], [89, 3.8, 3.1, 3.7], [82, 4.2, 3.6, 4.4]], 'head', plain('#2a2829', .2), along=5, around=6)
    b.bead('eye', (11.6, 9, 77), (1.5, 2.2, 2.2), 'head', plain('#0c0807', .1), n=4, m=7)

    def upper(c):
        col = rows(c, quills(c, mix(black, '#24252d', c.out), line, '#34343c'), line)
        far = .50 * np.sqrt(np.clip(1 - ((c.out - .29) / .20) ** 2, 0, 1)) - .06 * np.abs(c.lane - .5)  # how far back the patch reaches
        col = mix(col, '#f2b43c', smoothstep(0, -.04, c.back - far) * (far > .02))
        return mix(col, '#d4231a', smoothstep(0, -.04, c.back - .74 * far + .02) * (far > .06))
    b.plate([(0, 6), (24, 11), (48, 18), (66, 20), (90, 16), (120, 4), (143, -13), (155, -32)], [(0, -56), (24, -62), (48, -62), (72, -62), (95, -65), (120, -63), (141, -53), (154, -38)],
            upper, lambda c: quills(c, mix('#26262b', '#303036', c.out), line, share=.3))
    b.fan((0, 7, -50), 80, 9, 31, tailed('#1c1c21', line), fork=-.12)
    b.fly(8.0, 40, 10)


def boat_tailed_grackle():
    """The male: black with a gleam that goes from purple on the head to blue and green, and a long tail with raised sides. In Florida its eyes are dark."""
    b = Flyer('boat_tailed_grackle', (0, 8, 66), (0, 12, 94), (0, 8, -76), [(23, 17, 38), (60, 20, 50), (112, 20, 62)])
    line = '#05070a'

    def gleam(c):
        x, y, z = c.mm.T
        col = mix('#13262f', '#17324a', smoothstep(-20, 60, z))
        col = mix(col, '#2b2258', smoothstep(48, 92, z))
        col = mix(col, '#0d1418', smoothstep(-24, -70, z) * .7)
        return mix(col, '#0e1318', smoothstep(0, -30, y) * .5) * (.82 + .36 * noise(c.mm, .10, 3))[:, None]
    b.trunk([[130, 8, 3.4, 4], [126, 9, 10, 10], [112, 12, 16.5, 16.5], [94, 12, 17.5, 18.5], [72, 8, 21, 23], [44, 2, 30, 32], [10, 0, 31, 31], [-30, 4, 25, 23], [-62, 8, 15, 12], [-84, 10, 8, 6], [-96, 10, 1.6, 1.4]], gleam, (52, 78), (86, 104))
    b.pod('bill', [[172, 2, .4, .4], [156, 5, 2.4, 2.9], [140, 7.4, 4.2, 5.2], [124, 8.6, 5.4, 6.6]], 'head', plain('#17161a', .2), along=6, around=6)
    b.bead('eye', (14.6, 14.5, 118), (2.0, 3.0, 3.0), 'head', plain('#1c100a', .1), n=4, m=7)

    def upper(c):
        col = mix('#173247', '#12181e', smoothstep(.30, .62, c.back + .35 * c.out))
        return rows(c, quills(c, col, line, '#2a3540'), line)
    b.plate([(0, 9), (34, 17), (66, 25), (90, 28), (126, 22), (166, 5), (198, -18), (216, -44)], [(0, -84), (34, -92), (66, -92), (98, -92), (132, -95), (166, -91), (196, -74), (214, -52)],
            upper, lambda c: quills(c, mix('#191e24', '#23282e', c.out), line, share=.3), camber=7)
    b.fan((0, 10, -76), 176, 13, 42, tailed('#141a22', line), fork=-.16, keel=.42)
    b.fly(5.2, 36, 11)


def snowy_egret():
    """All white, with a black bill, yellow skin before the eye, black legs and yellow feet. The neck is folded back in flight."""
    b = Flyer('snowy_egret', (0, 0, 104), (0, 26, 170), (0, 6, -128), [(28, 20, 64), (118, 26, 116), (243, 24, 162)], legs=(0, -14, -92))
    white, shade = '#fbfaf5', '#cfd3d2'

    def down(c):
        return mix(white, shade, smoothstep(-6, -40, c.mm[:, 1]) * .55 + .12 * noise(c.mm, .06, 3))
    b.pod('body', [[136, 0, 5, 5], [126, 1, 21, 22], [84, 0, 36, 33], [20, -2, 41, 34], [-50, 1, 33, 26], [-112, 5, 18, 13], [-150, 7, 8, 6], [-164, 7, 2, 2]], 'body', down, along=12, around=12)
    comp = b.a.tube('neck', np.array([[0, 0, 100, 24], [0, -20, 146, 23], [0, -10, 182, 19], [0, 12, 180, 15.5], [0, 27, 164, 13], [0, 31, 184, 12]], float) * b.k, ['body', 'neck', 'neck', 'neck', 'head', 'head'], b.paint(down), sides=8, segments=13)
    b.a.lay(comp, 'neck', np.stack([comp.mesh[3] * 170, comp.mesh[4] * 100], 1) * b.k)

    def face(c):
        x, y, z = c.mm.T
        lore = smoothstep(200, 205, z) * smoothstep(34, 30, y - .25 * (z - 206)) + smoothstep(219, 222, z)
        return mix(mix(white, shade, smoothstep(26, 18, y) * .4), '#f0be24', np.clip(lore, 0, 1))
    b.pod('head', [[226, 28.5, 4, 4.6], [220, 29.5, 7.6, 8], [206, 31.5, 11.4, 12.2], [190, 32, 12.6, 13.4], [174, 30, 9.6, 10.6], [164, 28, 2.4, 2.6]], 'head', face, along=8, around=10)
    b.pod('bill', [[306, 25, .4, .4], [276, 27, 2.0, 2.5], [244, 28.4, 3.6, 4.4], [220, 28.8, 5.0, 6.0]], 'head', plain('#171618', .2), along=6, around=6)
    b.bead('eye', (10.4, 33.5, 208), (1.6, 3.0, 3.0), 'head', lambda c: mix('#0a0808', '#f3cf3a', smoothstep(1.4, 1.9, np.hypot(c.mm[:, 1] - 33.5, c.mm[:, 2] - 208))), n=5, m=8)

    def upper(c):
        return rows(c, quills(c, mix(white, '#f3f3ee', c.out), '#b9bfc0', share=.45), '#cdd2d2', n=4, share=.45)
    b.plate([(0, 20), (76, 46), (150, 84), (214, 104), (290, 92), (386, 46), (456, -8), (492, -62)], [(0, -148), (76, -164), (150, -146), (222, -132), (300, -138), (386, -138), (452, -116), (489, -80)],
            upper, lambda c: quills(c, mix('#eceee9', '#e2e5e2', c.out), '#aab2b4', share=.35), camber=17)
    b.fan((0, 8, -130), 118, 22, 52, tailed('#f7f7f2', '#c3c9ca', 4), fork=-.12)

    def leg(c):
        return mix('#1b1a1a', '#edb91e', smoothstep(-342, -350, c.mm[:, 2]))
    b.limb('shank', [[12, -14, -110, 5.5], [12, -13, -180, 3.6], [11, -11, -300, 3.4], [10, -11, -348, 3.8], [10, -14, -372, 3.6], [11, -20, -400, 1.4]], 'legs', leg, sides=5, segments=9, long=150)
    b.limb('toe', [[10, -11, -346, 2.4], [18, -14, -368, 2.4], [22, -20, -388, 1.0]], 'legs', leg, sides=3, segments=4, piece='toe', long=20)
    b.fly(3.0, 33, 11, legs=1)


def purple_martin():
    """The male: dark blue all over with a purple gleam, sooty wings that end in a point, and a tail with a notch."""
    b = Flyer('purple_martin', (0, 4, 36), (0, 6, 52), (0, 6, -46), [(17, 11, 24), (40, 13, 36), (80, 13, 44)])
    line = '#07070b'

    def gleam(c):
        x, y, z = c.mm.T
        n = noise(c.mm, .16, 3)
        return mix(mix('#17173d', '#2a2a70', smoothstep(-6, 20, y) * (.35 + .65 * n)), '#141422', smoothstep(0, -18, y) * .45)
    b.trunk([[79, 4, 3.4, 3], [76, 5, 9.5, 8.5], [66, 7, 14.4, 13.6], [52, 7, 15.6, 15.6], [36, 4.5, 18.5, 18], [16, 2.5, 21, 19.5], [-6, 2.5, 19.5, 17.5], [-28, 3.5, 14.5, 13], [-46, 6, 8.5, 7], [-60, 7, 4, 3], [-66, 7, 1, .9]], gleam, (28, 44), (46, 58))
    b.pod('bill', [[89, 2.8, .3, .3], [84, 3.4, 2.6, 1.9], [78, 4, 4.6, 3.0], [72, 4.4, 5, 3.4]], 'head', plain('#1a181c', .2), along=5, around=6)
    b.bead('eye', (12.6, 9.4, 69), (1.6, 2.3, 2.3), 'head', plain('#0c0807', .1), n=4, m=7)

    def upper(c):
        col = mix('#22224e', '#1b1a22', smoothstep(.28, .55, c.back + .4 * c.out))
        return rows(c, quills(c, col, line, '#34333d'), line, n=2.4)
    b.plate([(0, 5), (24, 13), (46, 21), (63, 23), (92, 14), (128, -7), (158, -33), (183, -64)], [(0, -47), (24, -51), (46, -48), (70, -46), (98, -52), (128, -61), (157, -70), (181, -70)],
            upper, lambda c: quills(c, mix('#25232b', '#2f2d35', c.out), line, share=.3), camber=4.5)
    b.fan((0, 7, -46), 74, 8, 25, tailed('#1c1b24', line, 5), fork=.26)
    b.fly(5.0, 34, 12)


if __name__ == '__main__':
    for name in sys.argv[1:]:
        globals()[name]()
