"""Ospreys that stand. Floridamon's own osprey is always on the wing, so nests, branches and the night need a second body with folded wings.
Usage: osprey.py osprey|osprey_young      writes out/<id>.glb
Size, colours and the look of a young bird (pale edge on every dark feather, orange eye) follow the Florida Fish and Wildlife Conservation Commission, Audubon's field guide and the UF/IFAS sheet WEC476.
The feather paints are those of Floridamon's flying osprey, so that the bird is the same when it opens its wings."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import *  # noqa: E402,F403
from kit.birds import _line  # noqa: E402

ID = sys.argv[1] if len(sys.argv) > 1 else 'osprey'
YOUNG = ID == 'osprey_young'
a = Animal(ID)
EDGE = '#d9c3a0' if YOUNG else '#8d7660'  # young birds look scaly
FE = dict(tilt=.16, fold=True)


def feather(name, root, tip, width, face, bone, paint, bend=0.0, segments=6, detail=1.0, tip_round=.75, thickness=None, opacity=1.0):
    """Like the kit's, but shingled: the outer edge is raised, so neighbours overlap cleanly."""
    root, tip, face = (np.asarray(x, np.float64) for x in (root, tip, face))
    ln = np.linalg.norm(tip - root)
    T = (tip - root) / ln
    F = face - T * (face @ T)
    F /= np.linalg.norm(F)
    S = np.cross(T, F)
    out = S * (np.sign(S[0] * (root[0] + T[0] * ln * .5)) or 1)
    F = F - out * FE['tilt']
    F /= np.linalg.norm(F)
    S = np.cross(T, F)
    end = tip_round + (1 - tip_round) * np.array([0, .55, .86, 1])
    u = np.concatenate([np.linspace(0, tip_round, max(segments - 2, 2))[:-1], end])
    prof = np.clip(np.minimum(1, u / .22 + .3) * np.sqrt(np.clip(1 - (np.clip(u - tip_round, 0, 1) / (1.002 - tip_round)) ** 2, 0, 1)), .10, 1)
    x = np.array([-1, 0, 1.0])
    P = (root + (tip - root) * u[:, None])[:, None] + (F * (bend * np.sin(np.pi * u))[:, None])[:, None] \
        + S * (x[None, :, None] * (prof * width / 2)[:, None, None]) - F * ((x ** 2)[None, :, None] * (prof * width * .07)[:, None, None])
    return a.sheet(name, P, bone, paint, F, thickness or width * .03, opacity=opacity, detail=detail)


a.feather = feather


