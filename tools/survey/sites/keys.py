"""The Blue Hole, the pine rockland along Key Deer Boulevard and the freshwater marsh of the Watson and Mannillo trails, National Key Deer Refuge, Big Pine Key.

Laser points: scan.py keys FL_TopobathyFLKeysNOAA_Hydroflattened_2019 <folder>   (NOAA, winter 2018/19; a green laser that goes through clear water: it measured the bottom of the Blue Hole)
Photograph:   naip.py keys <folder> 2025   (USDA NAIP, 23 October 2025, at the end of the rains: the brown pools in it are the flooded solution holes)
"""
import numpy as np
from scipy import ndimage as nd

from common import N, near, smooth

# The laser found the Blue Hole at -0.2 m NAVD88 in the dry winter. In late May the first rains have filled the hollows of the rock: the level at which the pools of the photograph stand full.
GRID, LEVEL = 'bluehole', 0.25
MIDDLE = (461305.0, 2732611.0, 0)  # metres east and north (UTM 17N)
WALKS = [[(511, 449), (500, 452), (486, 456), (484, 464), (474, 474), (458, 482), (440, 483), (422, 477), (413, 467), (404, 454), (398, 442), (394, 428), (391, 412), (396, 399)], [(484, 464), (471, 466)]]  # the path round the water, and the platform over it
DECKS = [(469, 466, 6, 5)]
ROAD = [(278, 0), (300.5, 40), (324, 80), (346.5, 120), (370, 160), (395, 200), (420.5, 240), (443.5, 280), (467.5, 320), (490, 360), (511, 398)]  # Key Deer Boulevard
TRAILS = [  # trodden rock, one or two metres wide, in grid cells
    [(267, 54), (259, 65), (250, 77), (227, 94), (208, 105), (200, 134), (205, 154), (219, 171), (216, 181), (182, 181)],  # Mannillo
    [(264, 51), (245, 63), (216, 57), (199, 57), (176, 71), (134, 68), (91, 51), (74, 37), (57, 14), (45, 0)],  # Watson
    [(176, 71), (171, 88), (145, 105), (134, 128), (114, 151), (99, 161), (80, 158), (63, 173), (31, 179), (14, 168), (0, 151)],
]
BREAKS = [  # strips that the fire crews keep open, five metres wide
    [(321, 0), (341, 28), (375, 85), (398, 117), (427, 165), (455, 208), (483, 256), (511, 313)], [(375, 85), (421, 82), (511, 88)], [(0, 452), (51, 444), (62, 455), (110, 463), (159, 465), (395, 466)],
]


def shape(s):
    """From what was measured to land, cover and water."""
    H, top, ndvi, lum = s.H, s.top, s.ndvi, s.lum
    soft = lambda a, r: nd.gaussian_filter(a.astype('f4'), r); y, x = np.mgrid[:N, :N]
    stray = top > 16; top[stray] = nd.median_filter(top, 5)[stray]  # single echoes from the air, up to 40 m: birds or noise, no pine here is that tall
    # the wires along the road, the few houses and streets at the southern edge: gone. Plants take their place by the rules of the place
    road, lot = near([ROAD], 9), (x > 262) & (x < 306) & (y > 28) & (y < 72) & (soft(lum, 1) > 165)
    houses = (y > 470) & (x < 402) & (soft((ndvi < .12).astype('f4'), 1.5) > .45); top[near([ROAD], 13) | lot | houses] = 0
    # the Blue Hole keeps its measured bottom. Elsewhere the laser met the brown water or the sawgrass over it, so the floor of flooded hollows is estimated: up to half a metre lower
    lab, _ = nd.label(soft(H, .7) < 0); hole = lab == lab[436, 436]; d = nd.distance_transform_edt((H < 0) & ~hole)
    H = np.where((H < 0) & ~hole, H - np.clip(d * .11, 0, .5), H); top[hole] = 0
    marsh = smooth(.34, .10, soft(H, 5)) * ~nd.binary_dilation(hole, iterations=14)
    trail, brk = near(TRAILS, 2), near(BREAKS, 5); path = trail | brk | lot; top[(brk | trail | near(WALKS, 3)) & (top < 5)] = 0
    top[top < .3] = 0
    tuft = soft(np.random.default_rng(24).random((N, N)), 1.8) * 5 - 2; open_ = smooth(3.0, .8, soft(top, 1.5))
    tall = marsh * smooth(-.6, -.1, H) * (.55 + .45 * smooth(.35, .65, tuft)) * ~path
    short = np.maximum(smooth(.42, .75, tuft) * (.25 + .45 * open_), .5 * smooth(.20, .5, marsh) * (H > 0)) * ~path * (H > -.05)
    # among the palms and bushes that the laser met on the rock stand grasses; where it met nothing, the rock lies bare
    low = smooth(.3, .7, soft(top, .7)) * smooth(.2, .35, H); wild = soft(np.random.default_rng(8).random((N, N)), 2.6) * 8 - 3.5
    tall = np.maximum(tall, low * (.10 + .55 * smooth(.45, .8, wild)) * ~path); short = np.maximum(short, low * (.35 + .4 * smooth(.3, .7, tuft)) * ~path)
    short = np.maximum(short, .7 * (near([ROAD], 17) & ~near([ROAD], 9)))  # the mown edge of the road, where the deer graze
    bare = np.maximum(path | road, 0.) * 1.
    print('water', (H < 0).mean().round(3), 'the Blue Hole', int(hole.sum()), 'm2, depth', H[hole].min().round(2), 'other pools', int(((H < 0) & ~hole).sum()), 'm2, high crowns', (top > 6).mean().round(3))
    # crowns of slash pine let the sun through; only the hammock round the Blue Hole is dark
    wood = smooth(.35, .75, soft((top > 3.5).astype('f4'), 4)) * smooth(330, 400, y + 0.); roof = .35 + .65 * wood
    tall *= 1 - .9 * wood; short *= 1 - .8 * wood  # nothing but leaves and rock on the dark floor of the hammock
    return dict(H=H, top=top, tall=tall, short=short, bare=bare, keep=road | lot, roof=roof)
