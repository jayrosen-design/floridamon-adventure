"""Audubon Corkscrew Swamp Sanctuary, near Naples."""
import numpy as np
from scipy import ndimage as nd

from common import N, near, smooth

# The strand floor lies at 4.7 to 5.0 m. In a normal late May only the lettuce lakes and the lowest holes still hold water; the level is that of the first big storms.
GRID, LEVEL = 'corkscrew', 4.86
MIDDLE = (439316, 2917360, 0)  # metres east and north (UTM 17N), and degrees the map is turned
# The boardwalk, traced from the laser points that float 0.4 to 1 m above the ground. First the way round the lettuce lakes, then the links and the way over the wet prairie.
WALKS = [[(256, 10), (243, 13.6), (245.6, 26), (245, 33), (241.6, 46), (245.4, 62), (241, 76), (236, 91), (227, 97), (224.4, 110), (220, 118), (214, 132), (209, 142), (202, 151), (198, 161), (189, 167), (186, 176), (181, 185), (172, 192), (156, 201), (142, 210), (138.6, 217), (139, 225), (148, 234), (155, 237), (160, 244), (174, 256), (183, 268), (192, 272), (196, 282), (196, 302), (192, 311), (184, 316), (172, 330), (158, 345), (140, 350), (118, 354), (106, 352.4), (98, 359.4), (86, 370), (74, 378), (64, 389), (60, 400), (56, 410), (46, 422), (33.6, 437), (20, 458), (10, 472), (1, 477)],
    [(140, 350), (128, 348)],
    [(184, 316), (183, 322), (189, 333), (197, 337), (201, 344), (203, 353), (212, 357), (223, 365), (225, 372), (232, 373.6), (240, 373), (256, 384), (268, 388), (286, 384), (304, 391), (315, 399)],
    [(256, 10), (268, 10), (286, 18), (302, 28)],
    [(292.6, 1), (297, 18), (302, 28)],
    [(302, 28), (309, 32), (313, 39), (322, 40), (334, 43), (346, 45), (355, 39.5), (368, 42.6), (384, 41), (396, 47.6), (412, 51), (423, 52.4), (430, 58), (436, 60), (438, 67), (448, 80), (458, 92), (480, 118), (494, 122.6), (511, 121.6)],
    [(302, 28), (295, 44), (294, 62), (291, 71), (283, 78), (280, 86), (273, 93), (272, 102), (262, 113), (259.6, 126), (258, 140), (246, 142), (235, 142), (224, 147), (213, 144), (209, 142)],
    [(511, 323), (494, 314), (468, 308.4), (448, 305), (436, 304), (427, 298), (416, 305.6), (404, 308), (393, 309)],
    [(393, 309), (391, 288), (390, 280), (396, 270), (402, 256), (407, 249), (418, 241), (432, 240), (452, 239.6), (460, 237), (472, 232), (478, 227.6), (490, 228), (511, 229)],
    [(393, 309), (392, 314), (387, 322), (378, 327), (362, 329), (346, 333), (338, 344), (329, 354), (330, 362), (327, 374), (328, 384), (320, 395), (313, 404), (307, 418), (300, 428), (302, 442), (296, 455), (276, 473), (266, 480), (256, 487), (240, 500), (228, 505), (216, 508.4), (209, 511)],
    [(296, 455), (304, 464), (314, 469), (326, 472), (333, 480), (339, 492)]]
DECKS = [(198, 161, 7, 5), (460, 237, 8, 7), (127, 348, 5, 4), (178, 188, 5, 4), (346, 333, 5, 4)]
LAKES = [[(200, 14), (196, 40)], [(172, 76), (180, 100), (186, 125), (190, 150), (182, 176), (178, 200), (176, 246)], [(96, 342), (136, 348)]]  # where the open water of the strand is seen from the air


def shape(s):
    """From what was measured to land, cover and water."""
    H, top, low, keep = s.H, s.top, s.low, s.keep
    # the laser stops at dark water: under it only the edges are known, so lakes get a bowl and wet ground some depth
    lake = nd.binary_opening((nd.median_filter(top, 5) < 1.2) & near(LAKES, 52), iterations=1); part, n = nd.label(lake); lake = np.isin(part, 1 + np.flatnonzero(nd.sum(lake, part, range(1, n + 1)) > 30))
    d = nd.distance_transform_edt(lake); H = np.where(H < 0, H * 2.1, H); H = np.where(lake, np.minimum(H, -.06) - np.clip((d - .5) * .26, 0, 1.35), H)
    soft = nd.gaussian_filter(lake.astype('f4'), 2.4)
    mat = lake * smooth(.12, .42, nd.gaussian_filter(s.ndvi, 2))  # water lettuce, green from the air while the cypresses are bare
    open_ = smooth(8, 4, nd.gaussian_filter(top, 9))  # marsh and prairie, not the gaps between the giants
    tall = np.where(top < 2.4, .40 + .45 * smooth(.1, 1.0, low), .30) * open_ * ~lake * smooth(-.55, -.2, H)
    short = smooth(-.02, .14, H) * (.3 + .6 * open_)
    bare = np.zeros((N, N), 'f4')
    return dict(H=H, top=np.where(soft > .5, np.minimum(top, 1), top), tall=tall, short=short, bare=bare, mat=mat, keep=keep)