def lay_wing(solid, q, bone, top, bottom, rows, tilt=.16):
    """A folded wing whose feathers follow the body along their whole length, from Floridamon's hawks. top, bottom, rows: as in the kit's folded_wing."""
    todo, tr = [], .74
    st = np.array([0, .20, .40, .58, tr, tr + .55 * (1 - tr), tr + .86 * (1 - tr), 1])
    top, bottom = np.asarray(top, float), np.asarray(bottom, float)
    for k, row in enumerate(rows):
        r0, r1 = row.get('r', (.02, .98))
        for i in range(row['n']):
            t = i / max(row['n'] - 1, 1)
            r = r0 + (r1 - r0) * t
            s1 = row['s'] + row['len'] * (1 - row.get('taper', 0) * t)
            sv = row['s'] + (s1 - row['s']) * st
            A, B = _line(top, sv), _line(bottom, sv)
            out = np.linalg.norm(A - B, axis=1, keepdims=True) * .45 * np.sin(np.pi * r)
            P = (A * (1 - r) + B * r + out * [.85, .2, -.3]) * [q, 1, 1]
            lift = row.get('lift', 0) + row['width'] * (.05 * (k + 1) + .06 * st - .30 * (st == 0))
            todo.append((k, i, row, P, lift, smoothstep(1.10, .98, sv)))
    P = np.concatenate([x[3] for x in todo])
    lift, pull = np.concatenate([x[4] for x in todo]), np.concatenate([x[5] for x in todo])
    solid._reach = 1e3
    e = max(p.shape.radius for p in solid.parts) * 2e-3
    for _ in range(7):
        n, d = solid.grad(P, e)
        P = P - n * np.where(d < lift, d - lift, (d - lift) * pull)[:, None]
    n, _ = solid.grad(P, e)
    for j, (k, i, row, *_) in enumerate(todo):
        c, N, w = P[j * 8:j * 8 + 8].copy(), n[j * 8:j * 8 + 8].copy(), pull[j * 8:j * 8 + 8]
        for m in range(1, 8):  # past the end of the body keep the last good normal
            N[m] = N[m] * w[m] + N[m - 1] * (1 - w[m])
        for _ in range(2):
            c[1:-1] = c[1:-1] * .5 + (c[:-2] + c[2:]) * .25
            N[1:-1] = N[1:-1] * .5 + (N[:-2] + N[2:]) * .25
        T = np.gradient(c, st, axis=0)
        T /= np.linalg.norm(T, axis=1, keepdims=True)
        S = np.cross(T, N)
        S *= np.sign((S @ [0, -1, 1]).mean())  # toward the belly
        F = N - S * tilt
        F -= T * (F * T).sum(1, keepdims=True)
        F /= np.linalg.norm(F, axis=1, keepdims=True)
        S = np.cross(T, F)
        prof = np.minimum(1, st / .2 + .45) * np.sqrt(np.clip(1 - (np.clip(st - tr, 0, 1) / (1.002 - tr)) ** 2, 0, 1))
        wd, x = np.clip(prof, .10, 1) * row['width'], np.array([-1, 0, 1.0])
        G = c[:, None] + S[:, None] * (x[None, :, None] * wd[:, None, None] / 2) - F[:, None] * ((x ** 2)[None, :, None] * wd[:, None, None] * .09)
        a.sheet(f'w{"L" if q > 0 else "R"}{k}_{i}', G, bone, row['paint'], N.mean(0), row['width'] * .03)


# ---- bones: it stands with its back sloping down at some 45 degrees, wing tips past the tail ----------------------------------------
FEET = dict(L=.022, R=-.004)
a.bone('hips', 'root', (0, .217, -.012))
a.bone('body', 'hips', (0, .217, -.012))
a.bone('chest', 'body', (0, .27, .046))
a.bone('neck', 'chest', (0, .323, .094))
a.bone('head', 'neck', (0, .36, .112))
a.bone('jaw', 'head', (0, .367, .132))
a.bone('tail', 'body', (0, .131, -.108))
RT, SOLE = .0062, .0078
for q, L in both():
    a.bone(f'thigh{L}', 'hips', (q * .036, .187, .004))
    a.bone(f'shin{L}', f'thigh{L}', (q * .038, .063, -.012))
    a.bone(f'foot{L}', f'shin{L}', (q * .042, SOLE, FEET[L]))
    a.bone(f'toes{L}', f'foot{L}', (q * .042, SOLE, FEET[L] + .018))

# ---- body: long and slim, small flat head with a shaggy nape ---------------------------------------------------------------------------
UP = (0, .74, -.67)
s = a.solid('body', None, tris=6400, res=220, detail=1.3)
s.add(Loft([[0, .367, .112, .0265, .025, .027], [0, .335, .100, .0310, .029, .033], [0, .302, .080, .0450, .038, .050], [0, .261, .040, .0600, .046, .064],
            [0, .213, -.014, .0585, .044, .060], [0, .165, -.068, .0440, .034, .042], [0, .129, -.112, .0275, .020, .024], [0, .097, -.156, .0150, .009, .012]], n=128, up=UP),
      bone=['head', 'neck', 'chest', 'chest', 'body', 'body', 'body', 'tail'], k=.03, tag='torso')
