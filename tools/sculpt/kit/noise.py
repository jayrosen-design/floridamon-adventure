"""Fast procedural patterns. Every function takes float arrays and returns float32 arrays."""
import math

import numpy as np
from numba import njit


@njit(cache=True, fastmath=True)
def _hash(i, j, k):
    h = (i * 374761393 + j * 668265263 + k * 2147483647) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 16)) * 2246822519) & 0xFFFFFFFF
    return ((h ^ (h >> 13)) & 0xFFFFFF) / 16777215.0


@njit(cache=True, fastmath=True)
def _value_noise(p, octaves, gain):
    n = p.shape[0]
    out = np.zeros(n, np.float32)
    for q in range(n):
        x, y, z = float(p[q, 0]), float(p[q, 1]), float(p[q, 2])
        amp, tot, val = 1.0, 0.0, 0.0
        for o in range(octaves):
            xi, yi, zi = math.floor(x), math.floor(y), math.floor(z)
            fx, fy, fz = x - xi, y - yi, z - zi
            i, j, k = int(xi), int(yi), int(zi)
            sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
            sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
            sz = fz * fz * fz * (fz * (fz * 6 - 15) + 10)
            c00 = _hash(i, j, k) * (1 - sx) + _hash(i + 1, j, k) * sx
            c10 = _hash(i, j + 1, k) * (1 - sx) + _hash(i + 1, j + 1, k) * sx
            c01 = _hash(i, j, k + 1) * (1 - sx) + _hash(i + 1, j, k + 1) * sx
            c11 = _hash(i, j + 1, k + 1) * (1 - sx) + _hash(i + 1, j + 1, k + 1) * sx
            v = (c00 * (1 - sy) + c10 * sy) * (1 - sz) + (c01 * (1 - sy) + c11 * sy) * sz
            val += amp * v
            tot += amp
            amp *= gain
            x = x * 2.03 + 17.1
            y = y * 2.03 + 31.7
            z = z * 2.03 + 11.3
        out[q] = val / tot
    return out


@njit(cache=True, fastmath=True)
def _voronoi(p, jitter):
    n = p.shape[0]
    f1 = np.empty(n, np.float32)
    f2 = np.empty(n, np.float32)
    cid = np.empty(n, np.float32)
    for q in range(n):
        x, y, z = float(p[q, 0]), float(p[q, 1]), float(p[q, 2])
        i0, j0, k0 = int(math.floor(x)), int(math.floor(y)), int(math.floor(z))
        a, b, c = 1e9, 1e9, 0.0
        for i in range(i0 - 1, i0 + 2):
            for j in range(j0 - 1, j0 + 2):
                for k in range(k0 - 1, k0 + 2):
                    cx = i + 0.5 + jitter * (_hash(i, j, k) - 0.5)
                    cy = j + 0.5 + jitter * (_hash(i + 71, j, k) - 0.5)
                    cz = k + 0.5 + jitter * (_hash(i, j + 71, k) - 0.5)
                    d = (cx - x) ** 2 + (cy - y) ** 2 + (cz - z) ** 2
                    if d < a:
                        b = a
                        a = d
                        c = _hash(i, j, k + 71)
                    elif d < b:
                        b = d
        f1[q] = math.sqrt(a)
        f2[q] = math.sqrt(b)
        cid[q] = c
    return f1, f2, cid


def _p3(p):
    p = np.asarray(p, np.float64)
    if p.ndim == 1:
        p = p[:, None]
    if p.shape[1] < 3:
        p = np.concatenate([p, np.zeros((len(p), 3 - p.shape[1]))], 1)
    return np.ascontiguousarray(p)


def noise(p, scale=1.0, octaves=1, gain=0.5):
    """Smooth 0..1 noise (mean 0.5). `scale` = features per metre. octaves>1 gives fbm."""
    return _value_noise(_p3(p) * scale, octaves, gain)


