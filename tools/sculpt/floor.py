"""Pictures of the ground, made piece by piece: every needle, leaf, crumb and shell lies on what fell before it, and the height goes into the alpha channel.
python3 tools/sculpt/floor.py [name ...]   writes game/data/ground/<name>.webp, 1024 pixels for 1.6 m, without seams."""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

N = 1024
MM = 1600 / N  # millimetres in a pixel
OUT = Path(__file__).parents[2] / 'game/data/ground'
FX = np.fft.fftfreq(N)[None, :]
FY = np.fft.fftfreq(N)[:, None]
FF = np.hypot(FX, FY)


def blur(a, px):
    k = np.exp(-2 * (np.pi * px * FF) ** 2)
    return np.fft.ifft2(np.fft.fft2(a) * k).real


def noise(rnd, power, lo=1, hi=N):
    """Cloudy noise without seams, 0 on average and 1 in spread. power: how much rougher the large shapes are."""
    f = FF * N
    k = np.where((f >= lo) & (f <= hi), np.maximum(f, 1) ** -power, 0)
    a = np.fft.ifft2(np.fft.fft2(rnd.standard_normal((N, N))) * k).real
    return (a - a.mean()) / a.std()


class Floor:
    def __init__(self, seed):
        self.rnd = np.random.default_rng(seed)
        self.h = np.zeros((N, N))  # millimetres
        self.c = np.zeros((N, N, 3))

    def lay(self, x, y, far, shape, colour, sink=0.35):
        """shape(u, v) -> (height, inside) in pixels round the middle of the piece; colour(u, v, height) -> rgb."""
        r = int(far) + 2
        ix = np.arange(int(x) - r, int(x) + r + 1)
        iy = np.arange(int(y) - r, int(y) + r + 1)
        u, v = np.meshgrid(ix - x, iy - y)
        at = np.ix_(iy % N, ix % N)
        high, inside = shape(u, v)
        if not inside.any():
            return
        under = self.h[at]
        top = high + under[inside].mean() * (1 - sink) + np.percentile(under[inside], 80) * sink
        over = inside & (top > under)
        h, c = self.h[at], self.c[at]
        h[over] = top[over]
        c[over] = np.broadcast_to(colour(u, v, high), (*u.shape, 3))[over]
        self.h[at], self.c[at] = h, c

    def crumb(self, size, tones, flat=0.6, sink=0.8, rough=0.25):
        """A stone, a crumb of earth or a bit of coral."""
        rnd = self.rnd
        x, y = rnd.uniform(0, N, 2)
        a, b = size * rnd.uniform(0.7, 1.3), size * rnd.uniform(0.6, 1.0)
        t = rnd.uniform(0, np.pi)
        waves = rnd.uniform(0, 6.28, 3)
        co, si = np.cos(t), np.sin(t)
        tone = np.array(tones[rnd.integers(len(tones))]) * rnd.uniform(0.75, 1.2)

        def shape(u, v):
            p, q = (u * co + v * si) / a, (v * co - u * si) / b
            w = np.arctan2(q, p)
            d = np.hypot(p, q) / (1 + rough * (np.sin(2 * w + waves[0]) * 0.5 + np.sin(3 * w + waves[1]) * 0.35 + np.sin(5 * w + waves[2]) * 0.2))
            return np.sqrt(np.clip(1 - d ** 2.4, 0, 1)) * min(a, b) * flat * MM, d < 1

        def colour(u, v, h):
            speck = 0.9 + 0.2 * np.sin(u * 1.3 + waves[0] * 9) * np.sin(v * 1.7 + waves[1] * 9)
            return tone * speck[..., None]
        self.lay(x, y, max(a, b) * 1.6, shape, colour, sink)

    def strand(self, x, y, t, long, wide, tone, bend=0.0, high=1.2, ends=0.5, sink=0.2):
        """A needle, a blade, a twig or a root: a thin round stick with a bend."""
        co, si = np.cos(t), np.sin(t)
        tone = np.array(tone)

        def shape(u, v):
            p, q = u * co + v * si, v * co - u * si
            k = np.clip(p / long * 2, -1, 1)
            q = q - bend * long * (1 - k * k) * 0.5
            w = wide * np.clip((1 - np.abs(k)) / ends, 0.25, 1) ** 0.5
            e = np.abs(q) / w
            return np.sqrt(np.clip(1 - e * e, 0, 1)) * high, (np.abs(p) < long / 2) & (e < 1)

        def colour(u, v, h):
            p = u * co + v * si
            return tone * (0.82 + 0.28 * np.clip(h / high, 0, 1) + 0.10 * np.sin(p * 0.35 + x))[..., None]
        self.lay(x, y, long * 0.6 + wide, shape, colour, sink)

    def leaf(self, x, y, t, long, wide, tone, curl=2.0, high=2.4, rib=0.8, sink=0.25):
        """A fallen leaf: pointed at both ends, with a rib and edges that curl up."""
        co, si = np.cos(t), np.sin(t)
        tone = np.array(tone)
        side = self.rnd.uniform(-0.5, 0.5)
        turn = self.rnd.uniform(0, 6.28)

        def shape(u, v):
            p, q = (u * co + v * si) / (long / 2), (v * co - u * si) / (wide / 2)
            q = q - side * 0.6 * (1 - p * p)
            e = np.abs(q) / np.sqrt(np.clip(1 - np.abs(p) ** 2.2, 1e-4, 1))
            inside = (np.abs(p) < 1) & (e < 1)
            return high * 0.35 + curl * (e ** 2) * (0.6 + 0.4 * np.sin(p * 2 + turn)) + 0.6 * np.sin(p * 3 + turn) + 0.5 * np.exp(-(q / 0.10) ** 2), inside

        def colour(u, v, h):
            p, q = (u * co + v * si) / (long / 2), (v * co - u * si) / (wide / 2)
            q = q - side * 0.6 * (1 - p * p)
            veins = 0.05 * np.sin((np.abs(q) * 5 - p * 9) * 3.0)
            spot = 0.10 * np.sin(p * 7 + turn * 3) * np.sin(q * 5 + turn)
            return tone * (0.92 + veins + spot + rib * 0.22 * np.exp(-(q / 0.07) ** 2) - 0.12 * np.abs(q) ** 3)[..., None]
        self.lay(x, y, long * 0.55, shape, colour, sink)

    def earth(self, low, high, lumps=3.0, crumbs=2600, tones=None):
        """Bare ground: dark and pale patches, grains, crumbs of every size."""
        rnd = self.rnd
        big, fine = noise(rnd, 1.6, 2, 60), noise(rnd, 0.35, 90, 460)
        self.h = big * lumps + fine * 0.5
        k = np.clip(0.5 + big * 0.18 + noise(rnd, 1.1, 3, 200) * 0.16 + fine * 0.10, 0, 1)[..., None]
        self.c = np.array(low) * (1 - k) + np.array(high) * k
        for size in np.sort(rnd.pareto(2.2, crumbs) * 1.5 + 1.4):
            self.crumb(min(size, 11), tones or [low, high, np.array(high) * 1.15, np.array(low) * 0.8])

    def save(self, name, light=1.0, shade=1.0):
        h = self.h
        # hollows are darker: they see less of the sky
        dark = sum(np.clip((blur(h, r) - h) / (r * MM * 0.55), 0, 1) * k for r, k in ((1.5, 0.35), (4, 0.4), (11, 0.35)))
        worn = 1 + 0.10 * noise(self.rnd, 0.5, 40, 400) + 0.07 * noise(self.rnd, 1.0, 6, 60)  # nothing out there has one clean colour
        c = self.c * light * (np.clip(1 - dark * shade, 0.12, 1) * worn)[..., None]
        flat = h - blur(h, 60)  # the large shapes come from the land itself
        lo, hi = np.percentile(flat, [0.5, 99.5])
        a = np.clip((flat - lo) / (hi - lo), 0, 1)
        OUT.mkdir(parents=True, exist_ok=True)
        rgba = np.dstack([np.clip(c, 0, 1) ** (1 / 2.2), 0.02 + 0.98 * a])
        Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), 'RGBA').save(OUT / f'{name}.webp', quality=66, alpha_quality=55, method=6, exact=True)
        print(name, f'{(OUT / f"{name}.webp").stat().st_size / 1024:.0f} KB', f'{hi - lo:.0f} mm high', 'mean', np.round(c.reshape(-1, 3).mean(0), 3))


