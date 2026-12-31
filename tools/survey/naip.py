# naip.py <id> <folder> <year>: the aerial photograph of the USDA (NAIP) from the open copy on Microsoft's Planetary Computer, four bands, 0.5 m -> <folder>/<name>_air.tif, for grid.py
import sys, json, os, urllib.request, numpy as np, rasterio, tifffile
from rasterio.enums import Resampling
from rasterio.vrt import WarpedVRT
from rasterio.warp import transform_bounds
from common import site

S = site(sys.argv[1]); here, year = sys.argv[2:4]; E0, N0, deg = S.MIDDLE; half = 256 if deg == 0 else 370; n = half * 4
get = lambda u: json.load(urllib.request.urlopen(u, timeout=40)); PC = 'https://planetarycomputer.microsoft.com/api/'
box = transform_bounds('EPSG:26917', 'EPSG:4326', E0 - half, N0 - half, E0 + half, N0 + half); key = get(PC + 'sas/v1/token/naip')['token']
os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR'); air = np.zeros((4, n, n), 'u1')
for f in get(PC + f'stac/v1/search?collections=naip&bbox={",".join(map(str, box))}&datetime={year}-01-01T00:00:00Z/{year}-12-31T23:59:59Z&limit=20')['features']:
    with rasterio.open('/vsicurl/' + f['assets']['image']['href'] + '?' + key) as src:
        with WarpedVRT(src, crs='EPSG:26917', transform=rasterio.transform.from_origin(E0 - half, N0 + half, .5, .5), width=n, height=n, resampling=Resampling.average if src.res[0] < .5 else Resampling.bilinear) as v: a = v.read([1, 2, 3, 4])
    hole = air.max(0) == 0; air[:, hole] = a[:, hole]; print(f['id'], src.res, 'filled', (air.max(0) > 0).mean().round(3))
tifffile.imwrite(f'{here}/{S.GRID}_air.tif', np.moveaxis(air, 0, -1), planarconfig='contig')
