# floor.py <id> <folder> <address of a NOAA elevation model (.tif or .vrt)>: the measured bottom under clear water, 1 m grid, metres NAVD88 -> <folder>/<name>_floor.npz with D (nan: not measured)
# The models lie at https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/dem/ (topobathymetric lidar: a green laser that goes through clear water).
import sys, math, os, numpy as np, rasterio
from rasterio.enums import Resampling
from rasterio.vrt import WarpedVRT
from scipy import ndimage as nd
from common import N, site

S = site(sys.argv[1]); here, url = sys.argv[2:4]; E0, N0, deg = S.MIDDLE; half = 256 if deg == 0 else 370
os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')
with rasterio.open('/vsicurl/' + url) as src:
    t = rasterio.transform.from_origin(E0 - half, N0 + half, 1, 1)
    with WarpedVRT(src, crs='EPSG:26917', transform=t, width=half * 2, height=half * 2, resampling=Resampling.bilinear, nodata=-9999.0, src_nodata=src.nodata) as v: a = v.read(1).astype('f4')
a[(a < -500) | (a > 500)] = np.nan
r = math.radians(deg); c, s = math.cos(r), math.sin(r); g = np.arange(N) + .5 - N / 2; X, Z = np.meshgrid(g, g); e, n = X * c + Z * s, X * s - Z * c
D = nd.map_coordinates(a, [half - n - .5, e + half - .5], order=1 if deg else 0, mode='nearest')
np.savez(f'{here}/{S.GRID}_floor.npz', D=D); q = D[np.isfinite(D)]
print(S.GRID, 'measured', round(float(np.isfinite(D).mean()), 3), 'heights 1 10 25 50 75 90 99 %', np.percentile(q, [1, 10, 25, 50, 75, 90, 99]).round(2) if q.size else None)