def scatter(f, n):
    for _ in range(n):
        yield (*f.rnd.uniform(0, N, 2), f.rnd.uniform(0, 2 * np.pi))


def pick(rnd, tones):
    return np.array(tones[rnd.integers(len(tones))]) * rnd.uniform(0.72, 1.18)


DEAD = [(0.30, 0.20, 0.105), (0.23, 0.15, 0.08), (0.36, 0.27, 0.16), (0.20, 0.17, 0.13), (0.27, 0.155, 0.07)]


def twigs(f, n, tones=((0.16, 0.12, 0.085), (0.23, 0.19, 0.15))):
    for x, y, t in scatter(f, n):
        f.strand(x, y, t, f.rnd.uniform(30, 130), f.rnd.uniform(1.3, 3.2), pick(f.rnd, tones), f.rnd.uniform(-0.12, 0.12), high=f.rnd.uniform(2, 4))


def earth():
    f = Floor(11)
    f.earth((0.105, 0.078, 0.052), (0.215, 0.170, 0.120))
    for x, y, t in scatter(f, 420):
        f.strand(x, y, t, f.rnd.uniform(12, 60), 0.9, pick(f.rnd, DEAD), f.rnd.uniform(-0.2, 0.2), high=0.8)
    for x, y, t in scatter(f, 130):
        f.leaf(x, y, t, f.rnd.uniform(10, 26), f.rnd.uniform(5, 10), pick(f.rnd, DEAD), curl=1)
    twigs(f, 26)
    f.save('earth')