s.add(Ellipsoid((0, .382, .1220), (.0262, .0240, .0345)), bone='head', k=.02, tag='head')
s.add(Ellipsoid((0, .3775, .1500), (.0150, .0155, .0150)), bone='head', k=.014, tag='face')
s.add(Ellipsoid((0, .381, .0930), (.0185, .0160, .0200)), bone='head', k=.02, tag='nape')
for q, L in both():
    s.add(Loft([[q * .036, .307, .070, .018, .021], [q * .058, .273, .030, .019, .034], [q * .060, .217, -.026, .016, .036], [q * .042, .161, -.084, .012, .024], [q * .022, .127, -.122, .008, .012]], up=UP),
          bone=['chest', 'chest', 'body', 'body', 'body'], k=.025, tag='wing')
    # white trousers, short and tight, with a long bare shank below
    s.add(Loft([[q * .034, .191, .010, .032, .038], [q * .037, .135, .010, .0225, .0270], [q * .038, .081, -.004, .0125, .0145], [q * .038, .061, -.010, .0085, .0095]]), bone=['body', f'thigh{L}', f'thigh{L}', f'shin{L}'], k=.04, tag='thigh')
    s.add(Ellipsoid((q * .0170, .393, .1380), (.0070, .0038, .0135)), bone='head', k=.006, tag='brow')
    s.cut(Ellipsoid((q * .0238, .385, .1390), (.0055, .0060, .0072)), k=.004)


def plumage(c):
    u, v = c.uv('torso')
    n1, n2 = noise(c.P, 18, 3), noise(c.P, 90, 3)
    h, edge, cid = scales(u, v, 30, 11)
    hd = np.max([c.tag('head', .012), c.tag('face', .008), c.tag('nape', .010)], 0)
    th = c.tag('thigh', .008) * smoothstep(.180, .150, c.y)
    st = streaks(c.P, [0, -.8, -.6], 460, 9)
    white = mix('#f1ece2', '#ffffff', n1)
    neck = band(u, .33, .045, .05) * smoothstep(.45, .62, np.abs(v)) * smoothstep(.42, .70, .55 * cid + .6 * n1 - .05)  # the brown necklace across the breast
    white = mix(white, '#8a6647', np.clip(neck, 0, 1) * .75)
    brown = mix('#2b1f18', '#483628', smoothstep(.25, .8, n1))
    brown = mix(brown, EDGE, smoothstep(.62, 1, edge) * (.8 if YOUNG else .55))
    back = smoothstep(.47, .41, np.abs(v) + (cid - .5) * .05) * smoothstep(.13, .20, u)
    back = np.maximum(back, c.tag('wing', .006)) * (1 - hd) * (1 - th)
    # chocolate mask from the bill through the eye down the side of the neck, joined to the back
    zz = np.clip((.166 - c.z) / .085, 0, 1)
    line = .3845 - .020 * smoothstep(.55, 1, zz)
    mask = band((c.y + .006 * (n2 - .5) - line) / (.0038 + .0075 * smoothstep(.12, .75, zz) + .001), 0, 1, .35) * smoothstep(.068, .080, c.z) * smoothstep(.007, .012, np.abs(c.x))
    side = smoothstep(.014, .024, np.abs(c.x)) * band((c.y - .340) / .045, 0, 1, .4) * smoothstep(.115, .090, c.z)  # down to the shoulder
    nape = smoothstep(.108, .096, c.z) * smoothstep(.305, .327, c.y) * smoothstep(.026, .016, np.abs(c.x)) * (.45 + .55 * smoothstep(.4, .6, st))
    crown = smoothstep(.010, .003, np.abs(c.x)) * smoothstep(.396, .403, c.y) * smoothstep(.42, .62, n2) * .55 * hd
    dark = np.clip(np.max([back, mask, nape, crown, side * .9], 0), 0, 1)
    if YOUNG:  # a streaky crown and a buff wash on the breast
        white = mix(white, '#5b4331', smoothstep(.55, .72, st) * smoothstep(.391, .401, c.y) * hd * .6)
        white = mix(white, '#dcc19a', band(u, .33, .07, .08) * smoothstep(.5, .7, np.abs(v)) * .35 * (1 - hd))
    col = mix(white, brown, dark)
    fea = (1 - hd) * (1 - th) * (.4 + .6 * back)
    c.rgb = col * (1 - .10 * edge * fea + .10 * (st - .5) + .05 * (cid - .5) * fea)[:, None]
    c.height = h * .0010 * (1 - hd) * (1 - th) + st * .0006
    c.rough[:] = .82


