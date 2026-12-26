# sea.py <id> <folder> <address of an aerial photograph in four bands>: for places under water. Joins the bottom from floor.py with the colours of the photograph, 1 m grid -> <folder>/<name>_grid.npz with D, top (nothing stands above the water) and A
# The photograph of the Keys, taken by NOAA in 2019: https://coastalimagery.blob.core.windows.net/digitalcoast/FLKeys_2019_9213/FLKeys_2019_m9213_EPSG-26917.vrt
import sys, math, os, numpy as np, rasterio
from rasterio.enums import Resampling
from rasterio.vrt import WarpedVRT
from scipy import ndimage as nd
from common import N, site

S = site(sys.argv[1]); here, url = sys.argv[2:4]; E0, N0, deg = S.MIDDLE; half = 256 if deg == 0 else 370
os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')
with rasterio.open('/vsicurl/' + url) as src:
    t = rasterio.transform.from_origin(E0 - half, N0 + half, 1, 1)
    with WarpedVRT(src, crs='EPSG:26917', transform=t, width=half * 2, height=half * 2, resampling=Resampling.average) as v: a = v.read().astype('f4')
r = math.radians(deg); c, s = math.cos(r), math.sin(r); g = np.arange(N) + .5 - N / 2; X, Z = np.meshgrid(g, g); e, n = X * c + Z * s, X * s - Z * c
A = np.stack([nd.map_coordinates(b, [half - n - .5, e + half - .5], order=1 if deg else 0, mode='nearest') for b in a], -1); D = np.load(f'{here}/{S.GRID}_floor.npz')['D']
np.savez(f'{here}/{S.GRID}_grid.npz', D=D, top=np.zeros((N, N), 'f4'), A=A.astype('u1')); print(S.GRID, 'colours', A.mean((0, 1)).round(), 'measured', np.isfinite(D).mean().round(3))
