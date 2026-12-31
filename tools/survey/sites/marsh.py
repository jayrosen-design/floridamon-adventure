"""The salt marsh at the St. Marks lighthouse, Apalachee Bay, St. Marks National Wildlife Refuge.

Laser points: scan.py stmarks <address of FL_HurricaneMichael_1_2020 in the public 3DEP point clouds> <folder>   (USGS, 2020)
Bottom:       floor.py marsh <folder> https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/dem/NGS_NW_Florida_Topobathy_DEM_2020_9708/NGS_NW_Florida_Topobathy_DEM_2020_m9708_EPSG-6345.vrt   (NOAA, 2020)
Photograph:   grid.py <folder> marsh <address of NAIP fl_m_3008463_ne_16_030_20251013>   (USDA, 13 October 2025)
"""
import numpy as np
from scipy import ndimage as nd

from common import N, near, smooth

# Half tide, on its way out. NOAA's station at the mouth of the St. Marks River, 400 m away, gives in m NAVD88: mean low water -0.37, mean sea level +0.02, mean high water +0.43, mean higher high water +0.50.
GRID, LEVEL = 'stmarks', 0.0
MIDDLE = (193737.8, 3331292.5, -124)  # metres east and north (UTM 17N), and degrees the map is turned, so that the bay lies in the east
WALKS = [[(447, 468), (451, 452), (457, 440), (462, 424), (462, 400), (459, 372), (459, 336), (454, 290), (451, 250), (446, 205), (441, 150), (437, 105), (431, 60), (426, 20), (424, 1)]]  # the sandy trail on the old levee between marsh and beach
DECKS = []
ROAD = [(0, 454), (60, 465), (120, 480), (200, 487), (280, 485), (340, 482), (398, 478)]  # Lighthouse Road on its dike


def shape(s):
    """From what was measured to land, cover and water."""
    F = np.load(s.here / 'stmarks_floor.npz')['D'].astype('f8'); F = F[tuple(nd.distance_transform_edt(~np.isfinite(F), return_indices=True)[1])]
    lum = nd.gaussian_filter(s.lum, 1.5); y, x = np.mgrid[:N, :N]
    # the bottom comes from the green laser; on the marsh it stops in the rushes, so there the ground is the lower one of the other survey
    G = F + (np.minimum(s.D, F) - F) * smooth(.0, .25, F) * (x < 470)
    line = np.interp(x[0], *zip(*ROAD, (440, 478), (441, 512))); inland = (y > line) & (x < 432)
    # the pool behind the dike stands 0.29 m higher than the sea at half tide. The game has one height of water, so the pool and its bank are lowered by that much. Its bed is estimated: shallow, and about 1 m deep in the ditch from which the dike was dug
    G = G - .29 * smooth(4, 16, y - line) * inland; pool = nd.binary_opening((s.D < .36) & inland & (y > line + 7), iterations=2); d = nd.distance_transform_edt(np.pad(pool, ((0, 40), (0, 0)), 'edge'))[:N]
    G = np.where(pool, np.minimum(G, -.12 - np.minimum(d * .13, .95) + .5 * smooth(9, 22, d)), G)
    # muddy water swallowed the green laser in the ditch along the road, too. Its bed is estimated: it falls by 9 cm a metre
    ditch = nd.binary_opening((s.D < .06) & (y > 396) & (y < line - 4) & (x > 34) & (x < 445), iterations=1); G = np.where(ditch, np.minimum(G, .02 - np.minimum(nd.distance_transform_edt(ditch) * .09, .85)), G)
    pond = np.hypot(x - 197, y - 306); G = np.where(pond < 20, np.minimum(G, .30 - .75 * smooth(20, 10, pond)), G)  # a round pond in the rushes: water in every photograph, its depth is estimated
    H = nd.gaussian_filter(G, .6) - s.level; top = s.top.copy()
    H = H + (np.minimum(H, -1) - H) * smooth(474, 494, x)  # the game goes on for ever with the floor at the edge of the map. There the bay is 0.5 to 0.9 m deep, but the 1 m measured 140 m further out is truer for the open bay, so the last 20 m sink to that
    built = ((x > 421) & (x < 459) & (y > 427) & (y < 443)) | ((x > 401) & (x < 413) & (y > 450) & (y < 461)); top[built] = 0  # the lighthouse, the house and a shed stand in the game as bodies
    top[(H < -.2) | (x > 478)] = 0; top = np.where(top > 12, 12 + (top - 12) * .15, top)  # two trees beside the house are 19 and 15 m tall and some 17 m wide. The oak of the game is much wider than tall, so 13 and 12.5 m bring its crown nearer to the true width
    rush = nd.gaussian_filter(np.clip(top, 0, .6), 2); wood = smooth(.8, 2, nd.gaussian_filter(top, 1.5)); levee = nd.gaussian_filter((((x > 396) & (y > 440)) | (y > line - 13) & (y < line + 13) | (x > np.interp(y, [0, 220, 300, 400, 440], [414, 424, 434, 436, 400]))).astype('f8'), 2)
    path = near(WALKS, 3) | near([ROAD + [(446, 476)], [(-9, 453), (0, 454)]], 7) | (x > 397) & (x < 446) & (y > 473) & (y < 512) & (y > 484 + (x - 398) * .55) & (lum > 125) | (x > 397) & (x < 446) & (y > 472) & (y < 492)
    marsh = (1 - levee) * smooth(.28, .42, H)
    tall = marsh * smooth(.05, .15, rush) * smooth(180, 160, lum) * (1 - wood) * .95
    flat = marsh * smooth(.10, .04, rush); barren = flat * smooth(150, 185, lum)  # where the salt is too strong even for glasswort the sand lies bare, and white from the air
    beach = smooth(446, 456, x + np.interp(y, [0, 100, 200, 300, 400, 511], [22, 14, 4, 0, -4, -6])) * smooth(-.2, .1, H)
    bare = np.maximum.reduce([path * 1., beach * .9, barren * .75, flat * .25]) * smooth(-.12, .02, H)
    short = np.maximum(flat * (1 - barren) * .55, levee * smooth(.35, .7, H) * (1 - path) * (1 - beach * .8) * .7)
    # smooth cordgrass between the mud and the rushes, in patches of some 12 m: the photograph is too coarse to show them, so where they stand is made up
    patch = nd.gaussian_filter(np.random.default_rng(5).normal(0, 1, (N, N)), 5); fringe = smooth(.10, .18, H) * smooth(.44, .34, H) * (1 - levee) * (x < 425) * smooth(-.4, .3, patch / patch.std()); short = np.maximum(short, fringe * .8)
    # dark water over the bay's floor is seagrass, pale spots are sand; as a plant of 30 cm it goes into the heights
    top = np.where((tall > .4) & (top < .3), .3, top)  # the laser flattens rushes; the plants of the game know them by this height
    grass = smooth(104, 84, nd.gaussian_filter(s.lum, 1)) * smooth(-.3, -.42, H) * (x > 440); top = np.where(grass > .5, .3, top)
    print('under water', (H < 0).mean().round(3), 'rushes', (tall > .5).mean().round(3), 'salt flat', (flat > .5).mean().round(3), 'of it bare', (barren > .5).mean().round(3), 'pool', (H[pool]).min().round(2), 'ditch', H[ditch].min().round(2), 'bay', H[:, 497].min().round(2), 'seagrass', (grass > .5).mean().round(3))
    return dict(H=H, top=top, tall=tall, short=short, bare=bare, keep=path)