def needles():
    """The floor under longleaf and slash pines: needles as long as a hand, three in a bundle."""
    f = Floor(12)
    f.earth((0.080, 0.060, 0.042), (0.165, 0.130, 0.095), crumbs=900)
    tones = [(0.42, 0.235, 0.095), (0.34, 0.185, 0.080), (0.47, 0.30, 0.145), (0.27, 0.19, 0.125), (0.36, 0.30, 0.225)]
    for x, y, t in scatter(f, 1700):
        tone, long = pick(f.rnd, tones), f.rnd.uniform(110, 185)
        for k in (-1, 0, 1):
            f.strand(x, y, t + k * f.rnd.uniform(0.02, 0.09), long, 1.05, tone * f.rnd.uniform(0.9, 1.1), f.rnd.uniform(-0.10, 0.10), high=1.1, ends=0.15)
    twigs(f, 14)
    for x, y, t in scatter(f, 60):
        f.leaf(x, y, t, f.rnd.uniform(14, 30), f.rnd.uniform(7, 12), pick(f.rnd, DEAD))
    f.save('needles')


def leaves():
    """Under live oaks: small stiff leaves, twigs and a few acorns."""
    f = Floor(13)
    f.earth((0.070, 0.052, 0.036), (0.140, 0.108, 0.076), crumbs=900)
    tones = [*DEAD, (0.40, 0.285, 0.155), (0.31, 0.25, 0.17), (0.26, 0.21, 0.14), (0.37, 0.25, 0.12), (0.29, 0.26, 0.09)]
    for i, (x, y, t) in enumerate(scatter(f, 4200)):
        long = f.rnd.uniform(26, 50)
        f.leaf(x, y, t, long, long * f.rnd.uniform(0.30, 0.44), pick(f.rnd, tones), curl=f.rnd.uniform(0.8, 3.4))
        if i % 60 == 0:
            twigs(f, 1)
    f.save('leaves')


def sprays():
    """Under bald cypress: rust-red sprays, short needles in two rows on a thin stalk."""
    f = Floor(14)
    f.earth((0.060, 0.046, 0.032), (0.120, 0.094, 0.066), crumbs=700)
    tones = [(0.34, 0.165, 0.065), (0.27, 0.135, 0.060), (0.40, 0.225, 0.10), (0.22, 0.15, 0.095)]
    for x, y, t in scatter(f, 1250):
        tone, long = pick(f.rnd, tones), f.rnd.uniform(34, 62)
        f.strand(x, y, t, long, 0.9, tone * 0.8, high=0.9)
        for k in np.arange(-0.46, 0.47, 3.4 / long):
            for side in (-1, 1):
                a = t + side * 1.05
                short = 11 * (1 - (2 * k) ** 4 * 0.6) * f.rnd.uniform(0.8, 1.1)
                f.strand(x + np.cos(t) * k * long + np.cos(a) * short / 2, y + np.sin(t) * k * long + np.sin(a) * short / 2, a, short, 0.85, tone * f.rnd.uniform(0.85, 1.15), high=0.8)
    twigs(f, 30)
    f.save('sprays')


def rubble():
    """Broken coral and shell: worn sticks and lumps, pink where crusts of algae grow. The same picture serves for oyster bars."""
    f = Floor(15)
    pale = [(0.47, 0.43, 0.35), (0.38, 0.345, 0.27), (0.54, 0.50, 0.42), (0.36, 0.31, 0.22), (0.42, 0.29, 0.27), (0.30, 0.29, 0.20)]
    f.earth((0.30, 0.27, 0.20), (0.48, 0.44, 0.35), crumbs=2400, tones=pale)
    for size in np.sort(f.rnd.pareto(1.7, 1500) * 4 + 4):
        f.crumb(min(size, 26), pale, flat=0.55, sink=0.9, rough=0.35)
        if f.rnd.uniform() < 0.28:
            x, y = f.rnd.uniform(0, N, 2)
            f.strand(x, y, f.rnd.uniform(0, 6.28), f.rnd.uniform(24, 90), f.rnd.uniform(3.5, 8), pick(f.rnd, pale), f.rnd.uniform(-0.1, 0.1), high=f.rnd.uniform(4, 8), ends=0.12, sink=0.7)
    f.save('rubble', shade=0.75)


