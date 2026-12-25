"""Alachua Sink and the La Chua Trail, Paynes Prairie."""
import numpy as np
from scipy import ndimage as nd

from common import smooth

GRID, LEVEL = 'lachua', 17.68  # the name of its survey files, and the height of the water in early summer (m, NAVD88)
MIDDLE = (373906, 3275668, 0)  # metres east and north (UTM 17N), and degrees the map is turned
WALKS = [[(172, 22), (171, 34), (176, 48), (186, 58), (197, 65), (205, 64), (212, 66), (212, 86), (214, 94), (220, 102), (222, 120), (224, 140), (226, 152), (232, 166), (242, 175), (256, 179), (268, 180), (282, 176), (298, 171), (312, 171), (322, 174)]]
DECKS = [(211, 62, 12, 9), (323, 176, 7, 7)]


def shape(s):
    """From what was measured to land, cover and water."""
    D, H, top, low, ndvi, lum, keep = s.D, s.H, s.top, s.low, s.ndvi, s.lum, s.keep
    open_ = (D < 17.36); d = nd.distance_transform_edt(open_); H = np.where(open_, H - np.clip(d * .17, 0, 3.4), H)
    top[open_ & (top < 1.6)] = 0; mat = smooth(.0, .16, nd.gaussian_filter(ndvi, 1.2)) * open_
    path = nd.binary_opening((ndvi < .10) & (lum > 128) & (H > .2) & (low < .35), iterations=2); keep |= path
    tall = smooth(.18, .6, low) * (top < 3) * ~open_ * ~path + smooth(.12, -.1, H) * ~open_ * .75
    short = smooth(-.05, .12, H) * ~path * (1 - np.clip(tall, 0, 1) * .6)
    bare = path * .9
    return dict(H=H, top=top, tall=tall, short=short, bare=bare, mat=mat, keep=keep)
