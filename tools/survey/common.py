"""What the survey scripts share. The sites are the files in sites/."""
import importlib
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

N = 512  # metres and cells along each side
SITES = Path(__file__).resolve().parent / 'sites'
smooth = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))


def near(lines, reach):
    im = Image.new('L', (N, N)); d = ImageDraw.Draw(im)
    for l in lines: d.line(l, fill=255, width=reach)
    return np.array(im) > 0


def site(id):
    sys.path.insert(0, str(SITES))
    return importlib.import_module(id)
