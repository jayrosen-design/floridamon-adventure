# grid.py <id> <folder with id's laser points> [address of an aerial photograph in four bands]: makes 512 m x 512 m, 1 m grids for one site: ground, canopy, vegetation, points per class, aerial colour
# Without an address the photograph comes from the National Map. With one, its date is known: the NAIP photographs of every year are found through https://planetarycomputer.microsoft.com/api/stac/v1 (collection naip), which also signs their addresses.
# When The National Map does not answer: <name>_dem.tif (1 m) and <name>_air.tif (four bands, 0.5 m, see naip.py) of the same square in the folder are used instead.
import sys, io, math, os, urllib.request, numpy as np, tifffile
from common import site
from PIL import Image
from scipy import ndimage as nd
S = site(sys.argv[1]); here = sys.argv[2]; name = S.GRID; E0, N0, deg = S.MIDDLE; N = 512; t = math.radians(deg); c, s = math.cos(t), math.sin(t); half = 256 if deg == 0 else 370; px = half * 2
def img(url, more, scale=1):
    q = f'{url}?bbox={E0-half},{N0-half},{E0+half},{N0+half}&bboxSR=32617&imageSR=32617&size={px*scale},{px*scale}&format=tiff{more}&f=image'
    return Image.open(io.BytesIO(urllib.request.urlopen(q, timeout=60).read()))
dem = tifffile.imread(f'{here}/{name}_dem.tif') if os.path.exists(f'{here}/{name}_dem.tif') else np.array(img('https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage', '&pixelType=F32&interpolation=RSP_BilinearInterpolation')).astype('f4')
if dem.ndim == 3: dem = dem[..., 0]
def photo(url):
    import rasterio; from rasterio.enums import Resampling; from rasterio.vrt import WarpedVRT
    with rasterio.open('/vsicurl/' + url) as src, WarpedVRT(src, crs='EPSG:26917', transform=rasterio.transform.from_origin(E0 - half, N0 + half, .5, .5), width=px * 2, height=px * 2, resampling=Resampling.average) as v: return v.read().transpose(1, 2, 0)
saved = f'{here}/{name}_air.npy'  # from air.py: the photo of one known year
if os.path.exists(saved): air = np.load(saved)
elif len(sys.argv) > 3: air = photo(sys.argv[3])
else:
    b = open(f'{here}/{name}_air.tif', 'rb').read() if os.path.exists(f'{here}/{name}_air.tif') else urllib.request.urlopen(f'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage?bbox={E0-half},{N0-half},{E0+half},{N0+half}&bboxSR=32617&imageSR=32617&size={px*2},{px*2}&format=tiff&pixelType=U8&bandIds=0,1,2,3&interpolation=RSP_BilinearInterpolation&f=image', timeout=60).read()
    air = tifffile.imread(io.BytesIO(b))
print(name, dem.shape, air.shape, dem.min(), dem.max())
# world x = towards the sea (turned east), z = turned south
g = np.arange(N) + .5 - N / 2; X, Z = np.meshgrid(g, g)
e, n = X * c + Z * s, X * s - Z * c     # metres east and north of the middle
def pick(a, k=1, order=1): return nd.map_coordinates(a.astype('f4'), [(half - n) * k - .5, (e + half) * k - .5], order=order, mode='nearest')
D = pick(dem); A = np.stack([pick(nd.uniform_filter(air[..., i].astype('f4'), 2), 2) for i in range(4)], -1)
P = np.load(f'{here}/{name}_pts.npz')['p']; ex, ny, z, cl, rn = P
wx, wz = ex * c + ny * s, ex * s - ny * c
ok = (abs(wx) < N / 2) & (abs(wz) < N / 2) & (cl != 7) & (cl != 18) & (z < 80); wx, wz, z, cl = wx[ok], wz[ok], z[ok], cl[ok]
i = ((wz + N / 2).astype(int).clip(0, N-1)) * N + (wx + N / 2).astype(int).clip(0, N-1)
hag = z - D.ravel()[i]
top = np.zeros(N * N, 'f4'); np.maximum.at(top, i, hag); cnt = np.bincount(i, minlength=N * N); wat = np.bincount(i[cl == 9], minlength=N * N); bld = np.bincount(i[cl == 6], minlength=N * N)
mean = np.bincount(i, weights=hag, minlength=N * N) / np.maximum(cnt, 1)
np.savez(f'{here}/{name}_grid.npz', D=D, A=A.astype('u1'), top=top.reshape(N, N), mean=mean.reshape(N, N).astype('f4'), cnt=cnt.reshape(N, N), wat=wat.reshape(N, N), bld=bld.reshape(N, N))
print(name, 'ground q', np.percentile(D, [1, 10, 25, 50, 75, 90, 99]).round(2), 'top q', np.percentile(top, [10, 25, 50, 75, 90, 99]).round(2), 'empty cells', (cnt == 0).mean().round(3), 'water cells', (wat > 0).mean().round(3))
def show(a, lo, hi): return (np.clip((a - lo) / (hi - lo), 0, 1) * 255).astype('u1')
lo, hi = np.percentile(D, [1, 99]); T = top.reshape(N, N)
rows = [A[..., :3].astype('u1'), np.stack([show(D, lo, hi)] * 3, -1), np.stack([show(T, 0, 20), show(T, 0, 4), show(T, 0, 1.2)], -1), np.stack([show(cnt.reshape(N, N) == 0, 0, 1), show(wat.reshape(N, N) > 0, 0, 1) , show(bld.reshape(N, N), 0, 1)], -1)]
Image.fromarray(np.concatenate([np.concatenate(rows[:2], 1), np.concatenate(rows[2:], 1)], 0)).save(f'{here}/{name}_grid.jpg', quality=88)
