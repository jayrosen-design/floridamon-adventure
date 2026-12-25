"""Animal builder: sculpt with distance shapes and sheets, paint in 3D, rig, animate, export one GLB."""
import io
import json
import struct
import sys
import time
from pathlib import Path

import fast_simplification
import numpy as np
import xatlas
from numba import njit
from PIL import Image
from scipy.ndimage import distance_transform_edt
from scipy.spatial.transform import Rotation
from skimage.measure import marching_cubes

from .noise import noise
from .shapes import _unit, smax, smin, spline

OUT = Path(__file__).resolve().parent.parent / 'out'


class Ctx:
    """What a paint function receives, one row per texel.

    P position (m), N surface normal, u, v surface parameters (sheets, tubes, feathers, eyes), side +1/-1 for the
    two faces of a sheet, ao ambient occlusion 0..1. Set rgb (N,3 sRGB), and optionally rough and height (metres
    of raised relief, becomes the normal map).
    """

    def __init__(self, comp, P, N, u, v, side, ao):
        self.comp, self.P, self.N, self.u, self.v, self.side, self.ao = comp, P, N, u, v, side, ao
        self.x, self.y, self.z = P[:, 0], P[:, 1], P[:, 2]
        self.n = len(P)
        self.rgb = np.full((self.n, 3), 0.6, np.float32)
        self.rough = np.full(self.n, 0.75, np.float32)
        self.height = np.zeros(self.n, np.float32)
        self._d = {}

    def dist(self, tag):
        """Distance in metres from each texel to the shapes added with this tag (0 on them)."""
        if tag not in self._d:
            ds = [p.shape.d(self.P) for p in self.comp.parts if p.tag == tag]
            if not ds:
                raise KeyError(f'no shape tagged {tag!r}; tags: {sorted({p.tag for p in self.comp.parts if p.tag})}')
            self._d[tag] = np.maximum(np.min(ds, 0), 0).astype(np.float32)
        return self._d[tag]

    def tag(self, tag, soft=0.01):
        """1 on the shapes with this tag, fading to 0 at `soft` metres away from them."""
        t = np.clip(1 - self.dist(tag) / soft, 0, 1)
        return (t * t * (3 - 2 * t)).astype(np.float32)

    def uv(self, tag):
        """(u, v) of the nearest shape with this tag. For a Loft: u along it, v around it (0 top, +/-1 below)."""
        parts = [p for p in self.comp.parts if p.tag == tag]
        if len(parts) == 1:
            return parts[0].shape.param(self.P)
        i = np.argmin([p.shape.d(self.P) for p in parts], 0)
        us, vs = zip(*(p.shape.param(self.P) for p in parts))
        r = np.arange(self.n)
        return np.stack(us)[i, r], np.stack(vs)[i, r]


class _Part:
    def __init__(self, shape, bone, k, op, tag):
        self.shape, self.bone, self.k, self.op, self.tag = shape, bone, k, op, tag