def caprock():
    """Bare limestone of the Lower Keys: an old reef, gray from algae and eaten out by the rain into sharp rims and holes, in which soil and pine needles gather."""
    f = Floor(17)
    rnd = f.rnd
    fine, stain = noise(rnd, 0.5, 60, 480), noise(rnd, 1.2, 5, 260)
    f.h = noise(rnd, 1.6, 2, 40) * 6 + noise(rnd, 1.0, 10, 140) * 2.4 + fine * 0.6
    pits = np.zeros((N, N))
    for size in np.minimum(rnd.pareto(1.25, 2300) * 6 + 4, 90):
        x, y = rnd.uniform(0, N, 2)
        waves, long = rnd.uniform(0, 6.28, 3), rnd.uniform(0.6, 1.0)
        r = int(size * 1.5) + 2
        u, v = np.meshgrid(np.arange(-r, r + 1), np.arange(-r, r + 1))
        co, si, w = np.cos(waves[2]), np.sin(waves[2]), np.arctan2(v, u)
        d = np.hypot(u * co + v * si, (v * co - u * si) / long) / size / (1 + 0.16 * np.sin(2 * w + waves[0]) + 0.12 * np.sin(3 * w + waves[1]) + 0.07 * np.sin(7 * w))
        at = np.ix_((int(y) + np.arange(-r, r + 1)) % N, (int(x) + np.arange(-r, r + 1)) % N)
        pits[at] = np.maximum(pits[at], np.clip(1 - d ** 4, 0, 1) * min(size * MM * 0.5, 26))
    f.h -= pits
    k = np.clip(0.55 + stain * 0.22 + fine * 0.10 - pits * 0.012, 0, 1)[..., None]
    f.c = np.array((0.150, 0.146, 0.132)) * (1 - k) + np.array((0.520, 0.495, 0.425)) * k
    soil = blur(f.h, 34) - 5.5 + noise(rnd, 1.0, 6, 90) * 1.2  # it fills the holes to nearly the same height
    under = f.h < soil
    f.h = np.where(under, soil + fine * 0.5, f.h)
    f.c[under] = (np.array((0.105, 0.080, 0.056)) * (1 + 0.25 * noise(rnd, 0.6, 20, 400))[..., None])[under]
    for size in np.sort(rnd.pareto(2.2, 1100) * 1.6 + 1.6):
        f.crumb(min(size, 12), [(0.42, 0.40, 0.34), (0.26, 0.25, 0.22), (0.13, 0.10, 0.07)])
    tones = [(0.42, 0.235, 0.095), (0.34, 0.185, 0.080), (0.47, 0.30, 0.145), (0.36, 0.30, 0.225)]
    for x, y, t in scatter(f, 1500):
        if under[int(y), int(x)] or rnd.uniform() < 0.10:  # the wind leaves few needles on the rims
            tone, long = pick(rnd, tones), rnd.uniform(80, 150)
            for q in (-1, 1):
                f.strand(x, y, t + q * rnd.uniform(0.02, 0.09), long, 1.05, tone, rnd.uniform(-0.12, 0.12), high=1.1, ends=0.15)
    twigs(f, 10)
    f.save('caprock')


def turf():
    """Low grass, in greys that the shader colours: only light and dark count."""
    f = Floor(16)
    f.earth((0.10, 0.10, 0.07), (0.18, 0.18, 0.12), crumbs=300)
    for i, (x, y, t) in enumerate(scatter(f, 9000)):
        g = f.rnd.uniform(0.16, 0.44)
        f.strand(x, y, t, f.rnd.uniform(26, 74), f.rnd.uniform(0.9, 1.9), (g * 0.9, g, g * 0.55) if f.rnd.uniform() < 0.8 else (g * 1.15, g, g * 0.6), f.rnd.uniform(-0.22, 0.22), high=1.4 + i / 1500, ends=0.8, sink=0.5)
    f.save('turf')


if __name__ == '__main__':
    for name in sys.argv[1:] or ['earth', 'needles', 'leaves', 'sprays', 'rubble', 'caprock', 'turf']:
        globals()[name]()