s.paint = plumage


# ---- bill: black, long hooked tip, slate cere; the lower half opens -----------------------------------------------------------------------
def bill_paint(c):
    z = (c.z - .1570) / .0300
    col = mix('#17171a', '#3a3b40', noise(c.P, 380, 3) * smoothstep(.95, .4, z))
    col = mix(col, mix('#7e8b98', '#a5afb6', noise(c.P, 300, 2)), smoothstep(.34, .28, z))
    c.rgb = mix(col, '#0e0d0e', smoothstep(.5, .2, c.ao) * .7)
    c.rough[:] = .34


def beak(z, y, hw, hu, hd=None):
    return [0, .3790 + y * .0092, .1570 + z * .0300, hw * .0095, hu * .0092, (hd or hu) * .0092]


up_ = a.solid('bill', bill_paint, tris=1100, res=110, detail=2.2)
up_.add(Loft([beak(-.18, 0, 1.0, 1.0), beak(.12, .02, .95, .97), beak(.42, -.06, .74, .84), beak(.70, -.36, .46, .60), beak(.90, -.95, .24, .40), beak(.99, -1.75, .07, .12)], n=96), bone='head', tag='upper')
low = a.solid('lower', bill_paint, tris=420, res=70, detail=2.0)
low.add(Loft([beak(-.85, -1.00, .70, .34), beak(-.25, -1.04, .84, .34), beak(.25, -1.08, .68, .32), beak(.55, -1.08, .42, .24), beak(.76, -1.05, .16, .12)], n=64), bone='jaw', tag='lower')
gape = a.solid('gape', lambda c: setattr(c, 'rgb', mix('#8d3b3c', '#c4696a', noise(c.P, 260, 2))), tris=160, res=40, detail=1.0)  # the pink inside of an open mouth
gape.add(Loft([beak(-.30, -.86, .60, .14), beak(.20, -.88, .48, .12), beak(.52, -.90, .24, .08)], n=48), bone='jaw')
for q, L in both():
    a.eye((q * .0205, .385, .1390), .0062, (q, .06, .42), iris='#d9772a' if YOUNG else '#f0c220', pupil_size=.46)


# ---- folded wings, nearly black-brown, reaching past the tail --------------------------------------------------------------------------------
def tone(c, dark, light):
    return mix(dark, light, noise(np.stack([c.u * 4, c.v * 2, c.P[:, 1] * 80], 1), 1.3, 2))


def edged(dark, light, much, tip=.93):
    """A dark feather with its pale rim, narrow in adults and broad in the young."""
    def paint(c):
        rim = np.maximum(smoothstep(tip - (.05 if YOUNG else 0), 1, c.u), smoothstep(.40, .5, np.abs(c.v - .5)) * smoothstep(.35, .75, c.u) * .7)
        return mix(tone(c, dark, light), EDGE if YOUNG else '#a08c76', rim * (min(1, much + .35) if YOUNG else much))
    return vane(paint, shaft='#7a6956', edge=.12)


prim, second, cov = edged('#1d1613', '#33271f', .25, .97), edged('#2a1f19', '#46362a', .5), edged('#302319', '#4e3b2d', .55, .82)
TOP = [[.020, .321, .050], [.024, .28, .000], [.022, .21, -.074], [.012, .133, -.150]]
BOTTOM = [[.052, .305, .092], [.076, .245, .052], [.066, .173, -.026], [.030, .097, -.126]]
ROWS = [
    dict(s=.50, n=7, len=1.02, width=.030, paint=prim, r=(.15, .92), taper=.20),
    dict(s=.34, n=9, len=.72, width=.034, paint=second, r=(.0, .82), taper=.08),
    dict(s=.20, n=10, len=.38, width=.031, paint=cov, r=(.0, .97)),
    dict(s=.08, n=10, len=.28, width=.030, paint=cov, r=(.0, .99)),
    dict(s=-.03, n=9, len=.22, width=.029, paint=cov, r=(.0, 1)),
]
for q, L in both():
    lay_wing(s, q, a.bone(f'wing{L}', 'chest', (q * .046, .3, .058)), TOP, BOTTOM, ROWS)