class Solid:
    """A closed body made of smooth-blended shapes."""

    def __init__(self, animal, name, tris, res, detail, paint, opacity, emissive):
        self.a, self.name, self.tris, self.res, self.detail = animal, name, tris, res, detail
        self.paint, self.opacity, self.emissive = paint, opacity, emissive
        self.parts, self._disp = [], None

    def add(self, shape, bone='root', k=0.02, tag=None):
        """Blend a shape in. k = blend radius (m). bone = name, or a list spread along a Loft/Cone from u=0 to 1."""
        self.parts.append(_Part(shape, bone, k, 'add', tag))
        return shape

    def cut(self, shape, k=0.01, tag=None):
        """Carve a shape out (mouth line, nostril, ear, eye socket)."""
        self.parts.append(_Part(shape, None, k, 'cut', tag))
        return shape

    def displace(self, f):
        """f(P) -> metres outward. For relief big enough to change the outline (scutes, ridges, wrinkles)."""
        self._disp = f

    def d(self, P, cull=True):
        d = np.full(len(P), 1e3)
        for p in self.parts:
            lb = np.linalg.norm(P - p.shape.centre, axis=1) - p.shape.radius
            m = lb < (d + p.k if p.op == 'add' else p.k - d + 1e-6)
            if not m.any():
                continue
            dp = p.shape.d(P[m] if not m.all() else P)
            d[m] = smin(d[m], dp, p.k) if p.op == 'add' else smax(d[m], -dp, p.k)
        if self._disp is not None:
            near = np.abs(d) < self._reach
            if near.any():
                d[near] -= self._disp(P[near])
        return d

    def grad(self, P, e):
        g = np.zeros_like(P)
        tot = 0
        for k in ((1, -1, -1), (-1, -1, 1), (-1, 1, -1), (1, 1, 1)):
            k = np.array(k, np.float64)
            d = self.d(P + k * e)
            g += k * d[:, None]
            tot = tot + d
        return _unit(g), tot / 4

    def snap(self, p, lift=0.0, pull=True):
        """Move a point onto the sculpted surface (plus lift metres). Returns (point, outward normal).
        pull=False only pushes points out of the body and leaves those already clear of it. Add shapes first."""
        p = np.asarray(p, np.float64)[None].copy()
        self._reach = 1e3
        e = max(q.shape.radius for q in self.parts) * 1e-3
        n, d = self.grad(p, e)
        for _ in range(6):
            if not pull and d[0] >= lift:
                break
            p -= n * (d - lift)[:, None]
            n, d = self.grad(p, e)
        return p[0], n[0]

    def build(self, q):
        lo = np.min([p.shape.centre - p.shape.radius for p in self.parts if p.op == 'add'], 0)
        hi = np.max([p.shape.centre + p.shape.radius for p in self.parts if p.op == 'add'], 0)
        size = hi - lo
        self._reach = size.max()
        # A cheap pass finds the true bounds, since bounding spheres are loose on long bodies.
        g = [np.linspace(lo[i], hi[i], max(8, int(56 * size[i] / size.max()))) for i in range(3)]
        G = np.stack(np.meshgrid(*g, indexing='ij'), -1).reshape(-1, 3)
        step = np.array([x[1] - x[0] for x in g]).max()
        near = G[self.d(G) < step * 1.2]
        lo, hi = near.min(0) - step, near.max(0) + step
        size = hi - lo
        res = self.res * (0.7 if q == 'draft' else 1)
        h = size.max() / res
        self._reach = h * 6
        s = 4
        n = (np.ceil(size / h / s).astype(int) + 2) * s + 1
        ax = [lo[i] - h * s / 2 + h * np.arange(n[i]) for i in range(3)]
        cx = [a[::s] for a in ax]
        C = np.stack(np.meshgrid(*cx, indexing='ij'), -1)
        self._reach = h * s * 4
        dc = self.d(C.reshape(-1, 3)).reshape(C.shape[:3])
        vol = np.kron(np.where(dc > 0, 1.0, -1.0), np.ones((s, s, s)))[:n[0], :n[1], :n[2]].astype(np.float32) * h * s
        # Refine every coarse block whose corners come near the surface.
        reach = h * s * 1.9
        nb = np.array(dc.shape) - 1
        blk = np.full(nb, np.inf)
        sg_min, sg_max = np.full(nb, np.inf), np.full(nb, -np.inf)
        for i in (0, 1):
            for j in (0, 1):
                for k in (0, 1):
                    c = dc[i:nb[0] + i, j:nb[1] + j, k:nb[2] + k]
                    blk = np.minimum(blk, np.abs(c))
                    sg_min, sg_max = np.minimum(sg_min, c), np.maximum(sg_max, c)
        # Fill uniform blocks with their own sign so block seams agree.
        sign = np.where(sg_min > 0, 1.0, -1.0)
        vol[:-1, :-1, :-1] = (np.kron(sign, np.ones((s, s, s))) * h * s).astype(np.float32)
        act = np.argwhere(blk < reach)
        off = np.stack(np.meshgrid(*[np.arange(s + 1)] * 3, indexing='ij'), -1).reshape(-1, 3)
        idx = (act[:, None] * s + off[None]).reshape(-1, 3)
        flat = np.unique(np.ravel_multi_index(idx.T, vol.shape))
        i, j, k = np.unravel_index(flat, vol.shape)
        pts = np.stack([ax[0][i], ax[1][j], ax[2][k]], 1)
        vals = np.concatenate([self.d(b) for b in np.array_split(pts, max(1, len(pts) // 60000))])
        vol.reshape(-1)[flat] = vals
        V, F, _, _ = marching_cubes(vol, 0.0, spacing=(h, h, h))
        V = V + [ax[0][0], ax[1][0], ax[2][0]]
        F = F[:, ::-1]
        a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
        if np.einsum('ij,ij->i', a, np.cross(b, c)).sum() < 0:
            F = F[:, ::-1]
        # Drop floating crumbs.
        F = _biggest(V, F, 0.002)
        tris = int(self.tris * (0.6 if q == 'draft' else 1))
        if len(F) > tris:
            V, F = fast_simplification.simplify(V.astype(np.float32), F.astype(np.uint32), target_count=tris, agg=4)
            V, F = V.astype(np.float64), F.astype(np.int64)
        for _ in range(2):
            N, d = self.grad(V, h * 0.35)
            V = V - N * np.clip(d, -h, h)[:, None]
        N, _ = self.grad(V, h * 0.6)
        self.h = h
        z = np.zeros(len(V), np.float32)
        return V, F, N, z, z, np.ones(len(V), np.float32), self._weights(V)

    def _weights(self, V):
        adds = [p for p in self.parts if p.op == 'add']
        D = np.stack([p.shape.d(V) for p in adds], 1)
        soft = np.array([max(p.k, 1e-4) for p in adds])
        W = np.exp(-np.clip((D - D.min(1, keepdims=True)) / (soft * 0.35), 0, 40))
        out = np.zeros((len(V), len(self.a.bones)), np.float32)
        for i, p in enumerate(adds):
            if isinstance(p.bone, str):
                out[:, self.a.bone_index(p.bone)] += W[:, i]
            else:
                _spread(out, W[:, i], [self.a.bone_index(b) for b in p.bone], p.shape.param(V)[0])
        return out


def _spread(out, w, ids, u):
    f = np.clip(u, 0, 1) * (len(ids) - 1)
    a = np.minimum(f.astype(int), max(len(ids) - 2, 0))
    t = f - a
    r = np.arange(len(u))
    ids = np.array(ids + [ids[-1]])
    np.add.at(out, (r, ids[a]), w * (1 - t))
    np.add.at(out, (r, ids[a + 1]), w * t)


def _biggest(V, F, keep):
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    g = coo_matrix((np.ones(len(F) * 2), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), (len(V), len(V)))
    _, lab = connected_components(g, directed=False)
    cnt = np.bincount(lab[F[:, 0]])
    ok = cnt[lab[F[:, 0]]] > keep * len(F)
    F = F[ok]
    used = np.unique(F)
    if len(used) != len(V):
        remap = np.full(len(V), -1)
        remap[used] = np.arange(len(used))
        V[:len(used)] = V[used]
        V.resize((len(used), 3), refcheck=False)
        F = remap[F]
    return F


class Surface:
    """A mesh given directly as grids (sheets, tubes, feathers, eyes)."""

    parts = ()

    def __init__(self, animal, name, mesh, bone, paint, opacity, emissive, density):
        self.a, self.name, self.mesh, self.bone, self.paint = animal, name, mesh, bone, paint
        self.opacity, self.emissive, self.detail = opacity, emissive, density

    def build(self, q):
        V, F, N, u, v, side = self.mesh
        W = np.zeros((len(V), len(self.a.bones)), np.float32)
        if callable(self.bone):
            for name, w in self.bone(V, u, v).items():
                W[:, self.a.bone_index(name)] = w
        elif isinstance(self.bone, str):
            W[:, self.a.bone_index(self.bone)] = 1
        else:
            _spread(W, np.ones(len(V), np.float32), [self.a.bone_index(b) for b in self.bone], u)
        return V, F, N, u, v, side, W


def _grid(P, closed_v=False, flip=False):
    """Triangles, normals and (u, v) for a grid of points P[nu, nv, 3]. Normal = dP/du x dP/dv."""
    nu, nv = P.shape[:2]
    i, j = np.meshgrid(np.arange(nu - 1), np.arange(nv - 1), indexing='ij')
    a = (i * nv + j).ravel()
    F = np.concatenate([np.stack([a, a + nv, a + nv + 1], 1), np.stack([a, a + nv + 1, a + 1], 1)])
    du = np.gradient(P, axis=0)
    if closed_v:
        ext = np.concatenate([P[:, -2:-1], P, P[:, 1:2]], 1)
        dv = (ext[:, 2:] - ext[:, :-2]) / 2
    else:
        dv = np.gradient(P, axis=1)
    N = np.cross(du, dv)
    ln = np.linalg.norm(N, axis=2)
    bad = ln < 1e-14
    if bad.any():  # pinched rows (tips): borrow the normal of the nearest good row
        good = np.argwhere(~bad.all(1)).ravel()
        for r in np.argwhere(bad.any(1)).ravel():
            N[r] = N[good[np.argmin(np.abs(good - r))]]
    N = _unit(N)
    u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv), indexing='ij')
    if flip:
        F, N = F[:, ::-1], -N
    return P.reshape(-1, 3), F, N.reshape(-1, 3), u.ravel().astype(np.float32), v.ravel().astype(np.float32)


class Animal:
    """One species. size_m is documentation of the real length or height you are modelling to."""

    def __init__(self, id, tex=1024):
        self.id, self.tex = id, tex
        self.bones, self.comps, self._clips = [], [], {}
        self.bone('root', None, (0, 0, 0))

    # ---- rig --------------------------------------------------------------------------------------

    def bone(self, name, parent, at):
        """Joint at a world position. Rotations pivot here. Declare parents first. 'root' already exists."""
        self.bones.append((name, parent, np.asarray(at, np.float64)))
        return name

    def bone_index(self, name):
        for i, b in enumerate(self.bones):
            if b[0] == name:
                return i
        raise KeyError(f'no bone {name!r}; bones: {[b[0] for b in self.bones]}')

    def chain(self, prefix, parent, points):
        """Bones prefix0, prefix1... at successive points. Returns their names (use as bone=[...] on a Loft)."""
        out = []
        for i, p in enumerate(points):
            out.append(self.bone(f'{prefix}{i}', parent if i == 0 else out[-1], p))
        return out

    def animate(self, f, seconds=4.0, fps=12):
        """f(t, pose): t runs 0..1 and must loop. pose.rot(bone, x, y, z) degrees, pose.move(bone, x, y, z) metres,
        pose.scale(bone, s). +x = nose down, +y = turn to its left, +z = left side up (a left wing
        lifts with +z, a right wing with -z)."""
        self.clip('idle', f, seconds, fps)

    def clip(self, name, f, seconds=2.0, fps=24, speed=None, heading=0):
        """Another looping clip: 'eat' or 'move'. Same f(t, pose) as animate. A 'move' clip stays in place and says how fast
        the ground would pass under it: speed in metres per second (see gait). heading: which way it travels, in degrees to
        its left of straight ahead (90 for a crab that walks toward +X)."""
        self._clips[name] = (f, seconds, fps, speed, heading)

    # ---- geometry ---------------------------------------------------------------------------------

    def solid(self, name, paint, tris=6000, res=150, detail=1.0, opacity=1.0, emissive=None):
        """Closed sculpted body. res = grid cells along the longest side. detail = texture density multiplier."""
        s = Solid(self, name, tris, res, detail, paint, opacity, emissive)
        self.comps.append(s)
        return s

    def sheet(self, name, P, bone, paint, face=(0, 1, 0), thickness=0.001, opacity=1.0, emissive=None, detail=1.0):
        """Thin two-sided surface from a grid P[nu][nv] = xyz (wing, fin, ear, leaf-like part). thickness may be a
        number or an (nu, nv) array. bone = name, list spread along u, or f(V, u, v) -> {bone: weight}.
        In paint, c.side is +1 on the face that looks toward `face`, -1 on the other. c.u, c.v follow the grid."""
        P = np.asarray(P, np.float64)
        _, _, N, u, v = _grid(P)
        nu, nv = P.shape[:2]
        t = np.broadcast_to(np.asarray(thickness, np.float64), (nu, nv)).copy()
        t[0], t[-1], t[:, 0], t[:, -1] = [x * 0.15 for x in (t[0], t[-1], t[:, 0], t[:, -1])]
        off = (N.reshape(nu, nv, 3) * t[..., None] / 2)
        A = _grid(P + off)
        B = _grid(P - off, flip=True)
        s = 1 if (N @ np.asarray(face, np.float64)).sum() >= 0 else -1
        return self._surf(name, [A, B], [s, -s], bone, paint, opacity, emissive, detail)

    def tube(self, name, rows, bone, paint, sides=8, segments=None, up=(0, 1, 0), flat=1.0, detail=1.0, opacity=1.0,
             emissive=None):
        """Thin round part along a curve (leg, antenna, spine, tentacle). rows = [x, y, z, radius]. End radius may be ~0.
        flat < 1 squashes the section along `up`. c.u runs along it, c.v around it."""
        n = segments or max(4, len(rows) * 4)
        s, _ = spline(rows, n)
        p, r = s[:, :3], np.maximum(s[:, 3], 1e-5)
        T = _unit(np.gradient(p, axis=0))
        U = np.empty_like(T)
        prev = np.asarray(up, np.float64)
        for i in range(n):
            w = prev - T[i] * (T[i] @ prev)
            if np.linalg.norm(w) < 1e-3:
                w = np.cross(T[i], [1.0, 0.3, 0.2])
            U[i] = prev = _unit(w)
        S = np.cross(T, U)
        th = np.linspace(0, 2 * np.pi, sides + 1)
        ring = np.cos(th)[None, :, None] * U[:, None] * flat + np.sin(th)[None, :, None] * S[:, None]
        # Close the ends.
        P = np.concatenate([p[:1, None] + ring[:1] * 0 - T[:1, None] * r[0] * 0.7,
                            p[:, None] + ring * r[:, None, None],
                            p[-1:, None] + ring[-1:] * 0 + T[-1:, None] * r[-1] * 0.7])
        g = _grid(P, closed_v=True)
        out = np.sum(g[2].reshape(P.shape)[1:-1] * ring, axis=2).mean()
        if out < 0:
            g = _grid(P, closed_v=True, flip=True)
        return self._surf(name, [g], [1], bone, paint, opacity, emissive, detail)

    def feather(self, name, root, tip, width, face, bone, paint, bend=0.0, segments=6, detail=1.0, tip_round=0.75,
                thickness=None, opacity=1.0):
        """One feather or blade-like leaf shape from root to tip. face = direction its upper side looks at.
        bend = how far (m) the middle bows toward `face`. In paint: c.u 0 root..1 tip, c.v 0..1 across (0.5 shaft)."""
        root, tip, face = (np.asarray(x, np.float64) for x in (root, tip, face))
        L = tip - root
        T = _unit(L)
        Fv = _unit(face - T * (face @ T))
        S = np.cross(T, Fv)
        u = np.linspace(0, 1, segments + 1)
        prof = np.minimum(1, (u / 0.22 + 0.25)) * np.where(u > tip_round, np.sqrt(np.clip(1 - ((u - tip_round) / (1.0001 - tip_round)) ** 2, 0, 1)), 1)
        prof = np.clip(prof, 0.06, 1)
        across = np.array([-1, 0, 1.0])
        P = (root + L * u[:, None])[:, None] + (Fv * (bend * np.sin(np.pi * u))[:, None])[:, None] \
            + S * (across[None, :, None] * (prof * width / 2)[:, None, None]) \
            - Fv * ((across ** 2)[None, :, None] * (prof * width * 0.08)[:, None, None])
        return self.sheet(name, P, bone, paint, Fv, thickness or width * 0.03, opacity=opacity, detail=detail)

    def ball(self, name, centre, r, bone, paint, look=(0, 0, 1), n=12, detail=2.0, opacity=1.0, emissive=None):
        """Sphere or ellipsoid (r = number or 3 radii). In paint: c.u = 0 at the `look` pole to 1 at the back."""
        look = _unit(np.asarray(look, np.float64))
        a = _unit(np.cross(look, [0, 1, 0.01] if abs(look[1]) < 0.9 else [1, 0, 0]))
        b = np.cross(look, a)
        th = np.linspace(0, np.pi, n)[:, None, None]
        ph = np.linspace(0, 2 * np.pi, n + 3)[None, :, None]
        D = np.cos(th) * look + np.sin(th) * (np.cos(ph) * a + np.sin(ph) * b)
        rr = np.broadcast_to(np.asarray(r, np.float64), (3,))
        g = list(_grid(np.asarray(centre) + D * rr, closed_v=True))
        g[2] = _unit(D.reshape(-1, 3) / rr)
        fa, fb, fc = (g[0][g[1][:, i]] for i in range(3))
        if ((np.cross(fb - fa, fc - fa) * (fa - np.asarray(centre))).sum(1)).sum() < 0:
            g[1] = g[1][:, ::-1]
        return self._surf(name, [tuple(g)], [1], bone, paint, opacity, emissive, detail)

    def eye(self, centre, r, look, bone='head', iris='#5b3a1a', pupil='round', pupil_size=0.5, white=None, rim='#0b0a09'):
        """Glossy eye. pupil: 'round', 'slit' (vertical), 'bar' (horizontal) or 'black' (all dark).
        pupil_size = fraction of the visible eye. white = colour outside the iris, if any shows."""
        from .noise import mix, smoothstep
        look = _unit(np.asarray(look, np.float64))
        side = _unit(np.cross([0, 1, 0], look))
        upv = np.cross(look, side)
        ctr = np.asarray(centre, np.float64)

        def paint(c):
            q = (c.P - ctr) / r
            x, y = (q @ side).astype(np.float32), (q @ upv).astype(np.float32)
            rad = np.hypot(x, y)
            front = (q @ look) > 0
            irisr = 0.86
            if pupil == 'slit':
                m = np.hypot(x / max(0.16 * pupil_size * 2, .05), y / 0.72)
            elif pupil == 'bar':
                m = np.hypot(x / 0.66, y / max(0.3 * pupil_size * 2, .1))
            else:
                m = rad / (irisr * pupil_size)
            streak = noise(np.stack([np.arctan2(y, x) * 9, rad * 2, rad * 0], 1), 1.6, 2)
            col = mix(iris, np.clip(np.array(mix(iris, '#ffffff', 0.35)), 0, 1), smoothstep(.35, .9, streak) * .55)
            col = mix(col, '#050403', smoothstep(1.1, 0.95, m) if pupil != 'black' else np.ones(c.n))
            col = mix(col, rim if white is None else white, smoothstep(irisr - .06, irisr + .02, rad))
            c.rgb = mix(rim if white is None else white, col, front.astype(np.float32))
            c.rough[:] = 0.06
        return self.ball(f'eye{len(self.comps)}', centre, r, bone, paint, look=look, n=12, detail=3.0)

    def _surf(self, name, grids, sides, bone, paint, opacity, emissive, detail):
        V, F, N, u, v, sd, base = [], [], [], [], [], [], 0
        for g, s in zip(grids, sides):
            V.append(g[0]), F.append(g[1] + base), N.append(g[2]), u.append(g[3]), v.append(g[4])
            sd.append(np.full(len(g[0]), s, np.float32))
            base += len(g[0])
        F = np.concatenate(F)
        V = np.concatenate(V)
        area = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1)
        F = F[area > 1e-16]
        s = Surface(self, name, (V, F, np.concatenate(N), np.concatenate(u), np.concatenate(v), np.concatenate(sd)),
                    bone, paint, opacity, emissive, detail)
        self.comps.append(s)
        return s

    # ---- build ------------------------------------------------------------------------------------

    def save(self):
        """Build, bake and write modelling/out/<id>.glb. `python animals/x.py draft` is about twice as fast."""
        if 'anim' in sys.argv[1:]:
            self._reanimate()
            return
        q = 'draft' if 'draft' in sys.argv[1:] else 'full'
        t0 = time.time()
        tex = self.tex // 2 if q == 'draft' else self.tex
        raw = [c.build(q) for c in self.comps]
        solids = [c for c in self.comps if isinstance(c, Solid)]
        ext = np.ptp(np.concatenate([r[0] for r in raw]), axis=0).max()
        t1 = time.time()
        atlas = xatlas.Atlas()
        for c, r in zip(self.comps, raw):
            atlas.add_mesh((r[0] * c.detail / ext).astype(np.float32), r[1].astype(np.uint32), r[2].astype(np.float32))
        co, po = xatlas.ChartOptions(), xatlas.PackOptions()
        co.max_iterations = 1
        po.resolution, po.padding, po.create_image = tex, 3, False
        po.texels_per_unit = 0
        atlas.generate(co, po)
        scale = max(atlas.width, atlas.height)
        t2 = time.time()
        M = []
        for ci, (c, r) in enumerate(zip(self.comps, raw)):
            vm, idx, uv = atlas[ci]
            V, _, N, u, v, side, W = r
            uv = uv * np.array([atlas.width, atlas.height]) / scale if uv.max() <= 1.0001 else uv / scale
            ao = _ao(V, N, solids, ext)
            M.append(dict(c=c, V=V[vm], N=N[vm], u=u[vm], v=v[vm], side=side[vm], W=W[vm], ao=ao[vm], uv=uv,
                          F=idx.astype(np.int64)))
        maps = self._bake(M, tex)
        t3 = time.time()
        info = self._write(M, maps, q)
        print(f'{self.id}: {info["tris"]} tris, {info["bytes"] // 1024} KB, size x{info["size"][0]:.3f} y{info["size"][1]:.3f} '
              f'z{info["size"][2]:.3f} m, lowest y {info["min"][1]:.3f} | mesh {t1 - t0:.1f}s uv {t2 - t1:.1f}s '
              f'paint {t3 - t2:.1f}s total {time.time() - t0:.1f}s')

    def _bake(self, M, tex):
        rgb = np.zeros((tex, tex, 3), np.float32)
        nrm = np.zeros((tex, tex, 3), np.float32)
        orm = np.ones((tex, tex, 3), np.float32)
        orm[..., 2] = 0
        filled = np.zeros((tex, tex), bool)
        for m in M:
            c = m['c']
            tri, bary, px = _raster(m['uv'][m['F']].astype(np.float64) * tex, tex)
            if not len(tri):
                continue
            f = m['F'][tri]

            def ip(a):
                return (a[f] * (bary[..., None] if a.ndim == 2 else bary)).sum(1)
            P, N = ip(m['V']), _unit(ip(m['N']))
            Ni = N
            if isinstance(c, Solid):
                e = max(ext_texel(m, tex), c.h * 0.12)
                g = [c.grad(b, e) for b in np.array_split(P, max(1, len(P) // 80000))]
                N, d = np.concatenate([x[0] for x in g]), np.concatenate([x[1] for x in g])
                P = P - N * np.clip(d, -c.h * 1.5, c.h * 1.5)[:, None]
                bad = (N * Ni).sum(1) < 0.2
                N[bad] = Ni[bad]
            ctx = Ctx(c, P, N, ip(m['u']), ip(m['v']), np.sign(ip(m['side'])), ip(m['ao']).astype(np.float32))
            c.paint(ctx)
            # cotangent frame of each triangle, matching the one three.js derives from UVs
            V3, uv3 = m['V'][m['F']], m['uv'][m['F']]
            e1, e2 = V3[:, 1] - V3[:, 0], V3[:, 2] - V3[:, 0]
            d1, d2 = uv3[:, 1] - uv3[:, 0], uv3[:, 2] - uv3[:, 0]
            e1, e2, d1, d2 = e1[tri], e2[tri], d1[tri], d2[tri]
            det = np.linalg.norm(np.cross(e1, e2), axis=1)[:, None] + 1e-20
            qa, qb = np.cross(e2, Ni), np.cross(Ni, e1)
            Tu = (qa * d1[:, :1] + qb * d2[:, :1]) / det
            Tv = (qa * d1[:, 1:] + qb * d2[:, 1:]) / det
            if np.ptp(ctx.height) > 0:
                H = np.zeros((tex, tex), np.float32)
                K = np.zeros((tex, tex), bool)
                yy, xx = px[:, 1], px[:, 0]
                H[yy, xx], K[yy, xx] = ctx.height, True

                def diff(dx, dy):
                    x1, x0 = np.clip(xx + dx, 0, tex - 1), np.clip(xx - dx, 0, tex - 1)
                    y1, y0 = np.clip(yy + dy, 0, tex - 1), np.clip(yy - dy, 0, tex - 1)
                    h1 = np.where(K[y1, x1], H[y1, x1], ctx.height)
                    h0 = np.where(K[y0, x0], H[y0, x0], ctx.height)
                    return (h1 - h0) / (K[y1, x1].astype(np.float32) + K[y0, x0] + 1e-9)
                gr = Tu * (diff(1, 0) * tex)[:, None] + Tv * (diff(0, 1) * tex)[:, None]
                gl = np.linalg.norm(gr, axis=1, keepdims=True)
                N = _unit(N - gr * np.minimum(1, 1.6 / (gl + 1e-9)))
            s = 1 / np.sqrt(np.maximum((Tu ** 2).sum(1), (Tv ** 2).sum(1)))[:, None]
            T, B = Tu * s, -Tv * s
            nz = np.clip((N * Ni).sum(1), 0.05, 1)
            Nt = N - Ni * (N * Ni).sum(1, keepdims=True)
            tt, bb, tb = (T * T).sum(1), (B * B).sum(1), (T * B).sum(1)
            nT, nB = (Nt * T).sum(1), (Nt * B).sum(1)
            dd = tt * bb - tb * tb + 1e-9
            n3 = _unit(np.stack([(nT * bb - nB * tb) / dd, (nB * tt - nT * tb) / dd, nz], 1))
            yy, xx = px[:, 1], px[:, 0]
            rgb[yy, xx] = np.clip(ctx.rgb, 0, 1) * (0.55 + 0.45 * ctx.ao[:, None])
            nrm[yy, xx] = n3
            orm[yy, xx, 0], orm[yy, xx, 1] = ctx.ao, np.clip(ctx.rough, 0.04, 1)
            filled[yy, xx] = True
        if not filled.all():
            i = distance_transform_edt(~filled, return_distances=False, return_indices=True)
            rgb, nrm, orm = (a[i[0], i[1]] for a in (rgb, nrm, orm))
        return rgb, nrm, orm, filled.mean()

    def _write(self, M, maps, q):
        rgb, nrm, orm, _ = maps
        blob, views, acc = bytearray(), [], []

        def view(b, target=None):
            while len(blob) % 4:
                blob.append(0)
            views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(b), **({'target': target} if target else {})})
            blob.extend(b)
            return len(views) - 1

        def accessor(a, ctype, kind, target=None, mm=False):
            e = {'bufferView': view(a.tobytes(), target), 'componentType': ctype, 'count': len(a), 'type': kind}
            if mm:
                e['min'], e['max'] = np.atleast_1d(a.min(0)).tolist(), np.atleast_1d(a.max(0)).tolist()
            acc.append(e)
            return len(acc) - 1

        def jpg(a, size=None, ql=88):
            im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
            if size:
                im = im.resize((size, size), Image.LANCZOS)
            b = io.BytesIO()
            im.save(b, 'JPEG', quality=ql, subsampling=0 if ql > 89 else 2)
            return b.getvalue()
        n = len(rgb)
        images = [{'bufferView': view(b), 'mimeType': 'image/jpeg'} for b in
                  (jpg(rgb, ql=87), jpg(nrm * 0.5 + 0.5, ql=90), jpg(orm, n // 2, 80))]
        groups = {}
        for m in M:
            groups.setdefault((m['c'].opacity, m['c'].emissive), []).append(m)
        prims, mats, tris = [], [], 0
        for (op, em), ms in sorted(groups.items(), key=lambda kv: -kv[0][0]):
            off, V, N, U, W, F = 0, [], [], [], [], []
            for m in ms:
                V.append(m['V']), N.append(m['N']), U.append(m['uv']), W.append(m['W']), F.append(m['F'] + off)
                off += len(m['V'])
            V, N, U, W, F = map(np.concatenate, (V, N, U, W, F))
            top = np.argsort(-W, axis=1)[:, :4]
            if top.shape[1] < 4:
                top = np.pad(top, ((0, 0), (0, 4 - top.shape[1])))
            w = np.take_along_axis(W, top, 1)
            w[:, min(4, W.shape[1]):] = 0
            w = np.where(w < 0.01 * w.sum(1, keepdims=True), 0, w)
            w /= w.sum(1, keepdims=True) + 1e-12
            top = np.where(w > 0, top, 0)
            it = np.uint16 if len(V) < 65535 else np.uint32
            tris += len(F)
            mat = {'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicRoughnessTexture': {'index': 2},
                                            'metallicFactor': 0.0, 'roughnessFactor': 1.0},
                   'normalTexture': {'index': 1}, 'occlusionTexture': {'index': 2, 'strength': 0.8}}
            if op < 1:
                mat['alphaMode'] = 'BLEND'
                mat['pbrMetallicRoughness']['baseColorFactor'] = [1, 1, 1, op]
            if em:
                mat['emissiveTexture'] = {'index': 0}
                mat['emissiveFactor'] = [min(1.0, em)] * 3
                if em > 1:
                    mat['extensions'] = {'KHR_materials_emissive_strength': {'emissiveStrength': float(em)}}
            mats.append(mat)
            prims.append({'attributes': {
                'POSITION': accessor(V.astype(np.float32), 5126, 'VEC3', 34962, True),
                'NORMAL': accessor(_unit(N).astype(np.float32), 5126, 'VEC3', 34962),
                'TEXCOORD_0': accessor(U.astype(np.float32), 5126, 'VEC2', 34962),
                'JOINTS_0': accessor(top.astype(np.uint8), 5121, 'VEC4', 34962),
                'WEIGHTS_0': accessor(w.astype(np.float32), 5126, 'VEC4', 34962)},
                'indices': accessor(F.reshape(-1).astype(it), 5123 if it is np.uint16 else 5125, 'SCALAR', 34963),
                'material': len(mats) - 1})
        names = [b[0] for b in self.bones]
        nodes = [{'name': self.id, 'children': [1, 2]}, {'name': 'mesh', 'mesh': 0, 'skin': 0}]
        for i, (nm, par, at) in enumerate(self.bones):
            base = np.zeros(3) if par is None else self.bones[names.index(par)][2]
            nodes.append({'name': nm, 'translation': (at - base).tolist()})
        for i, (nm, par, at) in enumerate(self.bones):
            if par is not None:
                nodes[2 + names.index(par)].setdefault('children', []).append(2 + i)
        ibm = np.tile(np.eye(4, dtype=np.float32), (len(self.bones), 1, 1))
        for i, b in enumerate(self.bones):
            ibm[i, 3, :3] = -b[2]
        g = {'asset': {'version': '2.0', 'generator': 'floridamon modelling kit'}, 'scene': 0, 'scenes': [{'nodes': [0]}],
             'nodes': nodes, 'meshes': [{'primitives': prims}], 'materials': mats,
             'skins': [{'inverseBindMatrices': accessor(ibm.reshape(-1, 16), 5126, 'MAT4'),
                        'joints': list(range(2, 2 + len(self.bones))), 'skeleton': 2}],
             'textures': [{'source': i, 'sampler': 0} for i in range(3)], 'images': images,
             'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}]}
        if any('extensions' in m for m in mats):
            g['extensionsUsed'] = ['KHR_materials_emissive_strength']
        g['animations'] = [self._animation(accessor, name) for name in self._clips]
        lo = np.min([m['V'].min(0) for m in M], 0)
        hi = np.max([m['V'].max(0) for m in M], 0)
        g.update(accessors=acc, bufferViews=views, buffers=[{'byteLength': len(blob)}])
        js = json.dumps(g, separators=(',', ':')).encode()
        js += b' ' * (-len(js) % 4)
        blob += b'\0' * (-len(blob) % 4)
        data = struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js \
            + struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob)
        OUT.mkdir(exist_ok=True)
        (OUT / f'{self.id}.glb').write_bytes(data)
        info = {'id': self.id, 'quality': q, 'tris': tris, 'bytes': len(data), 'size': (hi - lo).round(4).tolist(),
                'min': lo.round(4).tolist(), 'max': hi.round(4).tolist()}
        (OUT / f'{self.id}.json').write_text(json.dumps(info))
        return info

    def _reanimate(self):
        """`python animals/x.py anim`: replaces only the clips in the finished GLB. Seconds, not minutes."""
        path = OUT / f'{self.id}.glb'
        data = path.read_bytes()
        n = struct.unpack('<I', data[12:16])[0]
        g, blob = json.loads(data[20:20 + n]), data[28 + n:]
        rest = [nd for nd in g['nodes'][2:]]
        names = [b[0] for b in self.bones]
        same = [nd['name'] for nd in rest] == names and all(
            np.allclose(nd.get('translation', (0, 0, 0)),
                        at - (np.zeros(3) if par is None else self.bones[names.index(par)][2]), atol=1e-6)
            for nd, (_, par, at) in zip(rest, self.bones))
        if not same:
            raise SystemExit(f'{self.id}: the bones changed, so it needs a full build: python animals/{self.id}.py')
        # Everything that belongs to old clips sits at the end of the file, so cut there.
        used = [s[k] for a in g.get('animations', []) for s in a['samplers'] for k in ('input', 'output')]
        first = min(used) if used else len(g['accessors'])
        assert not used or set(used) == set(range(first, len(g['accessors'])))
        acc, views = g['accessors'][:first], g['bufferViews']
        if used:
            v = g['accessors'][first]['bufferView']
            views, blob = views[:v], blob[:views[v].get('byteOffset', 0)]
        blob = bytearray(blob)

        def accessor(a, ctype, kind, target=None, mm=False):
            blob.extend(b'\0' * (-len(blob) % 4))
            views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': a.nbytes})
            blob.extend(a.tobytes())
            acc.append({'bufferView': len(views) - 1, 'componentType': ctype, 'count': len(a), 'type': kind})
            if mm:
                acc[-1].update(min=[float(a.min())], max=[float(a.max())])
            return len(acc) - 1
        g['animations'] = [self._animation(accessor, name) for name in self._clips]
        blob.extend(b'\0' * (-len(blob) % 4))
        g.update(accessors=acc, bufferViews=views, buffers=[{'byteLength': len(blob)}])
        js = json.dumps(g, separators=(',', ':')).encode()
        js += b' ' * (-len(js) % 4)
        path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js
                         + struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob))
        print(f'{self.id}: clips ' + ', '.join(f'{k} {c[1]:g}s' + (f' {c[3]:g} m/s' if c[3] else '') for k, c in self._clips.items()))

    def _animation(self, accessor, clip):
        f, sec, fps, speed, heading = self._clips[clip]
        rest = {b[0]: b[2] for b in self.bones}
        n = max(8, int(sec * fps))
        names = [b[0] for b in self.bones]
        rots, movs, scls = {}, {}, {}

        class Pose:
            def rot(_, b, x=0, y=0, z=0):
                self.bone_index(b)
                rots.setdefault(b, {})[i] = rots.get(b, {}).get(i, np.zeros(3)) + (x, y, z)

            def move(_, b, x=0, y=0, z=0):
                self.bone_index(b)
                movs.setdefault(b, {})[i] = np.array([x, y, z], float)

            def scale(_, b, s):
                self.bone_index(b)
                scls.setdefault(b, {})[i] = np.broadcast_to(np.asarray(s, float), (3,))

            def step(_, upper, lower, foot, dz=0, dy=0, toe=0):
                """Bends a leg so that its foot joint moves dz forward and dy up from where it rests, and stays level.
                toe: extra tip of the foot in degrees, + = toes down. Bends the knee the way the model already bends it."""
                H, K, A = (rest[b][1:] for b in (upper, lower, foot))
                a, b, d0 = K - H, A - K, A - H
                d = d0 + (dy, dz)
                ang = lambda v: np.arctan2(v[1], v[0])
                l1, l2 = np.hypot(*a), np.hypot(*b)
                D = np.clip(np.hypot(*d), abs(l1 - l2) * 1.001, (l1 + l2) * .9995)
                side = np.sign(d0[0] * a[1] - d0[1] * a[0]) or 1
                na = ang(d) + side * np.arccos(np.clip((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1))
                end = np.array([np.cos(ang(d)), np.sin(ang(d))]) * D
                nb = ang(end - l1 * np.array([np.cos(na), np.sin(na)]))
                wrap = lambda x: (x + np.pi) % (2 * np.pi) - np.pi
                r1 = wrap(na - ang(a))
                r2 = wrap(nb - ang(b)) - r1
                _.rot(upper, x=np.degrees(r1))
                _.rot(lower, x=np.degrees(r2))
                _.rot(foot, x=-np.degrees(r1 + r2) + toe)
        for i in range(n + 1):
            f((i % n) / n, Pose())
        t = accessor((np.arange(n + 1) * sec / n).astype(np.float32), 5126, 'SCALAR', None, True)
        chans, samps = [], []

        def add(b, path, arr, kind):
            samps.append({'input': t, 'output': accessor(arr.astype(np.float32), 5126, kind), 'interpolation': 'LINEAR'})
            chans.append({'sampler': len(samps) - 1, 'target': {'node': 2 + names.index(b), 'path': path}})
        for b, k in rots.items():
            e = np.stack([k.get(i, np.zeros(3)) for i in range(n + 1)])
            qn = Rotation.from_euler('xyz', e, degrees=True).as_quat()
            for i in range(1, len(qn)):
                if qn[i] @ qn[i - 1] < 0:
                    qn[i] *= -1
            add(b, 'rotation', qn, 'VEC4')
        for b, k in movs.items():
            _, par, at = self.bones[names.index(b)]
            base = at - (np.zeros(3) if par is None else self.bones[names.index(par)][2])
            add(b, 'translation', np.stack([base + k.get(i, np.zeros(3)) for i in range(n + 1)]), 'VEC3')
        for b, k in scls.items():
            add(b, 'scale', np.stack([k.get(i, np.ones(3)) for i in range(n + 1)]), 'VEC3')
        out = {'name': clip, 'channels': chans, 'samplers': samps}
        if speed:
            out['extras'] = {'speed': round(float(speed), 4), 'heading': heading}
        return out


def ext_texel(m, tex):
    V3, uv3 = m['V'][m['F']], m['uv'][m['F']] * tex
    a = np.linalg.norm(np.cross(V3[:, 1] - V3[:, 0], V3[:, 2] - V3[:, 0]), axis=1).sum()
    d1, d2 = uv3[:, 1] - uv3[:, 0], uv3[:, 2] - uv3[:, 0]
    b = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum()
    return float(np.sqrt(a / max(b, 1e-9)))


def _ao(V, N, solids, ext):
    ao = np.ones(len(V))
    for s in solids:
        occ = np.zeros(len(V))
        for h, w in ((0.012, 0.5), (0.035, 0.32), (0.08, 0.18)):
            hh = h * ext
            occ += w * np.clip((hh - s.d(V + N * hh)) / hh, 0, 1)
        ao = np.minimum(ao, 1 - occ)
    return np.clip(ao * 1.05, 0.12, 1).astype(np.float32)


@njit(cache=True)
def _raster_count(T, tex, owner):
    for t in range(T.shape[0]):
        x0, y0, x1, y1, x2, y2 = T[t, 0, 0], T[t, 0, 1], T[t, 1, 0], T[t, 1, 1], T[t, 2, 0], T[t, 2, 1]
        den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 1e-12:
            continue
        lx, hx = max(0, int(min(x0, x1, x2) - 1)), min(tex - 1, int(max(x0, x1, x2) + 1))
        ly, hy = max(0, int(min(y0, y1, y2) - 1)), min(tex - 1, int(max(y0, y1, y2) + 1))
        big = max(abs(den) ** 0.5, 1e-6)
        tol = min(0.75 / big, 3.0)
        for y in range(ly, hy + 1):
            for x in range(lx, hx + 1):
                px, py = x + 0.5, y + 0.5
                a = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) / den
                b = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) / den
                m = min(a, b, 1 - a - b)
                if m >= -tol:
                    s = 1.0 if m >= 0 else m
                    if s > owner[y, x, 0]:
                        owner[y, x, 0] = s
                        owner[y, x, 1] = t
                        owner[y, x, 2] = a
                        owner[y, x, 3] = b


def _raster(T, tex):
    owner = np.full((tex, tex, 4), -9.0)
    _raster_count(T, tex, owner)
    yy, xx = np.nonzero(owner[..., 0] > -9)
    o = owner[yy, xx]
    a, b = np.clip(o[:, 2], -0.2, 1.2), np.clip(o[:, 3], -0.2, 1.2)
    return o[:, 1].astype(np.int64), np.stack([a, b, 1 - a - b], 1), np.stack([xx, yy], 1)


def both():
    """for s, L in both(): s = +1 (left, +X) then -1 (right), L = 'L' / 'R'."""
    return ((1, 'L'), (-1, 'R'))


def gait(t, phase=0.0, stride=0.3, lift=0.05, duty=0.62):
    """Where one foot is in a walk cycle: (dz, dy) from its rest place. It stands still on the passing ground for `duty` of the
    cycle, then swings forward. For feet that don't slide, give the clip speed = stride / (duty * seconds)."""
    u = (t + phase) % 1
    if u < duty:
        return stride * (.5 - u / duty), 0.0
    w = (u - duty) / (1 - duty)
    return stride * (w * w * (3 - 2 * w) - .5), lift * np.sin(np.pi * w)
