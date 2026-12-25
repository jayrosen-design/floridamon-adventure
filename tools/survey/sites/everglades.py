"""Royal Palm and the Anhinga Trail, Everglades National Park."""
import numpy as np
from scipy import ndimage as nd

from common import N, near, smooth

GRID, LEVEL = 'royalpalm', 0.43  # the name of its survey files, and the height of the water in early summer (m, NAVD88)
MIDDLE = (539503.5, 2807422, 0)  # metres east and north (UTM 17N), and degrees the map is turned
WALKS = [[(290, 370), (290, 355), (287, 340), (278, 328), (270, 318), (267, 305), (268, 292), (274, 282), (284, 275), (296, 271), (312, 272), (330, 270), (343, 266), (354, 262), (364, 261), (372, 264), (380, 271), (388, 277), (398, 280), (408, 279), (417, 273), (424, 268), (429, 272), (430, 282), (427, 293), (421, 305), (418, 313), (422, 323), (427, 335), (428, 347), (425, 357), (416, 367)],
    [(354, 262), (349, 250), (347, 238), (349, 226), (355, 217), (364, 215), (376, 216), (386, 212)]]
DECKS = [(385, 211, 9, 8), (378, 269, 6, 5), (427, 270, 7, 7), (423, 323, 5, 7)]


def shape(s):
    """From what was measured to land, cover and water."""
    H, top, low, ndvi, lum, keep = s.H, s.top, s.low, s.ndvi, s.lum, s.keep
    open_ = nd.binary_opening((H < -0.17) & (nd.median_filter(top, 5) < 0.75), iterations=1)
    d = nd.distance_transform_edt(open_); H = np.where(open_, H - np.clip((d - .5) * .24, 0, 1.75), H)
    mat = smooth(.05, .22, nd.gaussian_filter(ndvi, 1.5)) * open_
    path = nd.binary_opening((ndvi < .06) & (lum > 95) & (H > .35), iterations=1) | near([[(45, 369), (75, 372), (160, 374), (290, 373), (380, 371), (418, 370), (446, 371)]], 4); keep |= path | (near([[(18, 320), (38, 320)]], 60))
    tall = np.where(top < 2.2, .45 + .55 * smooth(.1, .9, low), .25) * ~open_ * ~path * smooth(-.5, -.2, H)
    short = smooth(.05, .3, H) * (low < .5) * ~path * .9
    bare = path.astype('f4')
    return dict(H=H, top=top, tall=tall, short=short, bare=bare, mat=mat, keep=keep)