# ---- tail: twelve barred feathers, square at the end -------------------------------------------------------------------------------------------
def tail_paint(c):
    b = smoothstep(.38, .62, .5 + .5 * np.sin((c.u + .10 * np.abs(c.v - .5)) * 5.5 * 2 * np.pi))
    n = noise(np.stack([c.u * 5, c.v * 2, c.P[:, 0] * 9], 1), 1.3, 2)
    up = mix(mix('#77614c', '#5a4737', n), '#2e221a', b * .85)
    under = mix(mix('#e6dccc', '#f5efe4', n), '#5b4a3c', b * .85)
    return mix(np.where((c.side > 0)[:, None], up, under), '#f3ede2', smoothstep(.95, .985, c.u) * .9)


FE.update(tilt=.12)
tail_fan(a, 'tail', (0, .135, -.100), .205, .040, 12, 17, vane(tail_paint, shaft='#8a7a68'), up=(0, .85, -.53), dirz=(0, -.53, -.85), round_=.05)


# ---- pale blue-grey legs, the feet of a bird that holds slippery fish -------------------------------------------------------------------------------
def foot_paint(c):
    _, e, cid = voronoi(c.P, 420)
    c.rgb = mix('#8f9ba2', '#cdd3d3', cid * .6 + .3 * smoothstep(0, .2, e)) * (.75 + .25 * smoothstep(0, .15, e))[:, None]
    c.height = smoothstep(0, .2, e) * .0004
    c.rough[:] = .6


def claw_paint(c):
    c.rgb[:] = mix('#141314', '#2c2a2b', c.u * 0)
    c.rough[:] = .28


for q, L in both():
    sh, ft, to = f'shin{L}', f'foot{L}', f'toes{L}'
    k, p = np.array([q * .038, .065, -.012]), np.array([q * .042, SOLE, FEET[L]])
    a.tube(f'tarsus{L}', [[*k, RT * 1.25], [*(k * .5 + p * .5), RT * 1.0], [*(p * .85 + k * .15), RT * 1.1], [*p, RT * 1.45]], [sh, sh, sh, sh, sh, ft], foot_paint, sides=9, segments=10)
    for i, (ang, ln) in enumerate([(6, .044), (-40, .036), (58, .036), (172, .032)]):
        d = np.array([np.sin(np.radians(ang) * q), 0, np.cos(np.radians(ang))])
        at = lambda f, y: p * [1, 0, 1] + d * ln * f + [0, y, 0]  # noqa: E731
        b = [ft, ft, to, to, to] if i < 3 else ft
        a.tube(f'toe{L}{i}', [[*at(0, RT * 1.2), RT * 1.2], [*at(.35, RT * 1.5), RT], [*at(.62, RT * 1.05), RT], [*at(.84, RT * 1.2), RT * .85], [*at(1, RT * 1.1), RT * .75]], b, foot_paint, sides=8, segments=9, detail=.9)
        a.tube(f'claw{L}{i}', [[*at(.95, RT * 1.2), RT * .66], [*at(1.25, RT * 1.5), RT * .50], [*at(1.46, RT * .85), RT * .28], [*at(1.54, RT * .10), RT * .05]], to if i < 3 else ft, claw_paint, sides=6, segments=8, detail=.8)

# ---- movement ----------------------------------------------------------------------------------------------------------------------------------------
REST = {b[0]: b[2] for b in a.bones}


def ease(x):
    x = min(max(x, 0.0), 1.0)
    return x * x * x * (x * (6 * x - 15) + 10)