def voronoi(p, scale=1.0, jitter=0.9):
    """Cells: returns (f1, edge, id). edge is ~0 on the border between cells, id is a 0..1 random per cell."""
    f1, f2, cid = _voronoi(_p3(p) * scale, jitter)
    return f1, f2 - f1, cid


def scales(u, v, nu, nv, stagger=0.5):
    """Overlapping rows of scales or feathers on 2D coordinates.

    u runs ALONG the overlap direction (head to tail), v runs across. nu, nv = number of rows / columns
    per unit of u / v. Returns (height 0..1 rising to the free edge, edge 0..1 where 1 is right at the free
    edge, id random per scale).
    """
    u = np.asarray(u, np.float32) * nu
    v = np.asarray(v, np.float32) * nv
    best_h = np.zeros_like(u)
    best_e = np.zeros_like(u)
    best_id = np.zeros_like(u)
    done = np.zeros(u.shape, bool)
    row0 = np.floor(u)
    # A scale starting at row r covers u in [r, r+2) with a rounded free end. The upstream one lies on top.
    for back in (1, 0):
        r = row0 - back
        vv = v + (np.mod(r, 2.0) * stagger)
        col = np.floor(vv)
        x = (vv - col) * 2 - 1
        y = (u - r) / 1.62
        rad = np.sqrt(np.clip(x, -1, 1) ** 2 * 0.95 + np.clip(y - 0.35, 0, None) ** 2 / 0.42)
        inside = (rad < 1.0) & ~done
        best_h[inside] = np.clip(y, 0, 1)[inside]
        best_e[inside] = np.clip((rad - 0.72) / 0.28, 0, 1)[inside]
        ids = _value_noise(_p3(np.stack([r * 7.31 + 0.5, col * 3.77 + 0.5], 1)), 1, 0.5)
        best_id[inside] = ids[inside]
        done |= inside
    return best_h, best_e, best_id


def streaks(p, flow, scale=60.0, stretch=8.0, octaves=2):
    """Fur / feather-barb / wood-grain noise stretched along `flow` (one 3-vector or one per point). 0..1."""
    p = _p3(p)
    f = np.asarray(flow, np.float64)
    f = f / (np.linalg.norm(f, axis=-1, keepdims=True) + 1e-9)
    along = (p * f).sum(1, keepdims=True)
    return _value_noise((p - f * along * (1 - 1 / stretch)) * scale, octaves, 0.55)


# ---- small numeric helpers used in paint functions -------------------------------------------------

def smoothstep(a, b, x):
    """0 at a, 1 at b. a may be greater than b."""
    t = np.clip((np.asarray(x, np.float32) - a) / (b - a + (1e-12 if a == b else 0)), 0, 1)
    return t * t * (3 - 2 * t)


def band(x, centre, half, soft):
    """1 inside centre +/- half, fading to 0 over `soft`."""
    return 1 - smoothstep(half, half + soft, np.abs(np.asarray(x, np.float32) - centre))


def hexc(s):
    """'#rrggbb' -> sRGB float triple."""
    s = s.lstrip('#')
    return np.array([int(s[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def mix(a, b, t):
    """Blend colours. a, b: '#hex', triple or (N,3). t: scalar or (N,)."""
    a = hexc(a) if isinstance(a, str) else np.asarray(a, np.float32)
    b = hexc(b) if isinstance(b, str) else np.asarray(b, np.float32)
    t = np.asarray(t, np.float32)
    if t.ndim == 1:
        t = t[:, None]
    return a * (1 - t) + b * t


def ramp(x, stops):
    """Colour ramp. stops = [(pos, '#hex'), ...] ascending. x: (N,). Returns (N,3)."""
    xs = np.array([s[0] for s in stops], np.float32)
    cs = np.stack([hexc(s[1]) if isinstance(s[1], str) else np.asarray(s[1], np.float32) for s in stops])
    x = np.asarray(x, np.float32)
    return np.stack([np.interp(x, xs, cs[:, i]) for i in range(3)], 1).astype(np.float32)
