"""Wet savannas, a cypress dome and longleaf pine near Post Office Bay, Apalachicola National Forest."""
import numpy as np
from scipy import ndimage as nd

from common import N, near, smooth

GRID, LEVEL = 'postoffice', 11.15  # the name of its survey files, and the height of the water in early summer (m, NAVD88)
MIDDLE = (112208, 3338339, 0)  # metres east and north (UTM 17N), and degrees the map is turned
WALKS = []
DECKS = []
POND = (255, 29, 27)  # a round cypress pond on the ridge: its middle and how far it reaches
ROAD = [(393, -4), (394, 2), (399, 25), (406, 39), (413, 53), (428, 76), (448, 98), (467, 115), (483, 131), (502, 148), (516, 160)]  # a sand road of the forest


def shape(s):
    """From what was measured to land, cover and water."""
    D, A, H, top, low, ndvi, lum = s.D, s.A, s.H, s.top, s.low, s.ndvi, s.lum
    # the pond on the ridge lies 0.2 m higher than the others; it is let down to the one height the water has here
    y, x = np.mgrid[:N, :N]; r = np.hypot(x - POND[0], y - POND[1]) / POND[2]; H = H - .41 * smooth(1.3, .85, r)
    # under the cypress the laser saw trunks, roots and the skin of the water, so the bottom is estimated
    wet = nd.binary_opening(nd.gaussian_filter(H, 3) < .085, iterations=3); lab, n = nd.label(wet); wet = np.isin(lab, 1 + np.flatnonzero(nd.sum(wet, lab, range(1, n + 1)) > 900))
    H = np.where(wet, np.minimum(H, nd.gaussian_filter(H, 2)), H); d = nd.gaussian_filter(nd.distance_transform_edt(wet), 2.5) * wet
    shut = smooth(.1, .6, nd.gaussian_filter((top > 4).astype('f4'), 5))  # where no crowns close over it, it is a flooded savanna, not a pool
    H = H - (.17 * smooth(0, 3, d) + np.clip(d * .055, 0, .95)) * (.3 + .7 * shut)
    path = near([ROAD], 3); keep = s.keep | near([ROAD], 7)
    track = smooth(.012, .035, nd.gaussian_filter(D, 4) - nd.gaussian_filter(D, .6)) * (H > .04) * (nd.gaussian_gradient_magnitude(D, 5) < .009) * (nd.maximum_filter(top, 5) < 1)  # wheel marks from the days when people drove here
    top[(top < 1.7) | (H < -1.2)] = 0
    pines = nd.gaussian_filter((top > 9).astype('f4'), 4)
    tall = np.clip(.97 - .25 * pines - .7 * track, 0, 1) * ~path * np.maximum(smooth(-.12, .03, H), .6 * (1 - shut) * smooth(-.4, -.15, H))
    short = smooth(-.03, .10, H) * ~path * np.clip(.70 - .15 * pines + .4 * track, 0, 1)
    bare = np.maximum(path * .95, .25 * track)
    # the photo was taken in winter; in May the savanna is green under last year's straw
    A[..., :3] = np.where(path[..., None], A[..., :3], .3 * A[..., :3] + .7 * lum[..., None] * np.array([.96, 1.02, .78]))
    roof = 1 - .68 * smooth(.2, .5, H)  # the crowns of longleaf pine are high and thin, and grass grows right up to the trunks
    return dict(H=H, top=top, tall=tall, short=short, bare=bare, keep=keep, roof=roof)