def keys(t, *pts):
    """Track through (time, value) points: eased from one to the next, still wherever two values are the same."""
    for (t0, v0), (t1, v1) in zip(pts, pts[1:]):
        if t <= t1:
            return v0 + (v1 - v0) * ease((t - t0) / (t1 - t0))
    return pts[-1][1]


def stand(p, x=0, y=0, z=0, feet={}):
    """Shifts the hips and keeps both feet where they are, or at feet[L] = (dz, dy, foot pitch)."""
    p.move('hips', x=x, y=y, z=z)
    for q, L in both():
        dz, dy, tip = feet.get(L, (0, 0, 0))
        p.step(f'thigh{L}', f'shin{L}', f'foot{L}', dz=dz - z, dy=dy - y, toe=tip)
        lean = np.degrees(np.arctan2(x, REST[f'thigh{L}'][1] + y))
        p.rot(f'thigh{L}', z=-lean)
        p.rot(f'foot{L}', z=lean)


def breathe(p, t, n):
    u = (t * n) % 1
    b = ease(u / .4) * (1 - ease((u - .4) / .6))
    p.scale('chest', (1 + .018 * b, 1, 1 + .020 * b))
    for q, L in both():
        p.rot(f'wing{L}', z=q * 1.2 * b)


def idle(t, p):
    # quick looks with long stares between them, then a shake that settles the feathers
    breathe(p, t, 3)
    look = keys(t, (0, 8), (.10, 8), (.125, 40), (.27, 40), (.29, 16), (.39, 16), (.415, -38), (.58, -38), (.60, -64), (.70, -64), (.735, 8), (1, 8))
    down = keys(t, (0, 4), (.12, 4), (.15, 24), (.25, 24), (.31, 2), (.42, 2), (.45, 30), (.57, 30), (.62, 4), (1, 4))
    fluff = keys(t, (0, 0), (.78, 0), (.81, 1), (.88, 1), (.93, 0), (1, 0))
    over = keys(t, (0, 0), (.30, 0), (.40, 1), (.72, 1), (.84, 0), (1, 0))
    stand(p, x=.008 * over, y=-.003 * over)
    p.rot('body', z=-2.5 * over)
    p.rot('neck', y=.35 * look, x=.35 * down)
    p.rot('head', y=.65 * look, x=.55 * down, z=keys(t, (0, 0), (.45, 0), (.47, 10), (.56, 10), (.59, 0), (1, 0)))
    p.rot('tail', x=3 * fluff, y=8 * fluff * np.sin(2 * np.pi * 26 * t))
    for q, L in both():
        p.rot(f'wing{L}', z=q * 4 * fluff)


def eat(t, p):
    # stands on the fish and tears strips upward, head end first
    k = keys(t, (0, .2), (.10, 1), (.17, 1), (.22, .74), (.25, .98), (.33, 1), (.38, .55), (.46, .16), (.56, .16), (.66, 1), (.73, 1), (.78, .7), (.84, .3), (1, .2))
    pull = keys(t, (0, 0), (.15, 0), (.21, 1), (.25, 0), (.31, 0), (.36, 1.2), (.41, 0), (.71, 0), (.76, 1.1), (.81, 0), (1, 0))
    gulp = keys(t, (0, 0), (.44, 0), (.47, 1), (.49, .2), (.51, 1), (.54, 0), (.88, 0), (.91, 1), (.95, 0), (1, 0))
    look = keys(t, (0, 0), (.52, 0), (.545, 30), (.57, 30), (.59, -24), (.62, -24), (.65, 0), (1, 0))
    stand(p, y=-.045 * k, z=-.020 * k - .012 * pull)
    p.rot('body', x=30 * k - 4 * pull)
    p.rot('chest', x=14 * k)
    p.rot('neck', x=44 * k - 7 * pull, y=.3 * look)
    p.rot('head', x=30 * k - 12 * pull - 16 * gulp, y=.7 * look, z=8 * np.sin(2 * np.pi * 5 * t) * k)
    p.rot('jaw', x=10 * pull + 14 * gulp)
    p.rot('tail', x=-8 * k)
    for q, L in both():
        p.rot(f'wing{L}', z=q * (7 * k + 4 * pull), x=4 * k)


