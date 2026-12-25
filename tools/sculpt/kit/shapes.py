"""Signed distance shapes that get smooth-blended into a body. Metres, Y up, animal faces +Z, its left is +X."""
import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation


def rot(x=0, y=0, z=0):
    """Rotation matrix from degrees (applied x, then y, then z)."""
    return Rotation.from_euler('xyz', [x, y, z], degrees=True).as_matrix().astype(np.float64)


def _unit(v):
    v = np.asarray(v, np.float64)
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


def spline(points, n=96):
    """Catmull-Rom through control rows (any number of columns), resampled to n rows evenly along length."""
    p = np.asarray(points, np.float64)
    if len(p) == 2:
        p = np.stack([p[0], (p[0] + p[1]) / 2, p[1]])
    d = np.linalg.norm(np.diff(p[:, :3], axis=0), axis=1)
    knots = np.concatenate([[0], np.cumsum(np.sqrt(np.maximum(d, 1e-9)))])
    fine = np.linspace(0, knots[-1], n * 8)
    pos = CubicSpline(knots, p[:, :3], bc_type='natural')(fine)
    rest = PchipInterpolator(knots, p[:, 3:])(fine) if p.shape[1] > 3 else np.zeros((len(fine), 0))
    arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pos, axis=0), axis=1))])
    s = np.linspace(0, arc[-1], n)
    full = np.concatenate([pos, rest], 1)
    out = np.stack([np.interp(s, arc, full[:, i]) for i in range(full.shape[1])], 1)
    # u of each control point along the resampled curve
    out_u = np.interp(knots, fine, arc) / arc[-1]
    return out, out_u


class Shape:
    """Base: .d(P) -> distance, .centre/.radius bounding sphere, .param(P) -> (u, v)."""

    def param(self, P):
        z = np.zeros(len(P), np.float32)
        return z, z


class Ellipsoid(Shape):
    def __init__(self, c, r, rotation=None):
        self.c = np.asarray(c, np.float64)
        self.r = np.broadcast_to(np.asarray(r, np.float64), (3,)).copy()
        self.R = np.eye(3) if rotation is None else rotation
        self.centre, self.radius = self.c, float(self.r.max())

    def local(self, P):
        return (P - self.c) @ self.R

    def d(self, P):
        q = self.local(P)
        k0 = np.linalg.norm(q / self.r, axis=1)
        k1 = np.linalg.norm(q / self.r ** 2, axis=1)
        return np.where(k1 < 1e-9, -self.r.min(), k0 * (k0 - 1) / np.maximum(k1, 1e-9))

    def param(self, P):
        q = self.local(P) / self.r
        return ((q[:, 2] + 1) / 2).astype(np.float32), (np.arctan2(q[:, 0], q[:, 1]) / np.pi).astype(np.float32)


class Cone(Shape):
    """Round cone (tapered capsule) from a to b."""

    def __init__(self, a, b, ra, rb):
        self.a, self.b = np.asarray(a, np.float64), np.asarray(b, np.float64)
        self.ra, self.rb = float(ra), float(rb)
        self.centre = (self.a + self.b) / 2
        self.radius = float(np.linalg.norm(self.b - self.a) / 2 + max(ra, rb))

    def _t(self, P):
        ba = self.b - self.a
        return np.clip((P - self.a) @ ba / (ba @ ba + 1e-12), 0, 1)

    def d(self, P):
        t = self._t(P)
        return np.linalg.norm(P - self.a - t[:, None] * (self.b - self.a), axis=1) - (self.ra + (self.rb - self.ra) * t)

    def param(self, P):
        return self._t(P).astype(np.float32), np.zeros(len(P), np.float32)


