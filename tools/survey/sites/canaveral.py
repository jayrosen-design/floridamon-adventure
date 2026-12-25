"""Playalinda Beach, Canaveral National Seashore."""
import math

import numpy as np
import tifffile
from scipy import ndimage as nd

from common import N, near, smooth

GRID, LEVEL = 'playalinda', -0.36  # the name of its survey files, and the height of the water in early summer (m, NAVD88)
MIDDLE = (533394.6, 3173654.3, 35.05)  # metres east and north (UTM 17N), and degrees the map is turned
WALKS = [[(268, 453), (284, 453), (300, 453), (318, 453)]]
DECKS = []


def shape(s):
    """From what was measured to land, cover and water."""
    D, H, top, low, ndvi, lum, keep, level = s.D, s.H, s.top, s.low, s.ndvi, s.lum, s.keep, s.level
    S = tifffile.imread(s.here / 'playalinda_sea.tif').astype('f4'); t = math.radians(35.05); c, k = math.cos(t), math.sin(t); a = np.arange(N) + .5 - N / 2; X, Z = np.meshgrid(a, a); e, n = X * c + Z * k, X * k - Z * c
    B = nd.map_coordinates(S, [(500 - n) / 2 - .5, (e + 500) / 2 - .5], order=1, mode='nearest'); print('sea floor', np.percentile(B[:, 330:], [1, 25, 50, 75, 99]).round(2))
    sea = (X > 60) & (D < -.55); m = nd.gaussian_filter(sea.astype('f4'), 5); H = np.where(X > 50, (D * (1 - m) + np.minimum(B, -.55) * m) - level, H); H = np.where(X > 50, nd.gaussian_filter(H, 1.5), H)
    open_ = (D < -.36) & (X < 30); d = nd.distance_transform_edt(open_); H = np.where(open_, H - .03 - np.clip(d * .028, 0, .95), H)
    top[(X > 72) | open_ & (top < 1)] = 0; road = near([[(266, 0), (262, 60), (256, 130), (247, 200), (240, 270), (235, 340), (234, 420), (234, 511)]], 6); path = road | ((ndvi < .05) & (lum > 135) & (X < 50) & (H > .3)); keep |= path
    sand = smooth(.10, .02, nd.gaussian_filter(ndvi, .8)) * (X > -30); low = nd.gaussian_filter(top, 1)
    tall = smooth(.25, .8, low) * (top < 2.5) * (1 - sand) * ~open_ * ~path * (X < 58) * .9
    short = (1 - sand) * smooth(.05, .3, H) * ~path * (X < 58) * .7
    bare = np.maximum(sand, path) * 1.
    return dict(H=H, top=top, tall=tall, short=short, bare=bare, keep=keep)
