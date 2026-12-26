"""Mangrove islands, a tidal channel and an oyster bar west of Chokoloskee Island, Ten Thousand Islands, Everglades National Park.

Laser points: scan.py mangrove https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/entwine/geoid18/14653/ <folder>   (NOAA, 2024)
Bottom:       floor.py mangrove <folder> https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/dem/NGS_Everglades_Topobathy_2024_14654/NGS_Everglades_Topobathy_2024_m14654_EPSG-6346.vrt
"""
import numpy as np
from scipy import ndimage as nd

from common import N, smooth

# The tide is out. NOAA's VDatum gives for this spot, in m NAVD88: mean low water -0.67, mean sea level -0.21, mean high water +0.26, mean higher high water +0.34.
GRID, LEVEL = 'chokoloskee', -0.6
MIDDLE = (461015.0, 2854337.0, 0)  # metres east and north (UTM 17N)
WALKS, DECKS = [], []


def shape(s):
    """From what was measured to land, cover and water."""
    G = np.load(s.here / 'chokoloskee_floor.npz')['D'].astype('f8'); hole = ~np.isfinite(G); crown = s.top + s.D  # the height of the highest echo
    # murky or deep water swallowed the laser: first a smooth skin between the measured edges
    G = G[tuple(nd.distance_transform_edt(hole, return_indices=True)[1])]
    for step in (24, 12, 6, 3, 1):
        for _ in range(160): G = np.where(hole, nd.gaussian_filter(G, step), G)
    # where that skin lies deep it is the bed of the channel. The chart of the next channel shows 2.4 to 3.6 m at low water, that is -3.2 to -4.4 m
    d = nd.distance_transform_edt(nd.binary_opening(hole, iterations=3)); bed = smooth(-1.7, -2.7, G) * np.minimum(d * .06, 1.5); G = np.where(hole, np.maximum(G - bed, np.minimum(G, -4.4)), G)
    # and its outer bank is cut steep by the current: it falls by 0.45 m a metre, as the measured banks do
    dry = nd.distance_transform_edt(G < -.5); outer = nd.binary_dilation(nd.binary_opening(hole, iterations=8), iterations=9) & hole; G = np.where(outer, np.minimum(G, np.maximum(.1 - .45 * dry, -2.9 - np.minimum(d * .06, 1.5))), G)
    # creeks between the trees that the laser did not see through hold water at every tide
    open_ = hole & (nd.median_filter(crown - G, 5) < 1.2); creek = nd.distance_transform_edt(open_); G = np.where(open_, np.minimum(G, s.level - np.minimum(.14 * creek, .9)), G)
    H = G - s.level; top = np.where((crown < .55) | (G < -1.0) & (crown < 2.2), 0, np.maximum(crown - G, 0))
    top[nd.distance_transform_edt(G < -.45) > 7] = 0; top[nd.median_filter(top, 3) < .3] = 0  # single echoes over open water are birds and spray
    wood = smooth(1.0, 2.5, nd.gaussian_filter(top, 1.2)); inland = nd.distance_transform_edt(G > -.35)
    tall = wood * smooth(9, 17, inland) * smooth(.66, .82, H) * .95  # breathing roots of black mangroves, behind the red ones
    shell = smooth(152, 176, s.lum) * smooth(45, 25, s.A[..., 0] - s.A[..., 2]) * smooth(-.35, -.1, H) * (top < .5) * .75  # broken oyster shell is grey-white from the air
    none = np.zeros((N, N))
    print('water', (H < 0).mean().round(3), 'bare at low tide', int(((H > 0) & (H < .92) & (top < .5)).sum()), 'm2, not measured', hole.mean().round(3), 'deepest', H.min().round(2), 'measured deepest', H[~hole].min().round(2))
    return dict(H=H, top=top, tall=tall, short=none, bare=nd.gaussian_filter(shell, .7), keep=none > 1)
