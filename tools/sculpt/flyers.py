"""Wading birds in flight. Floridamon's own models of them stand with folded wings, so the game needs a second body to take off with.
Usage: flyers.py <id> [<id> ...]      writes out/<id>_flying.glb
       flyers.py wing <id>            writes out/<id>_wing.glb: the left wing alone, for a bird that opens its wings on foot (see open.mjs)
Sizes and colours come from field guides; the wing beats per second are those of the living birds."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import *  # noqa: E402,F403
from kit.core import _grid  # noqa: E402

# span: wing tip to wing tip, trunk: length of the body without neck and tail (m). neck: 'tucked' (herons) or its length held straight out.
# broad: how deep the wing is next to its length. bill: length, thickness, how far it bends down, colour. legs: how far the feet trail behind the tail.
BIRDS = {
    'great_blue_heron': dict(span=1.85, trunk=.44, fat=.078, neck='tucked', broad=1.0, bill=(.150, .0125, 0, '#d9a441'), legs=.40, leg='#4d4a3c', head='#f2efe8', cap='#23262c', nape='#8f8a90', back='#7f8b98',
                             top='#8593a2', flight='#2c3138', under='#5d6874', belly='#3c4048', chest='#d9d4ca', thigh='#8a5a3e', beat=2.3, amp=30, eye='#f2c33a'),
    'great_egret': dict(span=1.45, trunk=.36, fat=.060, neck='tucked', broad=1.0, bill=(.115, .0100, 0, '#f0a62a'), legs=.33, leg='#1c1b1a', head='#ffffff', cap='#ffffff', nape='#ffffff', back='#ffffff',
                        top='#ffffff', flight='#fbfaf4', under='#f4f2ea', belly='#fbfaf6', chest='#ffffff', thigh='#ffffff', beat=2.4, amp=32, eye='#f4d35e'),
    'white_ibis': dict(span=.95, trunk=.26, fat=.056, neck=.17, broad=.88, bill=(.145, .0080, .052, '#e0573b'), legs=.12, leg='#d9604a', head='#fdfcf8', cap='#fdfcf8', nape='#ffffff', back='#ffffff', top='#ffffff',
                       flight='#fbfaf6', under='#f4f2ea', belly='#fbfaf6', chest='#ffffff', thigh='#ffffff', tips='#15181c', face='#e2654a', beat=3.3, amp=34, eye='#a9d3e8'),
    'roseate_spoonbill': dict(span=1.28, trunk=.32, fat=.066, neck=.22, broad=.92, bill=(.165, .0085, .012, '#a9a994'), legs=.18, leg='#b2434e', head='#c9cfae', cap='#c4c9a8', nape='#fdf3f1', back='#f7c0c6', top='#f28fa2',
                              flight='#f3a3b0', under='#f08c9e', belly='#f39aa9', chest='#fbe6e4', thigh='#f07d92', shoulder='#d92f54', spoon=True, beat=2.8, amp=32, eye='#c8252e'),
    'wood_stork': dict(span=1.62, trunk=.42, fat=.082, neck=.25, broad=1.0, bill=(.195, .0150, .026, '#4c463c'), legs=.30, leg='#2b2a28', head='#55504a', cap='#6d675f', nape='#514c46', back='#fcfbf6', top='#ffffff',
                       flight='#12181b', under='#f6f4ec', belly='#faf8f2', chest='#fbfaf6', thigh='#ffffff', beat=2.4, amp=30, eye='#2a1a12', black=True),
    'sandhill_crane': dict(span=1.85, trunk=.48, fat=.084, neck=.36, broad=.94, bill=(.115, .0110, 0, '#57544c'), legs=.36, leg='#25241f', head='#d3d4d3', cap='#b3202c', nape='#9ba0a7', back='#8d8f91', top='#939596',
                           flight='#4f5153', under='#85878a', belly='#94979b', chest='#9ba0a6', thigh='#8d8f91', beat=2.6, amp=28, eye='#e8952c'),
    # birds of the swamp forest. skull: size of the head, round: how long it is, fan: length of the tail, bars: colour of the bands across flight feathers and tail, crest: colour of a crest that points back
    'barred_owl': dict(span=1.08, trunk=.25, fat=.074, neck='tucked', broad=1.14, bill=(.020, .0062, .012, '#dcae3a'), legs=0, leg='#b9a68a', skull=.056, round=1.05, fan=.19, head='#bba88c', cap='#7d674e', nape='#b3a084', back='#7a634a', top='#7f684e',
                       flight='#6a543e', under='#d9cbb2', belly='#e6dac4', chest='#d8c9ae', thigh='#e6dac4', bars='#e2d3b8', beat=3.0, amp=30, eye='#1c120c', tail='#6a543e'),
    'great_horned_owl': dict(span=1.24, trunk=.29, fat=.088, neck='tucked', broad=1.14, bill=(.024, .0074, .014, '#2f2d2b'), legs=0, leg='#cdb99a', skull=.064, round=1.05, fan=.21, head='#a2744c', cap='#5a4634', nape='#6e5844', back='#574534', top='#625040',
                             flight='#54412f', under='#cbb795', belly='#cdb894', chest='#b89b75', thigh='#d6c5a8', bars='#a68e6f', beat=2.9, amp=30, eye='#f0bf2c', tail='#5b4735', ears='#3f3024'),
    'red_shouldered_hawk': dict(span=1.02, trunk=.26, fat=.060, neck=.030, broad=.98, bill=(.020, .0060, .010, '#2d2b2a'), legs=0, leg='#e0b53a', skull=.029, round=1.3, fan=.20, head='#8d6b50', cap='#7a5a42', nape='#9a7252', back='#5c4738', top='#66503f',
                                flight='#2e2622', under='#dfa37c', belly='#dda27c', chest='#cd8459', thigh='#e0ac88', shoulder='#b4552f', bars='#efe9dd', beat=3.4, amp=30, eye='#3a2415', tail='#2a2320'),
    'pileated_woodpecker': dict(span=.72, trunk=.22, fat=.042, neck=.070, broad=.98, bill=(.050, .0052, 0, '#6c6a66'), legs=0, leg='#55534f', skull=.021, round=1.3, fan=.15, head='#f1eee6', cap='#cf2a1c', nape='#1a1a1d', back='#17171a', top='#19191c',
                                flight='#17171a', under='#f1eee4', belly='#1b1b1e', chest='#1a1a1d', thigh='#1b1b1e', crest='#d42a1b', black=True, beat=4.6, amp=34, eye='#e8c84a', tail='#141417'),
    'brown_pelican': dict(span=2.0, trunk=.52, fat=.102, neck='tucked', broad=.82, bill=(.290, .0190, .010, '#a3957c'), legs=0, leg='#3a3834', head='#f6ecc0', cap='#f3e2a0', nape='#5b2f1d', back='#7e7a72', top='#8d8a82',
                          flight='#2d2a28', under='#5f5b55', belly='#4a423b', chest='#4d2c1f', thigh='#4a423b', pouch='#5d5a48', beat=2.1, amp=26, eye='#d9e2ea'),
    'laughing_gull': dict(span=1.05, trunk=.23, fat=.046, neck=.03, broad=.66, bill=(.042, .0072, .004, '#a8262b'), legs=0, leg='#5b1c1e', head='#22262b', cap='#1c1f24', nape='#22262b', back='#6b727b', top='#6d747d',
                          flight='#5f666f', under='#eef0f0', belly='#ffffff', chest='#ffffff', thigh='#ffffff', tips='#101214', beat=3.4, amp=34, eye='#2a1610', tail='#ffffff'),
    # land birds. skull: radius of the head. fan: length of the tail, open: how far it is spread (degrees), outer: colour of its edges. patch: white window in the hand. marks: dark front edge under the wing, belly band.
    'florida_scrub_jay': dict(span=.35, trunk=.118, fat=.030, neck=.004, broad=1.12, bill=(.019, .0046, .002, '#211f1d'), legs=0, leg='#2a2826', head='#3f6da6', cap='#3a68a4', nape='#4272ab', back='#8d877b', top='#416da2',
                              flight='#345d90', under='#97a0a8', belly='#c4c1ba', chest='#aeb2b6', thigh='#c4c1ba', beat=6.5, amp=40, eye='#1c1410', tail='#3a6596', skull=.0165, fan=.118, open=40),
    'northern_mockingbird': dict(span=.34, trunk=.104, fat=.025, neck=.004, broad=.98, bill=(.016, .0036, .002, '#1f1d1b'), legs=0, leg='#3a3732', head='#8e9093', cap='#85878a', nape='#8b8d90', back='#85878a', top='#7b7d80',
                                 flight='#3b3b3d', under='#8f9092', belly='#e9e7e1', chest='#d3d2cd', thigh='#e4e2dc', beat=6.8, amp=40, eye='#c9b44a', tail='#2b2b2d', skull=.0135, fan=.105, open=46, outer='#f3f1ec', patch='#f4f3ef'),
    'red_tailed_hawk': dict(span=1.24, trunk=.25, fat=.068, neck=.012, broad=1.16, bill=(.026, .0125, .012, '#34322f'), legs=0, leg='#d0a53a', head='#5c4431', cap='#50392a', nape='#5e4634', back='#4d3a2c', top='#5b4536',
                            flight='#4a382b', under='#d8ccb8', belly='#e6dccb', chest='#e2d5c0', thigh='#e0d3bf', beat=2.7, amp=28, eye='#5a3a20', tail='#9f4d2a', skull=.033, fan=.19, open=74, tips='#33281f', marks='#54402f'),
    'green_heron': dict(span=.66, trunk=.18, fat=.040, neck='tucked', broad=1.0, bill=(.062, .0066, 0, '#3a372e'), legs=.10, leg='#d9912e', head='#7a3a24', cap='#1d2b27', nape='#7d3d27', back='#4d6360', top='#3f5a55',
                        flight='#2a3634', under='#5e625e', belly='#7f7a72', chest='#8a4a30', thigh='#7f7a72', beat=3.0, amp=32, eye='#f2c33a'),  # the beat is an estimate
    'white_crowned_pigeon': dict(span=.59, trunk=.155, fat=.040, neck=.018, broad=.94, bill=(.020, .0046, .002, '#e6dcc8'), legs=0, leg='#b4413a', head='#39414d', cap='#f7f6f2', nape='#3f5a58', back='#39414d', top='#3b4450',
                                 flight='#2b323c', under='#49525e', belly='#434c58', chest='#3f4854', thigh='#434c58', beat=5.5, amp=40, eye='#f1ead2', tail='#2e353f', skull=.0165, fan=.125, open=44),  # the beat is an estimate
}


def shingled(a):
    """Feathers with the outer edge raised so that neighbours overlap cleanly, as on Floridamon's eagle."""
    def feather(name, root, tip, width, face, bone, paint, bend=0.0, segments=6, detail=1.0, tip_round=.75, thickness=None, opacity=1.0):
        root, tip, face = (np.asarray(x, np.float64) for x in (root, tip, face))
        ln = np.linalg.norm(tip - root)
        T = (tip - root) / ln
        q = np.sign(root[0] + T[0] * ln * .5) or 1.0
        out = np.array([-T[2], 0, T[0]]) * q * np.sign(face[1] or 1)
        F = face / np.linalg.norm(face) - out * .18 * np.sign(face[1] or 1)
        F = F - T * (F @ T)
        F /= np.linalg.norm(F)
        S = np.cross(T, F)
        end = tip_round + (1 - tip_round) * np.array([0, .55, .86, 1])
        u = np.concatenate([np.linspace(0, tip_round, max(segments - 2, 2))[:-1], end])
        prof = np.minimum(1, u / .22 + .3) * np.sqrt(np.clip(1 - (np.clip(u - tip_round, 0, 1) / (1.002 - tip_round)) ** 2, 0, 1))
        prof = np.clip(prof, .10, 1)
        x = np.array([-1, 0, 1.0])
        P = (root + (tip - root) * u[:, None])[:, None] + (F * (bend * np.sin(np.pi * u))[:, None])[:, None] + S * (x[None, :, None] * (prof * width / 2)[:, None, None]) \
            - F * ((x ** 2)[None, :, None] * (prof * width * .06)[:, None, None])
        return a.sheet(name, P, bone, paint, F, thickness or width * .03, opacity=opacity, detail=detail)
    return feather


