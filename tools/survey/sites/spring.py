"""Silver Springs, the main spring basin and the upper Silver River, Silver Springs State Park."""
import numpy as np
from scipy import ndimage as nd

from common import N, near, smooth

GRID, LEVEL = 'silversprings', 12.10  # the name of its survey files, and the height of the water in early summer (m, NAVD88)
MIDDLE = (397835.5, 3232237.2, 0)  # metres east and north (UTM 17N), and degrees the map is turned
# the path round the basin and along the sea wall, and the two garden paths in the north; where trees hide them they are drawn straight on
WALKS = [[(58, 98), (66, 82), (78, 73), (88, 71), (98, 73), (108, 76), (117, 82), (120, 92), (115, 104), (107, 113), (107, 121), (109, 131), (114, 139), (121, 147), (129, 154), (138, 153), (144, 150), (154, 158), (166, 162), (182, 161), (202, 159), (224, 152), (246, 146), (264, 141)],
    [(428, 1), (434, 12), (431, 30), (422, 46), (428, 62), (448, 70), (468, 80)], [(422, 46), (402, 58), (384, 70), (366, 88)]]
DECKS = [(60, 92, 7, 11), (53, 103, 7, 11), (47, 114, 7, 11)]  # where the glass-bottom boats lie


def water(D):
    """The survey lays water flat: river, basin and back channel each at a height of its own."""
    e, w = np.gradient(D); flat = nd.binary_opening((np.hypot(e, w) < .004) & (D < 12.16), iterations=1); part, n = nd.label(flat); size = nd.sum(flat, part, range(1, n + 1))
    wet = nd.binary_closing(np.pad(np.isin(part, 1 + np.flatnonzero(size > 500)), 8, mode='edge'), iterations=4)[8:-8, 8:-8]; part, n = nd.label(~wet); size = nd.sum(~wet, part, range(1, n + 1))
    return ~np.isin(part, 1 + np.flatnonzero(size > 900))


def shape(s):
    """From what was measured to land, cover and water. The bottom comes from a published map (bed.py), its details from the photograph."""
    H, top, ndvi, lum, keep = s.H, s.top, s.ndvi, s.lum, s.keep; A = s.A; bed = np.load(s.here / f'{GRID}_bed.npz')['D']
    wet = water(s.D); roof = nd.binary_dilation(nd.binary_opening(s.grid['bld'] > 0, iterations=2), iterations=2); top[roof] = 0
    # boats and paddlers are no plants
    part, n = nd.label(wet & (top > .3)); k = np.arange(1, n + 1); boat = (nd.sum(wet, part, k) < 90) & (nd.maximum(top, part, k) < 5); top[np.isin(part, k[boat])] = 0
    y, x = np.mgrid[:N, :N]; river = wet & (y < 300 - .30 * np.maximum(0, x - 240)) & ~((x < 50) & (y > 170))
    crown = nd.gaussian_filter(top, 1.2) > 4.5; from_land = nd.distance_transform_edt(wet)
    lane = wet & ~river & (from_land > 4.5); top[lane | (river & (nd.distance_transform_edt(wet & ~crown) > 1))] = 0
    # flooded forest at the banks, then a steep bank, then the published depth
    d = nd.distance_transform_edt(wet & ~(river & crown)); far = nd.distance_transform_edt(river & ~crown)
    clear = smooth(12, 30, nd.gaussian_filter((A[..., 1] + A[..., 2]) / 2 - A[..., 0], .8)) * (nd.gaussian_filter(ndvi, 1) < 0) * (top < .3)  # white sand, swept clean by the vents, shines turquoise
    weed = nd.gaussian_filter(smooth(-.16, .02, nd.gaussian_filter(ndvi, 1.2)) * (far > 1.5) * (nd.gaussian_filter(top, 1) < 3), 1)  # beds of plants that reach the surface
    deep = np.where(bed > 4.2, bed + 1.1 * smooth(4.2, 5.2, bed) - .9 * smooth(6.5, 9, bed), bed)  # a ledge of limestone over the vents
    deep = np.minimum(deep, .10 + .16 * far + .09 * far ** 2) * (1 - weed) + np.minimum(deep, .34) * weed
    deep = np.where(river & ~crown, deep + .55 * clear * smooth(2, 5, far), np.where(river, .12 + .05 * np.minimum(from_land, 8), np.minimum(1.55, .2 + .26 * from_land)))
    deep = nd.gaussian_filter(deep, .7); shore = nd.distance_transform_edt(~wet)
    H = np.where(wet, -np.maximum(deep, .08), np.maximum(H, .03 + .05 * np.minimum(shore, 3)))
    path = (nd.binary_opening((ndvi < .05) & (lum > 125) & (H > .35) & (top < 1) & ~roof, iterations=1) & ~nd.binary_opening((ndvi < .05) & (lum > 125), iterations=6)) | (near(WALKS, 3) & ~wet); keep = (near(WALKS, 4) & ~wet) | path
    mown = smooth(.10, .22, nd.gaussian_filter(ndvi, 1.5)) * (nd.gaussian_filter(top, 2) < 2) * (H > .5); swamp = smooth(1.3, .4, H) * ~wet
    light = smooth(7, 2, nd.gaussian_filter(top, 2.5)); garden = smooth(262, 230, y + 0.)  # the north side is a park, the south side a wild hammock
    tall = np.maximum(smooth(.35, 1.2, nd.gaussian_filter(np.where((top > .3) & (top < 2.4), 1.3, 0), 1)) * (1 - mown), .8 * swamp * light * (nd.gaussian_filter(top, 1) < 1.6)) * ~wet * ~path; tall[tall < .3] = 0
    short = np.maximum.reduce([mown, garden * (.72 + .28 * light) * (H > .4), .42 + .3 * light]) * ~wet * ~path
    sand = np.where(river, np.maximum(clear, smooth(4.2, 5.5, nd.gaussian_filter(bed, 1)) * .85 * (far > 3)), 0) * (1 - weed)
    return dict(H=H, top=top, tall=tall, short=short, bare=np.where(wet, sand, path), mat=weed * river, keep=keep)
