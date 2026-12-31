# scan.py <id> <dataset> <folder> : laser points from the USGS, or from the full address of a point store such as https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/entwine/geoid18/14653/ -> name_pts.npz : x,y (web mercator -> UTM 17N), z, class, return no
import sys, json, io, math, urllib.request, concurrent.futures as cf, numpy as np, laspy
from common import site
S = site(sys.argv[1]); ds, here = sys.argv[2:4]; name = S.GRID; E0, N0, deg = S.MIDDLE; half = 370 if deg else 256
B = ds if ds.startswith('http') else f'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/{ds}/'
def get(p, more=6):
    """One file of the store; a broken line is tried again."""
    try: return urllib.request.urlopen(B + p, timeout=40).read()
    except Exception:
        if not more: raise
        return get(p, more - 1)
a, f = 6378137.0, 1 / 298.257223563
e2 = f * (2 - f); n = f / (2 - f); k0 = .9996
def utm(lat, lon):
    L = np.radians(lat); M0 = np.radians(lon + 81); s = np.sin(L); N = a / np.sqrt(1 - e2 * s * s); T = np.tan(L) ** 2; ep = e2 / (1 - e2); C = ep * np.cos(L) ** 2; A = np.cos(L) * M0
    M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * L - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * np.sin(2 * L) + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * np.sin(4 * L) - 35 * e2 ** 3 / 3072 * np.sin(6 * L))
    return k0 * N * (A + (1 - T + C) * A ** 3 / 6) + 500000, k0 * (M + N * np.tan(L) * (A * A / 2 + (5 - T + 9 * C) * A ** 4 / 24))
def merc(lat, lon): return a * math.radians(lon), a * math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))
def unmerc(x, y): return np.degrees(2 * np.arctan(np.exp(y / a)) - np.pi / 2), np.degrees(x / a)
# find lat/lon of the middle by Newton steps
lat, lon = N0 / 110800, -81 + (E0 - 500000) / 98000
for _ in range(20):
    e, m = utm(lat, lon); lat += (N0 - m) / 110800; lon += (E0 - e) / (111320 * math.cos(math.radians(lat)))
cx, cy = merc(lat, lon); h = half / math.cos(math.radians(lat)) * 1.02
ept = json.loads(get('ept.json')); b = ept['bounds']; size = b[3] - b[0]
web = ept['srs'].get('horizontal') == '3857'  # the stores of NOAA are in UTM already
if not web: cx, cy, h = E0, N0, half * 1.02
print(name, 'lat', round(lat, 5), 'lon', round(lon, 5), 'span', ept['span'], 'size', round(size), 'pts', ept['points'], 'srs', ept['srs'].get('horizontal'), ept['srs'].get('vertical'))
want = max(0, math.ceil(math.log2(size / ept['span'] / 0.55)))
def inside(d, X, Y): s = size / 2 ** d; x0 = b[0] + X * s; y0 = b[1] + Y * s; return x0 < cx + h and x0 + s > cx - h and y0 < cy + h and y0 + s > cy - h
nodes = {}
def walk(root):
    j = json.loads(get(f'ept-hierarchy/{root}.json')); more = []
    for k, c in j.items():
        d, X, Y, Z = map(int, k.split('-'))
        if d <= want and inside(d, X, Y):
            if c == -1: more.append(k)
            else: nodes[k] = c
    return more
todo = ['0-0-0-0']
while todo:
    with cf.ThreadPoolExecutor(12) as ex: todo = [k for r in ex.map(walk, todo) for k in r]
print(name, 'depth', want, 'nodes', len(nodes), 'points', sum(nodes.values()))
def load(k):
    las = laspy.read(io.BytesIO(get(f'ept-data/{k}.laz')))
    x, y = np.asarray(las.x), np.asarray(las.y); m = (abs(x - cx) < h) & (abs(y - cy) < h)
    if not m.any(): return None
    e, nn = utm(*unmerc(x[m], y[m])) if web else (x[m], y[m])
    return np.stack([e - E0, nn - N0, np.asarray(las.z)[m], np.asarray(las.classification)[m], np.asarray(las.return_number)[m]]).astype('f4')
with cf.ThreadPoolExecutor(16) as ex: P = np.concatenate([r for r in ex.map(load, nodes) if r is not None], axis=1)
np.savez(f'{here}/{name}_pts.npz', p=P); c, k = np.unique(P[3], return_counts=True)
print(name, P.shape, 'z', np.percentile(P[2], [1, 25, 50, 75, 99]).round(2), 'classes', dict(zip(c.astype(int).tolist(), k.tolist())))
