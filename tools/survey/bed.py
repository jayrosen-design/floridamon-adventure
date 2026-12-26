# bed.py <folder> <winter map> <its legend> <summer map> <its legend>: the bottom of the Silver River as published -> <folder>/silversprings_bed.npz with D (m below the water)
# Laser light of the state survey does not reach the bottom. These maps were drawn in 2004 from soundings on many cross sections: figure 2-4 of "Fifty-Year Retrospective Study of the Ecology of Silver Springs, Florida" (SJ2007-SP4, St. Johns River Water Management District).
# The four pictures are the images of page 50 of the report (pdfimages -f 50 -l 50 -j).
import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
from common import N

here = sys.argv[1]
# how the figure lies on the ground: size of a pixel (m), turn, height against width, and a point known on both. Found by laying the outline of the maps over the water of the survey: they share 79% of their area, and the main vent falls within 6 m of the one in the photograph.
SCALE, TURN, SQUASH, X0, Z0 = 1.2737, .0123, 1.1512, 176.5, -106.1
read = lambda f: np.array(Image.open(f).convert('RGB')).astype('f4')


def depth(file, legend, classes, first, high, down):
    """Colours back to metres."""
    A, L = nd.median_filter(read(file), (3, 3, 1)), read(legend)
    mid = [.8] + [1.25 + .5 * k for k in range(classes - 1)]
    row = lambda k: L[int(first + (k + .5) * high) - 1:int(first + (k + .5) * high) + 2, 12:28].mean((0, 1))
    far = np.stack([((A - row(k)) ** 2).sum(-1) for k in range(classes)], -1); D = np.array(mid)[far.argmin(-1)]
    hsv = np.array(Image.open(file).convert('HSV')).astype('f4'); m = (hsv[..., 0] > 38) & (hsv[..., 0] < 175) & (hsv[..., 1] > 90) & (hsv[..., 2] > 60)
    part, n = nd.label(nd.binary_opening(m, iterations=2)); m = part == 1 + int(np.argmax(nd.sum(m, part, range(1, n + 1))))
    sure = nd.binary_erosion(m, iterations=3) & (nd.uniform_filter(far.min(-1), 3) < 420) & ((A[..., 0] + A[..., 1]) > 180) | nd.binary_erosion(m, iterations=8)  # at the rim the colours of the photograph mix in
    y, x = nd.distance_transform_edt(~sure, return_indices=True)[1]; D = nd.gaussian_filter(nd.median_filter(D[y, x], 5), 1.2)
    v, u = np.mgrid[:D.shape[0], :D.shape[1]]; D = np.where(np.hypot(u - 208, v - 287 - down) < 11, .4, D)  # an island of plants that the map leaves open
    c, s = np.cos(TURN) / SCALE, np.sin(TURN) / SCALE; g = np.arange(N) - 256.; X, Z = np.meshgrid(g - X0, g - Z0)
    return nd.map_coordinates(D, [(-s * X + c * Z) * SQUASH + 230 + down, c * X + s * Z + 357], order=1, mode='nearest')


W, S = depth(*sys.argv[2:4], 19, 26.7, 9.39, 0), depth(*sys.argv[4:6], 18, 29, 9.35, 5)
D = np.where(np.maximum(W, S) > 3.4, np.maximum(W, S), (W + S) / 2); np.savez(f'{here}/silversprings_bed.npz', D=D.astype('f4'))
print('deepest', D.max().round(2), 'at', np.unravel_index(D.argmax(), D.shape), 'median', np.median(D).round(2)); Image.fromarray((np.clip(D / 9, 0, 1) * 255).astype('u1')).save(f'{here}/silversprings_bed.png')
