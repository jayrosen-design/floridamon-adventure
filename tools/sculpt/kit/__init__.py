"""Floridamon modelling kit. `from kit import *` gives everything an animal script needs."""
import os

for _v in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'NUMBA_NUM_THREADS'):
    os.environ.setdefault(_v, '1')

import numpy as np  # noqa: E402

from .birds import folded_wing, spread_wing, tail_fan, vane  # noqa: E402
from .core import Animal, both, gait  # noqa: E402
from .noise import band, hexc, mix, noise, ramp, scales, smoothstep, streaks, voronoi  # noqa: E402
from .shapes import Box, Cone, Custom, Ellipsoid, Loft, Torus, rot, spline  # noqa: E402

__all__ = ['np', 'Animal', 'both', 'band', 'gait', 'hexc', 'mix', 'noise', 'ramp', 'scales', 'smoothstep', 'streaks', 'voronoi',
           'Box', 'Cone', 'Custom', 'Ellipsoid', 'Loft', 'Torus', 'rot', 'spline',
           'vane', 'folded_wing', 'spread_wing', 'tail_fan']
