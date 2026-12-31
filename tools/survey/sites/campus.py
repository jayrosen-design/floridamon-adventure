"""Lake Alice and the bat houses, University of Florida, Gainesville."""
import numpy as np
from scipy import ndimage as nd

from common import N, near, smooth

GRID, LEVEL = 'lakealice', 20.57  # the name of its survey files, and the height of the lake on the day of the laser flight in 2018 (m, NAVD88)
MIDDLE = (368232, 3280002, 0)  # metres east and north (UTM 17N), and degrees the map is turned
# the lines of roads and paths come from OpenStreetMap and were compared with the air photo: x east and z south of the middle
at = lambda line: [(x + 256, z + 256) for x, z in line]
ROAD = at([(-256, 26), (-248, 12.8), (-239.9, .5), (-227.2, -15.1), (-209.1, -33.8), (-194.6, -45.9), (-181.7, -55.1), (-156.6, -72.1), (-138.2, -84.7), (-107.3, -105.5), (-53.6, -143.1), (-6.8, -174.9), (14.5, -188.4), (39.9, -201.5), (60.7, -209.2), (87.9, -214.6), (125.3, -215.4), (187.2, -213.9), (256, -213)])
WALKS = [
    at([(-248.7, -2.6), (-246.7, -12.9), (-240.1, -22.7), (-213.3, -47.5), (-186.2, -67.5), (-144.2, -92.4), (-122.9, -102.9), (-98.3, -119.8), (-57.1, -148.2), (-23.8, -170.9), (10.7, -194.2), (26.5, -203.3), (44.1, -211.8), (61.3, -218.3), (77.2, -221.8), (95.6, -224), (145, -223.8), (184, -220.6), (254, -221.6)]),  # the sidewalk along the fence, north of the road
    at([(-250, 30), (-238.7, 14.3), (-224.8, -6.3), (-201.6, -28.1), (-172.6, -48.7), (-151.6, -64.6), (-132.1, -75.6), (-94.4, -100.8), (-5.2, -162.7), (28.2, -183.6), (51.3, -195), (67.3, -201.6), (98.6, -205.7), (149, -206.3), (182, -204.5), (254, -202.6)]),  # the one on the side of the lake
    at([(-130.4, -73.9), (-118, -67.8), (-104.9, -61.6), (-98.6, -53.5), (-95.9, -48), (-98.2, -43.2), (-107, -38), (-111.7, -42.6), (-115.4, -52.7), (-126.7, -59.4), (-140.6, -62.3), (-150, -64)]),  # round the little pond, over its wooden bridge
]
DECKS = []
FIELD = (slice(74, 238), slice(0, 200))  # the field with the bat houses and the beds of the student farm


def shape(s):
    """From what was measured to land, cover and water."""
    D, H, top, low, ndvi, lum, keep = s.D, s.H, s.top, s.low, s.ndvi, s.lum, s.keep
    row, col = np.mgrid[0:N, 0:N]; rnd = np.random.default_rng(1991); rough = lambda k: (lambda a: (a - a.mean()) / a.std())(nd.gaussian_filter(rnd.normal(size=(N, N)), k))
    # the lake: shallow under the trees that stand in it, 1.5 m in the middle (survey of 1968); the slope of its bed is an estimate
    lake = nd.binary_opening(H < .05, iterations=1); wide = nd.distance_transform_edt(lake); wood = nd.gaussian_filter((top > 4).astype('f4'), 3)
    deep = (.16 + np.clip(wide * .045, 0, 1.18) + .09 * rough(7)) * (1 - .62 * wood); H = np.where(lake, -np.clip(deep, .08, 1.55), H)
    # the marsh stands under water in truth: the laser met its mat of stems and mud, 0.2 to 0.4 m above the lake
    marsh = ~lake & (D < LEVEL + .55) & ((col > 246) | (row > 290) & (col > 60)); near_ = nd.gaussian_filter(marsh.astype('f4'), 2.5)
    H = np.where(~lake, H - (.46 + .10 * rough(5)) * near_ * smooth(.62, .34, D - LEVEL), H); H = np.where(marsh, np.minimum(H, .22), H)
    # roads, roofs and parking lots at the north rim become lawn; of the houses nothing is shown
    built = nd.binary_dilation(s.grid['bld'] > 0, iterations=3); town = (row < 34) & (col > 100); top[built] = 0; top[town & (top < 2.5)] = 0
    road = near([ROAD], 10); verge = near([ROAD], 15); top[road] = 0; top[verge & (top < 3)] = 0; top[lake & (top < 1.8)] = 0
    # the fence, the sidewalk and the view of the bat houses stay open
    seen = np.zeros((N, N), bool); seen[100:128, 82:112] = True; top[seen] = 0; top[(row > 100) & (row < 176) & (col > 60) & (col < 122) & (top < 3)] = 0
    field = np.zeros((N, N), bool); field[FIELD] = True; field &= ~verge
    beds = nd.binary_opening((ndvi < .06) & field & (low < .6) & (H > 1), iterations=2)
    low = nd.gaussian_filter(top, 1.0); dry = smooth(-.03, .15, H)
    bank = smooth(9, 3, nd.distance_transform_edt(~lake)) * ~verge  # nobody mows the bank
    mown = field | town | verge; path = near(WALKS, 3); woods = smooth(2, 6, nd.gaussian_filter(top, 2)) * ~mown  # nobody rakes the woods on the shore: ferns and young shrubs stand under the trees
    tall = np.clip(smooth(.22, .7, low) * (top < 3) + near_ * (top < 6) * .9 + bank * .7 * (top < 5) + woods * (.34 + .16 * np.clip(rough(3), -1, 1.5)), 0, 1) * ~lake * ~road * ~beds * ~path; tall[field & (top < 1)] *= .25
    short = dry * ~road * ~path * np.where(mown, 1., .8) * (1 - tall * .6) * ~beds
    bare = np.clip(road * 1. + beds * .85, 0, 1)
    mat = smooth(.02, .22, nd.gaussian_filter(ndvi, 1.2)) * lake * (top < 2) * smooth(30, 8, wide)
    return dict(H=H, top=top, tall=tall, short=short, bare=bare, mat=mat, keep=keep)