class Loft(Shape):
    """Body swept along a curve with an elliptical section.

    rows: [x, y, z, half_width, height_up, height_down] ordered from u=0 to u=1 (put the head first by habit).
    4 columns = round section [x, y, z, r]; 5 columns = [x, y, z, half_width, half_height].
    power: 2 = ellipse, 3 to 4 = boxier, 1.5 = more diamond. up: reference up direction of the section.
    param: u along the curve, v around it: 0 on top (along `up`), +0.5 left side, -0.5 right side, +/-1 underneath.
    """

    def __init__(self, rows, power=2.0, up=(0, 1, 0), n=128, cap=1.0):
        rows = [list(r) for r in rows]
        rows = [r + [r[3], r[3]] if len(r) == 4 else r + [r[4]] if len(r) == 5 else r for r in rows]
        s, self.knot_u = spline(rows, n)
        self.p = s[:, :3]
        self.w, self.hu, self.hd = [np.maximum(s[:, i], 1e-5) for i in (3, 4, 5)]
        self.pw = float(power)
        self.T = _unit(np.gradient(self.p, axis=0))
        upv = np.broadcast_to(np.asarray(up, np.float64), self.T.shape)
        # Carry the frame along so vertical stretches do not flip it.
        U = np.empty_like(self.T)
        prev = None
        for i in range(n):
            ref = upv[i] if prev is None or abs(self.T[i] @ upv[i]) < 0.8 else prev
            u = ref - self.T[i] * (self.T[i] @ ref)
            if np.linalg.norm(u) < 1e-6:
                u = np.cross(self.T[i], [1.0, 0, 0])
            u = _unit(u)
            if prev is not None and u @ prev < 0:
                u = -u
            U[i] = u
            prev = u
        self.U = U
        self.S = np.cross(self.U, self.T)
        if self.S[:, 0].mean() < 0:  # keep v > 0 on the animal's left whichever way the curve is drawn
            self.S = -self.S
        self.cap = cap
        self.tree = cKDTree(self.p)
        self.centre = (self.p.min(0) + self.p.max(0)) / 2
        m = np.maximum(self.w, np.maximum(self.hu, self.hd))
        self.radius = float((np.linalg.norm(self.p - self.centre, axis=1) + m).max())

    def _near(self, P):
        _, i = self.tree.query(P, workers=1)
        n = len(self.p)
        j = np.clip(i, 1, n - 2)
        # refine between neighbours
        t = ((P - self.p[j]) * self.T[j]).sum(1) / (np.linalg.norm(self.p[j + 1] - self.p[j - 1], axis=1) / 2 + 1e-12)
        f = np.clip(j + np.clip(t, -1, 1), 0, n - 1)
        a = np.minimum(f.astype(np.int64), n - 2)
        return a, (f - a)[:, None]

    def _coords(self, P):
        a, f = self._near(P)

        def L(arr):
            return arr[a] * (1 - f) + arr[a + 1] * f if arr.ndim == 2 else arr[a] * (1 - f[:, 0]) + arr[a + 1] * f[:, 0]
        q = P - L(self.p)
        T, U, S = _unit(L(self.T)), _unit(L(self.U)), _unit(L(self.S))
        return (q * S).sum(1), (q * U).sum(1), (q * T).sum(1), L(self.w), L(self.hu), L(self.hd), (a + f[:, 0]) / (len(self.p) - 1)

    def d(self, P):
        x, y, t, w, hu, hd, _ = self._coords(P)
        h = np.where(y > 0, hu, hd)
        c = np.minimum(w, np.minimum(hu, hd)) * self.cap
        e = np.stack([np.abs(x) / w, np.abs(y) / h, np.abs(t) / c], 1)
        k = (e ** self.pw).sum(1) ** (1 / self.pw)
        k = np.maximum(k, 1e-6)
        g = np.sqrt(((e / k[:, None]) ** (2 * (self.pw - 1)) / np.stack([w, h, c], 1) ** 2).sum(1))
        return np.maximum((k - 1) / np.maximum(g, 1e-9), -np.minimum(w, h))

    def param(self, P):
        x, y, _, w, hu, hd, u = self._coords(P)
        h = np.where(y > 0, hu, hd)
        return u.astype(np.float32), (np.arctan2(x / w, y / h) / np.pi).astype(np.float32)


class Box(Shape):
    def __init__(self, c, half, r=0.0, rotation=None):
        self.c, self.h, self.rr = np.asarray(c, np.float64), np.asarray(half, np.float64), float(r)
        self.R = np.eye(3) if rotation is None else rotation
        self.centre, self.radius = self.c, float(np.linalg.norm(self.h))

    def d(self, P):
        q = np.abs((P - self.c) @ self.R) - (self.h - self.rr)
        return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - self.rr


class Torus(Shape):
    """Ring of radius R and tube r around `axis`."""

    def __init__(self, c, R, r, axis=(0, 1, 0)):
        self.c, self.R0, self.r, self.ax = np.asarray(c, np.float64), float(R), float(r), _unit(axis)
        self.centre, self.radius = self.c, self.R0 + self.r

    def d(self, P):
        q = P - self.c
        a = q @ self.ax
        rad = np.linalg.norm(q - a[:, None] * self.ax, axis=1)
        return np.hypot(rad - self.R0, a) - self.r


class Custom(Shape):
    """Any function f(P)->distance (must not overestimate distance), with a bounding sphere."""

    def __init__(self, f, centre, radius, param=None):
        self.f, self.centre, self.radius, self._param = f, np.asarray(centre, np.float64), float(radius), param

    def d(self, P):
        return self.f(P)

    def param(self, P):
        return self._param(P) if self._param else super().param(P)


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)
