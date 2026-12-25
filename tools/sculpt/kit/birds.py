"""Feather helpers shared by all birds: vane paint, folded wings that hug the body, spread wings, tail fans."""
import numpy as np

from .noise import mix, noise, smoothstep
from .shapes import Cone, Loft, _unit, spline


def vane(colour, edge=0.10, shaft='#ffffff', shaft_mix=0.25, rough=0.72):
    """Paint for one feather. colour = '#hex', ('#base', '#tip'), or f(c) -> rgb (N,3) for bars, spots and tips.
    c.u is 0 at the root and 1 at the tip, c.v 0..1 across, c.side +1 on the upper face."""
    def paint(c):
        if callable(colour):
            col = colour(c)
        elif isinstance(colour, str):
            col = mix(colour, colour, 0.0 * c.u)
        else:
            col = mix(colour[0], colour[1], smoothstep(.2, 1, c.u))
        off = np.abs(c.v - .5)
        sh = np.exp(-(off / .04) ** 2) * smoothstep(1, .7, c.u)
        barb = noise(np.stack([c.u * 11 + off * 16, c.v * 3, c.u * 0 + c.P[:, 0] * 20], 1), 9, 2)
        col = col * (.93 + .14 * barb - edge * smoothstep(.34, .5, off) - edge * smoothstep(.86, 1, c.u))[:, None]
        c.rgb = mix(col, shaft, sh * shaft_mix)
        w = np.linalg.norm(np.ptp(c.P, axis=0)) * .02
        c.height = (sh * .35 + barb * .10) * w
        c.rough[:] = rough
    return paint


def _line(pts, s):
    """Point at s along a polyline spline, continuing straight past the end."""
    c, _ = spline(pts, 80)
    s = np.asarray(s, float)
    i = np.clip(s, 0, 1) * 79
    j = np.minimum(i.astype(int), 78)
    p = c[j] * (1 - (i - j))[..., None] + c[j + 1] * (i - j)[..., None]
    L = np.linalg.norm(np.diff(c, axis=0), axis=1).sum()
    return p + _unit(c[-1] - c[-6]) * (np.maximum(s - 1, 0) * L)[..., None]


def folded_wing(a, solid, q, bone, top, bottom, rows, name='w', tuck=0.0):
    """Lay rows of feathers over a wing shape that is already sculpted into `solid`.

    top, bottom: left-side polylines [[x, y, z], ...] from the shoulder backward: upper edge (along the back) and lower
    edge (along the flank). They only need to be near the body; feathers are pushed onto its surface.
    rows: drawn back to front, so list the long flight feathers FIRST and the small shoulder coverts LAST. Each is
      dict(s=start along the wing 0..1, n=count from top to bottom, len=length as a fraction of wing length (may run past
      the end), width=m, paint=vane(...), r=(from, to) part of the depth covered 0 top..1 bottom, lift=extra m,
      slant=how much later (in s) the top feather starts than the bottom one, taper=how much shorter the bottom ones are)
    q: +1 left, -1 right.
    """
    m = np.array([q, 1.0, 1.0])
    top, bottom = np.asarray(top, float), np.asarray(bottom, float)
    span = np.linalg.norm(np.diff(_line(top, np.linspace(0, 1, 40)), axis=0), axis=1).sum()
    for k, row in enumerate(rows):
        n, wd = row['n'], row['width']
        r0, r1 = row.get('r', (0.04, 0.96))
        base = row.get('lift', 0) + wd * .05 * (k + 1)
        for i in range(n):
            t = i / max(n - 1, 1)
            r = r0 + (r1 - r0) * t
            s0 = row['s'] + row.get('slant', 0) * (1 - t)
            s1 = s0 + row['len'] * (1 - row.get('taper', 0) * t)

            def pt(s):
                return (_line(top, s) * (1 - r) + _line(bottom, s) * r) * m
            root, tip = pt(s0), pt(s1)
            root, nr = solid.snap(root, base * .4)
            tip, nt = solid.snap(tip, base + wd * .10, pull=s1 <= 1.02)
            mid, _ = solid.snap((root + tip) / 2, base + wd * .06, pull=s1 <= 1.02)
            face = nr + nt * .6 + np.array([q * .25, 0, 0])
            bend = float((mid - (root + tip) / 2) @ _unit(face))
            a.feather(f'{name}{"L" if q > 0 else "R"}{k}_{i}', root, tip, wd, face, bone, row['paint'],
                      bend=max(bend, 0), segments=row.get('segments', 6), tip_round=row.get('tip_round', .72))
    return span


def tail_fan(a, bone, base, length, width, n, spread, paint, droop=0.0, up=(0, 1, 0), fork=0.0, round_=0.0, name='tail', dirz=(0, 0, -1)):
    """Fan of n tail feathers from `base`. spread = total angle in degrees. fork > 0 lengthens the outer ones,
    round_ > 0 shortens them. droop tilts the fan down (degrees)."""
    base = np.asarray(base, float)
    d0, upv = _unit(np.asarray(dirz, float)), np.asarray(up, float)
    side = _unit(np.cross(upv, -d0))
    for i in range(n):
        t = 0 if n == 1 else i / (n - 1) * 2 - 1
        ang = np.radians(t * spread / 2)
        d = d0 * np.cos(ang) + side * np.sin(ang)
        d = _unit(d - upv * np.sin(np.radians(droop)))
        ln = length * (1 + fork * t * t - round_ * t * t)
        root = base + side * t * width * .30 + upv * (-abs(t) * width * .05)
        a.feather(f'{name}{i}', root, root + d * ln, width, upv, bone, paint, segments=6, tip_round=.82,
                  bend=ln * .02 * (1 - abs(t)))


