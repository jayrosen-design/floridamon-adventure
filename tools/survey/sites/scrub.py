"""Rosemary balds and a seasonal pond, Archbold Biological Station, Lake Wales Ridge."""
import numpy as np
from scipy import ndimage as nd

from common import N, near, smooth

GRID, LEVEL = 'archbold', 42.80  # the name of its survey files, and the height of the water in early summer (m, NAVD88)
MIDDLE = (464435, 3005302, 0)  # metres east and north (UTM 17N), and degrees the map is turned
WALKS = []
DECKS = []
TRACKS = [  # the sand tracks of the station, in grid cells
    [(97, 0), (120, 7), (138, 6), (153, 0), (165, 1), (185, 14), (210, 25), (228, 28), (250, 20), (265, 20), (280, 25), (295, 39), (312, 54), (330, 62), (340, 61), (350, 48), (360, 36), (380, 24), (400, 19), (415, 20)],
    [(414, 0), (415, 20), (419, 45), (418, 90), (412, 122), (400, 150), (400, 165), (407, 200), (408, 220), (422, 245), (429, 280), (427, 300), (419, 330), (422, 365), (424, 395), (417, 440), (397, 472), (377, 510)],
    [(415, 22), (442, 22), (460, 47), (485, 70), (511, 95)],
]


def shape(s):
    """From what was measured to land, cover and water."""
    H, top, low, ndvi, lum, A = s.H, s.top, s.low, s.ndvi, s.lum, s.A
    soft = lambda a, r: nd.gaussian_filter(a.astype('f4'), r)
    lab, n = nd.label(nd.binary_opening(soft(H, 1.2) < 0, iterations=2)); size = nd.sum(np.ones_like(H), lab, range(1, n + 1))
    pond = nd.binary_fill_holes(lab == 1 + np.argmax(size))
    d = nd.distance_transform_edt(np.pad(pond, 1, mode='reflect'))[1:-1, 1:-1]
    dark = smooth(108, 82, soft(lum, 2.5)) * pond  # open water, stained by the peat; the pale parts are grass that stands in it
    H = np.where(pond, np.minimum(H, -.03) - np.clip(d * .022, 0, .30) - dark * np.clip(d * .06, 0, .75), np.maximum(H, .05))
    track = nd.binary_closing(near(TRACKS, 13) & (soft(lum, .7) > 150) & (soft(ndvi, .7) < .07), iterations=2) & near(TRACKS, 11) | near(TRACKS[2:], 3) | near(TRACKS[:2], 5)
    top[(pond & (top < 1.2)) | track] = 0
    # single shrubs and white sand between them, straight from the air photo
    bush = np.where(pond | track, 0, np.clip(smooth(150, 104, soft(lum, .6)), .07, 1))
    rim = smooth(1.25, .35, H) * smooth(136, 116, soft(lum, 4)) * ~pond; green = smooth(.10, .20, soft(ndvi, 3))
    tall = np.where(pond, smooth(.7, .1, dark) * (.25 + .6 * smooth(.40, .62, soft(np.random.default_rng(5).random((N, N)), 3) * 3 - 1)), rim * green * .7) * ~track
    short = np.where(pond, 0, .75 * rim * smooth(150, 118, soft(lum, 1.5)) + .8 * smooth(.35, .9, bush) * smooth(.50, .56, soft(np.random.default_rng(8).random((N, N)), 1.6) * 3 - 1)) * ~track
    return dict(H=H, top=top, tall=tall, short=short, bare=track * 1., mat=bush, keep=track)