def call(t, p):
    # leans forward with its wings a little open: a row of loud whistles that rise
    on = keys(t, (0, 0), (.10, 1), (.88, 1), (1, 0))
    cry = on * (.5 + .5 * np.sin(2 * np.pi * (t * 9 - .25)))
    stand(p, y=-.010 * on)
    p.rot('body', x=9 * on)
    p.rot('neck', x=-6 * on - 3 * cry)
    p.rot('head', x=-6 * on - 7 * cry, y=12 * np.sin(2 * np.pi * t))
    p.rot('jaw', x=17 * cry)
    for q, L in both():
        p.rot(f'wing{L}', z=q * (9 * on + 3 * cry), x=5 * on)


def beg(t, p):
    # the food beg of a young bird: crouched, wings drooped and trembling, bill open towards the one that comes home
    cry = .5 + .5 * np.sin(2 * np.pi * 6 * t)
    stand(p, y=-.050 + .004 * np.sin(2 * np.pi * 2 * t))
    p.rot('body', x=24)
    p.rot('neck', x=-20 - 4 * cry)
    p.rot('head', x=-26 - 8 * cry, y=8 * np.sin(2 * np.pi * t), z=5 * np.sin(4 * np.pi * t))
    p.rot('jaw', x=8 + 12 * cry)
    p.rot('tail', x=-6)
    for q, L in both():
        p.rot(f'wing{L}', z=q * (20 + 4 * np.sin(2 * np.pi * 15 * t + q)), x=10 + 3 * np.sin(2 * np.pi * 15 * t))


def shake(t, p):
    # feathers up, a shudder from head to tail
    on = keys(t, (0, 0), (.2, 1), (.8, 1), (1, 0))
    w = np.sin(2 * np.pi * 9 * t) * on
    stand(p, y=-.006 * on)
    p.scale('chest', (1 + .07 * on, 1, 1 + .07 * on))
    p.rot('body', z=5 * w)
    p.rot('head', z=-16 * w, x=8 * on)
    p.rot('tail', y=12 * w)
    for q, L in both():
        p.rot(f'wing{L}', z=q * (12 * on) + 7 * w)


def doze(t, p):
    # low on its feet, head drawn in
    breathe(p, t, 2)
    stand(p, y=-.030)
    p.rot('body', x=-4)
    p.rot('neck', x=-24)
    p.rot('head', x=34, y=10)
    p.move('head', y=-.010, z=-.008)


STRIDE, DUTY, WALK = .12, .62, .62


def move(t, p):
    # an awkward walk on feet made for fish
    feet = {}
    for (q, L), ph in zip(both(), (0, .5)):
        dz, dy = gait(t, ph, STRIDE, .034, DUTY)
        feet[L] = (dz + .006 - FEET[L], dy, 24 * np.sin(np.pi * min(1, dy / .034)))
    mid = t - DUTY / 2
    side = np.cos(2 * np.pi * (mid + .04))
    stand(p, x=.012 * side, y=-.018 + .004 * np.cos(4 * np.pi * mid), feet=feet)
    p.rot('body', x=6, z=-5 * side)
    p.rot('neck', z=2.5 * side)
    p.rot('head', x=-6, z=2.5 * side)
    for q, L in both():
        p.rot(f'wing{L}', z=q * 3)


a.animate(idle, seconds=9, fps=15)
a.clip('eat', eat, seconds=7, fps=18)
a.clip('move', move, seconds=WALK, fps=30, speed=STRIDE / (DUTY * WALK))
a.clip('call', call, seconds=2.2, fps=20)
a.clip('beg', beg, seconds=1.6, fps=30)
a.clip('shake', shake, seconds=1.1, fps=30)
a.clip('doze', doze, seconds=6, fps=8)
a.save()