def spread_wing(a, q, joints, parent, chord, primaries, secondaries, coverts, arm_paint, under=None, arm=0.012, lead=(0, 0, 1),
                name='wing', tip_angle=8, hand_sweep=100):
    """Open wing in flight. Returns [shoulder, elbow, wrist] bone names (rotate z = q * angle to flap).

    joints: left side [[shoulder], [elbow], [wrist], [hand end]] in metres, wing roughly in the XZ plane.
    chord: feather length behind the elbow (m). primaries / secondaries: dict(n, len, width, paint, [shape]) where len is
    the longest feather and shape(t) -> 0..1 length factor (t 0 = innermost). coverts: list of dict(len, width, n, paint)
    from back row to front row, laid on top; `under` the same for the underside (defaults to coverts).
    tip_angle: angle of the outermost primary away from straight out (degrees), hand_sweep: angle of the innermost one.
    arm_paint: paint for the leading edge.
    """
    m = np.array([q, 1.0, 1.0])
    J = [np.asarray(p, float) * m for p in joints]
    L = 'L' if q > 0 else 'R'
    b0 = a.bone(f'{name}{L}0', parent, J[0])
    b1 = a.bone(f'{name}{L}1', b0, J[1])
    b2 = a.bone(f'{name}{L}2', b1, J[2])
    fwd = _unit(np.asarray(lead, float))
    up = np.array([0, 1.0, 0])
    out = np.array([q, 0, 0.0])
    s = a.solid(f'{name}{L}arm', arm_paint, tris=1400, res=120)
    s.add(Loft([[*J[0], arm * 1.5, arm * 1.2], [*J[1], arm * 1.15, arm], [*J[2], arm, arm * .8], [*J[3], arm * .45, arm * .4]], n=64),
          bone=[b0, b1, b2, b2], k=arm, tag='arm')
    # primaries fan out from the hand
    n = primaries['n']
    shape = primaries.get('shape', lambda t: .72 + .28 * np.sin(np.pi * min(1, .25 + t * .62)))
    for i in range(n):
        t = i / (n - 1)
        ang = np.radians(hand_sweep * (1 - t) ** 1.15 + tip_angle * t)
        d = out * np.cos(ang) - fwd * np.sin(ang)
        root = J[2] * (1 - t) + J[3] * t - fwd * arm * .4 + up * (.0012 * (i % 2) - arm * .1 * t)
        tip = root + d * primaries['len'] * shape(t) + up * primaries['len'] * .04 * t
        a.feather(f'{name}{L}p{i}', root, tip, primaries['width'] * (1 - .12 * t), up, b2, primaries['paint'], segments=7, tip_round=.80,
                  bend=primaries['len'] * .02)
    # secondaries and tertials point back from the forearm and upper arm
    n = secondaries['n']
    shape = secondaries.get('shape', lambda t: 1.0)
    for i in range(n):
        t = (i + .5) / n
        x = t * 2
        root = J[2] * (1 - x) + J[1] * x if x < 1 else J[1] * (2 - x) + J[0] * (x - 1)
        root = root - fwd * arm * .4 + up * .0012 * (i % 2)
        ang = np.radians(hand_sweep * (1 - t) + 90 * t)
        d = out * np.cos(ang) - fwd * np.sin(ang)
        a.feather(f'{name}{L}s{i}', root, root + d * secondaries['len'] * shape(t), secondaries['width'], up,
                  b1 if x < 1 else b0, secondaries['paint'], segments=6, tip_round=.85, bend=secondaries['len'] * .02)
    # covert rows above and below
    path = np.stack([J[0], J[1], J[2], J[3]])
    seg = np.linalg.norm(np.diff(path, axis=0), axis=1)
    cum = np.concatenate([[0], np.cumsum(seg)]) / seg.sum()
    for face, sets in ((1, coverts), (-1, under if under is not None else coverts)):
        for r, cv in enumerate(sets):
            for i in range(cv['n']):
                t = (i + .5) / cv['n'] * .97
                j = min(int(np.searchsorted(cum, t, side='right')) - 1, 2)
                f = (t - cum[j]) / (cum[j + 1] - cum[j])
                root = path[j] * (1 - f) + path[j + 1] * f
                h = arm * (.55 + .25 * r) * (1 - .5 * t)
                hand = max(0.0, (t - cum[2]) / (1 - cum[2]))
                ang = np.radians(90 + (hand_sweep - 90) * .5 - 62 * hand)
                d = out * np.cos(ang) - fwd * np.sin(ang)
                root = root + up * face * h + fwd * arm * (.15 + .12 * r)
                tip = root + d * cv['len'] * (1 - .25 * hand) - up * face * h * .55
                a.feather(f'{name}{L}{"u" if face < 0 else "c"}{r}_{i}', root, tip, cv['width'], up * face, [b0, b1, b2][j],
                          cv['paint'], segments=4, tip_round=.70, detail=.9)
    return [b0, b1, b2]


__all__ = ['vane', 'folded_wing', 'tail_fan', 'spread_wing', 'Cone']
