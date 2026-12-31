# air.py <id> <folder> <year> : the USDA NAIP aerial photo of one known year from the open store of the Planetary Computer -> name_air.npy (red, green, blue, near-infrared, half a metre a pixel). grid.py takes it in place of the newest one.
import sys, json, urllib.request, numpy as np, rasterio
from rasterio.warp import transform
from rasterio.windows import from_bounds
from common import site
S = site(sys.argv[1]); here, year = sys.argv[2:4]; E0, N0, deg = S.MIDDLE; half = 256 if deg == 0 else 370
STORE = 'https://planetarycomputer.microsoft.com/api/'
[lon], [lat] = transform('EPSG:26917', 'EPSG:4326', [E0], [N0])
ask = urllib.request.Request(STORE + 'stac/v1/search', json.dumps({'collections': ['naip'], 'intersects': {'type': 'Point', 'coordinates': [lon, lat]}, 'datetime': f'{year}-01-01T00:00:00Z/{year}-12-31T23:59:59Z'}).encode(), {'content-type': 'application/json'})
f = json.load(urllib.request.urlopen(ask, timeout=40))['features'][0]; key = json.load(urllib.request.urlopen(STORE + 'sas/v1/token/naip', timeout=40))['token']
with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR'), rasterio.open(f"/vsicurl/{f['assets']['image']['href']}?{key}") as s:
    a = s.read(window=from_bounds(E0 - half, N0 - half, E0 + half, N0 + half, s.transform), out_shape=(4, half * 4, half * 4), resampling=rasterio.enums.Resampling.average, boundless=True)
np.save(f'{here}/{S.GRID}_air.npy', np.moveaxis(a, 0, -1)); print(f['id'], s.res, a.shape)