def wing_skin(a, q, J, bones, depth, front, height, camber, paint, nu=30, nv=15):
    """A smooth coat of small coverts wrapped round the arm."""
    P0, ku = spline(np.asarray(J, float) * [q, 1, 1], nu)
    u = np.linspace(0, 1, nu)
    hand = np.clip((u - ku[2]) / (1 - ku[2]), 0, 1)
    ang = np.radians(93 - 62 * hand)
    d = np.stack([q * np.cos(ang), 0 * ang, -np.sin(ang)], 1)
    taper = 1 - .55 * hand ** 1.5
    dep, hgt = depth * taper, height * (1 - .55 * u) * np.sqrt(np.clip((1.03 - u) / .12, 0, 1))
    v = np.linspace(0, 1, nv)
    cf = (1 + np.cos(2 * np.pi * v)) / 2
    th = 1.6 * np.sqrt(cf) * (1 - .93 * cf) * np.sign(.5 - v + 1e-9)
    X = -front * taper[:, None] + (dep + front * taper)[:, None] * cf[None]
    P = P0[:, None] + d[:, None] * X[..., None]
    P[..., 1] += hgt[:, None] * th[None] + camber * np.sin(np.clip(X / (depth * 2.2), 0, 1) * np.pi)
    g = _grid(P)
    if (g[2] * (g[0] - np.repeat(P.mean(1), nv, 0))).sum() < 0:
        g = _grid(P, flip=True)
    w1, w2 = smoothstep(ku[1] - .07, ku[1] + .07, g[3]), smoothstep(ku[2] - .07, ku[2] + .07, g[3])
    a._surf(f'skin{"L" if q > 0 else "R"}', [g], [1], lambda V, uu, vv: {bones[0]: 1 - w1, bones[1]: w1 * (1 - w2), bones[2]: w1 * w2}, paint, 1.0, None, 1.2)


