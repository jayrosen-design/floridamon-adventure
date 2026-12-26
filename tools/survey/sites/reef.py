"""Grecian Rocks, John Pennekamp Coral Reef State Park, Key Largo. Everything lies under water: the bottom is measured, and what grows on it is told from its colour in the photograph and from how rough it is."""
import numpy as np
from scipy import ndimage as nd

from common import N, smooth

GRID, LEVEL = 'grecian', -0.27  # the name of its survey files, and mean sea level (m, NAVD88; NOAA tide station 8723519, Ocean Reef Harbor)
MIDDLE = (569989.6, 2777246.8, -36)  # metres east and north (UTM 17N), and degrees the map is turned: the crest runs along z, the ocean lies towards x
WALKS = []
DECKS = []


def shape(s):
    """From what was measured to sand, seagrass and reef."""
    H = s.H; deep = -H; X = np.meshgrid(np.arange(N) + .5 - N / 2, np.arange(N))[0]; blur = nd.gaussian_filter
    # green light fades with depth: 1 is the brightest sand at this depth, 0 the darkest growth
    pale = blur(np.clip((s.A[..., 1] - 92) / (8 + 91 * np.exp(-.21 * (deep - 2.5))), 0, 1), .8)
    rough = np.sqrt(blur((H - blur(H, 1.5)) ** 2, 2)); dark = smooth(.62, .34, pale); flat = smooth(1.75, 1.25, deep) * (X > -90)
    broken = nd.percentile_filter(rough, 35, 13)  # the edge of a seagrass bank is rough along a line, a reef all over
    reef = np.maximum(np.maximum(smooth(.52, .22, pale), .6 * smooth(.85, .5, pale) * (broken > .05)) * np.maximum(smooth(.022, .045, broken), smooth(8, 26, X)), flat)
    halo = blur(nd.maximum_filter(blur(reef, 1.5), 7), 1.5)  # urchins and fish come out at night and graze a bare ring round the reef
    grass = dark * (1 - smooth(.25, .6, halo)) * smooth(30, 10, X); sand = np.clip(1 - reef - grass, 0, 1)
    k = np.stack([reef, grass, sand], -1); own = (k * [np.average(pale, weights=k[..., i]) for i in range(3)]).sum(-1) / k.sum(-1)
    s.A[..., :3] = (100 * np.clip(1 + 1.1 * (pale - own), .45, 1.5))[..., None]  # the tint keeps only the light and dark within each of the three
    print('reef', reef.mean().round(2), 'on the flat', flat.mean().round(2), 'grass', grass.mean().round(2), 'sand', sand.mean().round(2))
    return dict(H=H, top=s.top, tall=grass, short=.25 * smooth(.75, .5, pale) * sand * (X < 0), bare=sand, mat=reef, keep=s.keep)