def bands(u, n):
    """Pale bars across a feather, n from root to tip."""
    return smoothstep(.35, .75, np.sin(2 * np.pi * n * u))


def make(id):
    b = BIRDS[id]
    a = Animal(f'{id}_flying')
    a.feather = shingled(a)
    k = b['span'] / 2.11
    T, R = b['trunk'], b['fat']
    tucked = b['neck'] == 'tucked'
    bill, thick, bend, bill_col = b['bill']

    # ---- bones ----
    a.bone('body', 'root', (0, 0, 0))
    a.bone('neck', 'body', (0, .1 * R, .42 * T))
    head_at = np.array([0, .75 * R, .74 * T]) if tucked else np.array([0, .25 * R, .46 * T + b['neck']])
    a.bone('head', 'neck', head_at)
    a.bone('tail', 'body', (0, .1 * R, -.48 * T))
    a.bone('legs', 'body', (0, -.35 * R, -.36 * T))

    # ---- trunk, neck and head in one skin ----
    s = a.solid('body', None, tris=5200, res=190, detail=1.2)
    s.add(Loft([[0, .10 * R, .50 * T, .52 * R, .50 * R, .62 * R], [0, .02 * R, .30 * T, .92 * R, .74 * R, .98 * R], [0, 0, .06 * T, R, .74 * R, .92 * R], [0, .04 * R, -.22 * T, .78 * R, .56 * R, .66 * R],
                [0, .10 * R, -.48 * T, .44 * R, .30 * R, .36 * R], [0, .12 * R, -.66 * T, .24 * R, .14 * R, .16 * R]], n=120), bone=['body', 'body', 'body', 'body', 'body', 'tail'], k=.4 * R, tag='torso')
    n0 = .40 * R
    if tucked:  # the neck folds back on itself and rests on the shoulders, with a bulge below
        s.add(Loft([[0, .05 * R, .40 * T, .62 * R, .62 * R], [0, -.42 * R, .60 * T, .52 * R, .62 * R], [0, -.20 * R, .74 * T, .42 * R, .52 * R], [0, .28 * R, .72 * T, .36 * R, .42 * R], [0, .62 * R, .66 * T, .32 * R, .34 * R],
                    [*head_at, .32 * R, .32 * R]], n=110), bone=['body', 'neck', 'neck', 'neck', 'head', 'head'], k=.22 * R, tag='neck')
    else:
        s.add(Loft([[0, .08 * R, .42 * T, .62 * R, .60 * R], [0, .05 * R, .46 * T + b['neck'] * .28, n0 * .92, n0], [0, .10 * R, .46 * T + b['neck'] * .66, n0 * .72, n0 * .76], [*head_at, n0 * .74, n0 * .74]], n=110),
              bone=['body', 'neck', 'neck', 'head'], k=.3 * R, tag='neck')
    hr = b.get('skull') or (thick * 1.9 if id != 'laughing_gull' else thick * 3.2)
    hc = head_at + [0, .02 * R, hr * 1.0]
    s.add(Ellipsoid(hc, (hr * .92, hr, hr * b.get('round', 1.75))), bone='head', k=hr * .9, tag='head')

    def coat(c):
        n1, st = noise(c.P, 9 / R * .08, 3), streaks(c.P, [0, -.1, -1], 260, 9)
        h, edge, cid = scales(*c.uv('torso'), 30, 13)
        z, y = c.z / T, c.y / R
        up = smoothstep(-.15, .30, y + .15 * (n1 - .5))
        col = mix(b['belly'], b['back'], up)
        col = mix(col, b['chest'], smoothstep(.34, .52, z + .06 * (st - .5)) * (1 - .75 * up))
        nk = smoothstep(.02, -.004, c.dist('neck') - .0 * z) * smoothstep(.44, .56, z)
        col = mix(col, b['nape'], nk * smoothstep(-.1, .35, y - (.0 if tucked else .1)))
        if tucked and id != 'great_egret':  # a dark-dotted line down the pale front of the neck
            col = mix(col, b['chest'], nk * smoothstep(.0, -.4, y))
            dots = smoothstep(.55, .75, noise(c.P * [1, 1, .35], 170, 2)) * np.exp(-(c.x / (R * .22)) ** 2) * smoothstep(.5, .7, z) * smoothstep(.1, -.3, y)
            col = mix(col, '#2a2320', np.clip(dots, 0, 1) * .8)
        hd = smoothstep(hr * .5, -hr * .1, c.dist('head'))
        col = mix(col, b['head'], hd)
        cap = hd * smoothstep(.30, .62, (c.y - hc[1]) / hr + .12 * (n1 - .5)) * smoothstep(1.55, 1.2, (c.z - hc[2]) / hr)
        if id == 'laughing_gull':
            cap = hd
        if id == 'great_blue_heron':  # the black band runs over the eye to the back of the head and leaves the crown white
            cap = hd * smoothstep(.20, .40, (c.y - hc[1]) / hr) * smoothstep(.30, .50, np.abs(c.x) / hr) * smoothstep(1.1, .7, (c.z - hc[2]) / hr)
        if id == 'sandhill_crane':
            cap = hd * smoothstep(.25, .5, (c.y - hc[1]) / hr) * smoothstep(.1, .5, (c.z - hc[2]) / hr)
        col = mix(col, b['cap'], cap)
        if 'face' in b:
            col = mix(col, b['face'], hd * smoothstep(.45, .85, (c.z - hc[2]) / hr))
        if 'marks' in b:  # dark streaks across the belly
            col = mix(col, b['marks'], smoothstep(.46, .60, noise(c.P * [1, 1, .4], 70, 2)) * np.exp(-((z + .06) / .14) ** 2) * smoothstep(.1, -.3, y) * .85)
        c.rgb = col * (1 + .10 * (st - .5) + .06 * (cid - .5) - .06 * edge)[:, None]
        c.height = h * .0010 * (1 - hd) + st * .0006
        c.rough[:] = .82
    s.paint = coat

    # ---- bill ----
    b0 = hc + [0, -hr * .16, hr * .9]
    m = a.solid('bill', None, tris=900, res=100, detail=1.6)
    rows = [[*(b0 + [0, -bend * f * f, bill * f]), thick * w, thick * h_] for f, w, h_ in ((-.10, .95, 1.0), (.10, .80, .88), (.45, .52, .56), (.80, .32, .34), (.985, .10, .10))]
    if b.get('spoon'):
        rows = [[*(b0 + [0, -bend * f * f, bill * f]), thick * w, thick * h_] for f, w, h_ in ((-.10, .95, .9), (.12, .85, .6), (.50, .72, .34), (.74, 1.25, .26), (.88, 2.5, .24), (.97, 2.1, .2), (1.0, .9, .14))]
    m.add(Loft(rows, n=80), bone='head', k=thick * .1, tag='bill')
    if 'pouch' in b:
        m.add(Loft([[*(b0 + [0, -thick * 1.3, -.02]), thick * .8, thick * 1.5], [*(b0 + [0, -thick * 1.5, bill * .3]), thick * .75, thick * 1.7], [*(b0 + [0, -thick * .9, bill * .75]), thick * .35, thick * .6]], n=60), bone='head', k=thick * .6, tag='pouch')

    def bill_paint(c):
        f = np.clip((c.z - b0[2]) / bill, 0, 1)
        n = noise(c.P, 120, 3)
        col = mix(bill_col, bill_col, 0 * f) * (.88 + .24 * n)[:, None]
        if 'pouch' in b:
            col = mix(col, b['pouch'], smoothstep(.0, -thick * .9, c.y - b0[1]))
        elif id in ('white_ibis', 'laughing_gull'):
            col = mix(col, '#3a1512', smoothstep(.62, .95, f) * .75)
        elif id == 'great_blue_heron':
            col = mix(col, '#5a5348', smoothstep(.10, -.4, (b0[1] - c.y) / thick) * .55)
        c.rgb, c.height = col, n * .0002
        c.rough[:] = .38
    m.paint = bill_paint
    for q, _ in both():
        if id in ('barred_owl', 'great_horned_owl'):  # both eyes look ahead
            a.eye((q * hr * .40, hc[1] + hr * .12, hc[2] + hr * .86), hr * .19, (q * .25, 0, 1), iris=b['eye'], pupil_size=.6)
        else:
            a.eye((q * hr * .78, hc[1] + hr * .22, hc[2] + hr * .62), hr * .24, (q, .05, .35), iris=b['eye'], pupil_size=.5)

    if 'ears' in b:
        for q, _ in both():
            m = a.solid(f'ear{q}', lambda c: (setattr(c, 'rgb', mix(b['ears'], b['ears'], 0 * c.x)), c.rough.__setitem__(slice(None), .85)), tris=120, res=50)
            m.add(Loft([[*(hc + [q * hr * .45, hr * .62, hr * .25]), hr * .20, hr * .15], [*(hc + [q * hr * .62, hr * 1.05, -hr * .15]), hr * .15, hr * .11], [*(hc + [q * hr * .72, hr * 1.42, -hr * .62]), hr * .04, hr * .03]], n=40), bone='head')
    if 'crest' in b:
        m = a.solid('crest', lambda c: (setattr(c, 'rgb', mix(b['crest'], b['crest'], 0 * c.x) * (.8 + .4 * streaks(c.P, [0, .4, -1], 260, 9))[:, None]), c.rough.__setitem__(slice(None), .85)), tris=300, res=70)
        m.add(Loft([[*(hc + [0, hr * .55, hr * .9]), hr * .30, hr * .22], [*(hc + [0, hr * .95, -hr * .2]), hr * .42, hr * .42], [*(hc + [0, hr * 1.25, -hr * 1.5]), hr * .24, hr * .34], [*(hc + [0, hr * 1.30, -hr * 2.6]), hr * .06, hr * .10]], n=60), bone='head', tag='crest')

    # ---- wings ----
    J = np.array([[.060, .030, .120], [.270, .062, .100], [.490, .060, .175], [.685, .040, .125]]) * [k, k, k]
    J[0] = [R * .62, R * .42, T * .24]
    J[:, 2] += T * .24 - J[0, 2] + np.array([0, -.02, .05, .0]) * k
    prim = .40 * k * (1.06 if b['broad'] < .85 else 1)
    sec = .290 * k * b['broad']

    def vanes(which):
        def f(c):
            n = noise(np.stack([c.u * 5, c.v * 2, c.P[:, 0] * 4], 1), 1.3, 2)
            hi, lo = b['flight'], b['flight'] if b.get('black') else b['under']
            if which == 's' and id in ('great_blue_heron', 'sandhill_crane', 'brown_pelican'):
                hi = '#%02x%02x%02x' % tuple(int(.55 * int(b['flight'][i:i + 2], 16) + .45 * int(b['top'][i:i + 2], 16)) for i in (1, 3, 5))
            up, dn = mix(hi, hi, n) * (.90 + .2 * n)[:, None], mix(lo, lo, n) * (.86 + .2 * n)[:, None]
            col = np.where((c.side > 0)[:, None], up, dn)
            if 'tips' in b and which == 'p':
                col = mix(col, b['tips'], smoothstep(.62, .78, c.u) if id == 'white_ibis' else smoothstep(.30, .55, c.u))
            if 'bars' in b:
                col = mix(col, b['bars'], bands(c.u, 6 if which == 's' else 8) * smoothstep(.98, .86, c.u))
            if 'patch' in b and which == 'p':
                col = mix(col, b['patch'], smoothstep(.44, .36, c.u))
            if id == 'laughing_gull' and which == 's':
                col = mix(col, '#ffffff', smoothstep(.84, .9, c.u))
            return col
        return f

    def skin(c):
        cf = (1 + np.cos(2 * np.pi * c.v)) / 2
        h, e, cid = scales(cf ** .8, c.u, 6, 24)
        n = noise(c.P, 22, 3)
        up = smoothstep(.535, .505, c.v)
        top = mix(b['top'], b['top'], n) * (.92 + .16 * n)[:, None]
        if 'shoulder' in b:
            top = mix(top, b['shoulder'], smoothstep(.45, .12, cf) * smoothstep(.75, .35, c.u))
        if id == 'great_blue_heron':
            top = mix(top, '#e8e2d6', np.exp(-((c.u - .60) / .05) ** 2) * smoothstep(.35, .1, cf) * .8)  # pale 'headlights' at the bend of the wing
        low = mix(b['under'], b['marks'], smoothstep(.62, .80, cf) * smoothstep(.55, .45, c.u)) if 'marks' in b else mix(b['under'], b['under'], n)
        c.rgb = mix(low, top, up) * (.93 + .14 * cid - .07 * e)[:, None]
        c.height = h * .0012
        c.rough[:] = .82

    wings = {}
    for q, L in both():
        wings[L] = spread_wing(
            a, q, J, 'body', .30 * k,
            primaries=dict(n=10, len=prim, width=.066 * k, paint=vane(vanes('p'), shaft='#8a8378', edge=.10), shape=lambda t: .70 + .30 * np.sin(np.pi * .5 * min(1, t * 1.25)) - .12 * max(0, t - .8) / .2),
            secondaries=dict(n=16, len=sec, width=.060 * k, paint=vane(vanes('s'), shaft='#8a8378', edge=.10), shape=lambda t: 1.0 - .05 * np.cos(np.pi * t)),
            coverts=[], arm_paint=skin, arm=.0055 * k, tip_angle=13, hand_sweep=97)
        wing_skin(a, q, J, wings[L], .150 * k * b['broad'], .019 * k, .020 * k, .008 * k, skin)

    # ---- tail and legs ----
    tail_col = b.get('tail', b['flight'] if b.get('black') else b['back'])
    fan, vanes_ = b.get('fan') or .30 * T + .04, vane(lambda c: mix(tail_col, b['bars'], bands(c.u, 5)), edge=.08) if 'bars' in b else vane(tail_col, edge=.08)

    def tail_paint(c):
        vanes_(c)
        if 'outer' in b:
            c.rgb = mix(c.rgb, b['outer'], smoothstep(.27, .31, np.abs(c.x) / np.maximum(-c.z - .56 * T + .02, .02)) * .95)
        if id == 'red_tailed_hawk':  # a thin dark line before the pale tip, and pale from below
            c.rgb = mix(mix(c.rgb, '#2e211a', np.exp(-((c.u - .90) / .02) ** 2) * .9), '#d9a98c', (c.side < 0) * .55)
    tail_fan(a, 'tail', (0, .10 * R, -.56 * T), fan, .050 * k + (.10 * fan if 'open' in b else .012), 11, b.get('open', 34), tail_paint, round_=.10)

    def shank(c):
        n = noise(c.P, 200, 2)
        c.rgb = mix(b['leg'], b['leg'], n) * (.85 + .3 * n)[:, None]
        c.height = n * .0003
        c.rough[:] = .6
    if b['legs']:
        far = -.60 * T - .30 * T - b['legs'] * .62
        for q, L in both():
            r = .0052 * k + .0012
            hip = [q * .30 * R, -.42 * R, -.40 * T]
            th = a.solid(f'thigh{L}', lambda c: (setattr(c, 'rgb', mix(b['thigh'], b['thigh'], 0 * c.x) * (.9 + .2 * noise(c.P, 40, 2))[:, None]), c.rough.__setitem__(slice(None), .85)), tris=300, res=60)
            th.add(Loft([[q * .34 * R, -.20 * R, -.22 * T, .32 * R], [*hip, .22 * R], [q * .28 * R, -.36 * R, -.62 * T, .10 * R]]), bone='legs', tag='t')
            a.tube(f'shank{L}', [[q * .28 * R, -.38 * R, -.55 * T, r * 1.2], [q * .26 * R, -.30 * R, far * .7, r * 1.15], [q * .22 * R, -.22 * R, far, r]], 'legs', shank, sides=8, segments=14, detail=.8)
            for i, w in enumerate((-.22, 0, .22)):
                ln = .055 * k + .02
                a.tube(f'toe{L}{i}', [[q * .22 * R, -.22 * R, far, r], [q * .22 * R + w * ln * .8, -.24 * R, far - ln * .55, r * .8], [q * .22 * R + w * ln, -.30 * R, far - ln * 1.1, r * .3]], 'legs', shank, sides=6, segments=8, detail=.7)

    # ---- movement ----
    amp = b['amp']

    def beat(u, down=.55):
        u %= 1
        if u < down:
            return np.cos(np.pi * u / down), 0.0
        w = (u - down) / (1 - down)
        return -np.cos(np.pi * w), np.sin(np.pi * w) ** 2

    bow = -9 if id != 'laughing_gull' else -14  # wading birds fly on bowed wings

    def flap(t, p):
        s0, s1, s2 = beat(t), beat(t - .06), beat(t - .12)
        pull = np.sin(2 * np.pi * (t - .02))
        for q, L in both():
            w0, w1, w2 = wings[L]
            p.rot(w0, z=q * (6 + amp * s0[0]), x=7 * pull)
            p.rot(w1, z=q * (bow * .5 + .24 * amp * s1[0] - 10 * s1[1]), x=4 * pull, y=-q * 9 * s1[1])
            p.rot(w2, z=q * (bow + .38 * amp * s2[0] - 18 * s2[1]), x=3 * pull, y=q * 26 * s2[1])
        lift = np.sin(2 * np.pi * (t - .30))
        p.move('body', y=.030 * k * lift)
        p.rot('body', x=-1.6 * lift)
        p.rot('head', x=1.6 * lift)
        p.rot('legs', x=1.5 * np.sin(2 * np.pi * (t - .45)))

    def glide(t, p):
        w = np.sin(2 * np.pi * t)
        for q, L in both():
            w0, w1, w2 = wings[L]
            p.rot(w0, z=q * (8 + 1.4 * w))
            p.rot(w1, z=q * bow * .7)
            p.rot(w2, z=q * (bow * 1.1 + 2.0 * np.sin(2 * np.pi * t - .8)))
        p.move('body', y=.006 * k * w)
    a.animate(glide, seconds=3, fps=10)
    a.clip('move', flap, seconds=1 / b['beat'], fps=48, speed=9)
    if WING:
        a.id = f'{id}_wing'
        a.comps = [c for c in a.comps if c.name == 'skinL' or c.name.startswith('wingL')]
    a.save()


WING = sys.argv[1:2] == ['wing']
for name in sys.argv[2 if WING else 1:]:
    make(name)
