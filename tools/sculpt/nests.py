"""The nest of an osprey: a heap of sticks as wide as a truck tire, on what it stands on in Florida. The birds stand at the height HIGH; the water or the ground is at y = 0.
Usage: nests.py osprey_nest_tree|osprey_nest_marker|osprey_nest_platform      writes out/<id>.glb
Size and stuff of the nest (sticks, Spanish moss, seaweed, palm fronds; dead trees, channel markers, platforms) follow the UF/IFAS sheet WEC476, the green board with an odd number the US Coast Guard's daymarks."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import *  # noqa: E402,F403

ID = sys.argv[1]
HIGH = dict(osprey_nest_tree=9.6, osprey_nest_marker=5.2, osprey_nest_platform=6.4)[ID]
a = Animal(ID)
rng = np.random.default_rng(8)
still = lambda t, p: p.rot('root')  # noqa: E731


def wood(light, dark, moss=0.0, white=True):
    """Bare wood that sun and salt have turned grey, with the white streaks that fish eaters leave under a nest."""
    def paint(c):
        f = streaks(c.P, [0, 1, 0], 60, 12, 3)
        split = smoothstep(.10, .02, voronoi(c.P * [1, .06, 1], 26)[1])
        col = mix(mix(dark, light, f), '#2c2822', split * .6)
        col = mix(col, '#66724a', smoothstep(.55, .72, noise(c.P, 3, 3)) * moss)
        if white:
            col = mix(col, '#efece2', smoothstep(.62, .74, streaks(c.P + 4, [0, 1, 0], 14, 14, 2)) * smoothstep(HIGH - 2.2, HIGH - .5, c.y) * .75)
        col = mix(col, '#3b3a30', smoothstep(.55, .1, c.y))  # wet foot
        c.rgb = col
        c.height = f * .003 - split * .006
        c.rough[:] = .85
    return paint


# ---- the heap ----------------------------------------------------------------------------------------------------------------------------
def lining(c):
    f = streaks(c.P, [1, .2, .3], 50, 10, 3)
    g = noise(c.P, 9, 3)
    dry = mix(mix('#2e2618', '#5b4d34', f), '#4c4e3c', smoothstep(.45, .65, g) * .6)  # dry grass and moss
    c.rgb = dry * (.28 + .72 * smoothstep(HIGH - .10, HIGH - .01, c.y))[:, None]  # the inside of the heap is dark
    c.height = f * .012
    c.rough[:] = .95


heap = a.solid('lining', lining, tris=900, res=90, detail=.8)
heap.add(Ellipsoid((0, HIGH - .24, 0), (.50, .32, .50)), k=.05)
heap.cut(Ellipsoid((0, HIGH + .36, 0), (.62, .37, .62)), k=.04)


def bark(c):
    k = float(noise(c.P.mean(0)[None], 31)[0])
    f = streaks(c.P, c.P[-1] - c.P[0] + 1e-4, 70, 8, 2)
    c.rgb = mix(mix('#5d4c3a', '#a09480', smoothstep(.25, .75, k)), '#d0c8b6', f * .35) * (.55 + .45 * smoothstep(HIGH - .6, HIGH - .05, c.y))[:, None]
    c.height = f * .001
    c.rough[:] = .9


for i in range(250):
    t = i / 249  # from the oldest sticks at the bottom to the newest on the rim
    y = HIGH - .54 + .63 * t ** .85 + rng.normal(0, .02)
    ring = .38 + .22 * np.sin(np.pi * (.25 + .5 * t)) + rng.normal(0, .035)
    at = rng.uniform(0, 2 * np.pi)
    turn = at + np.pi / 2 + rng.normal(0, .38)
    ln = rng.uniform(.34, .95) * (1 - .25 * t)
    mid = np.array([np.cos(at) * ring, y, np.sin(at) * ring])
    d = np.array([np.cos(turn), rng.normal(0, .13), np.sin(turn)]) * ln / 2
    bow = np.array([np.cos(at), 0, np.sin(at)]) * ln * rng.uniform(-.02, .10)
    r = rng.uniform(.006, .015) * (1.15 - .3 * t)
    a.tube(f's{i}', [[*(mid - d - bow), r], [*mid, r * 1.05], [*(mid + d - bow), r * .55]], 'root', bark, sides=5, segments=3, detail=.5)
for i in range(110):  # dry grass and thin twigs that line the cup, laid every which way
    at, r = rng.uniform(0, 2 * np.pi), .48 * np.sqrt(rng.uniform(0, 1))
    d = np.array([np.cos(t := rng.uniform(0, 2 * np.pi)), 0, np.sin(t)]) * rng.uniform(.07, .19)
    mid = np.array([np.cos(at) * r, HIGH + .004 + .02 * rng.uniform(0, 1) + .05 * r, np.sin(at) * r])
    a.tube(f'g{i}', [[*(mid - d - [0, .012, 0]), .004], [*mid, rng.uniform(.004, .008)], [*(mid + d - [0, .012, 0]), .003]], 'root',
           lambda c: setattr(c, 'rgb', mix(mix('#6d5c3c', '#b39f70', smoothstep(.3, .7, float(noise(c.P.mean(0)[None], 40)[0]))), '#8b9079', smoothstep(.5, .7, float(noise(c.P.mean(0)[None] + 7, 25)[0])) * .7) * np.ones((len(c.P), 1))), sides=4, segments=2, detail=.4)
for i in range(16):  # loose ends of moss and grass over the rim
    at = rng.uniform(0, 2 * np.pi)
    e = np.array([np.cos(at), 0, np.sin(at)])
    p = e * .60 + [0, HIGH - rng.uniform(.05, .25), 0]
    a.tube(f'm{i}', [[*p, .016], [*(p + e * .05 + [0, -.12, 0]), .013], [*(p + e * .04 + [0, -rng.uniform(.22, .42), 0]), .003]], 'root',
           lambda c: setattr(c, 'rgb', mix('#7d8574', '#aab09c', noise(c.P, 60, 2))), sides=5, segments=5, detail=.5)


# ---- what carries it -------------------------------------------------------------------------------------------------------------------------
def limb(name, rows, paint, sides=9, segments=None, detail=.35):
    a.tube(name, rows, 'root', paint, sides=sides, segments=segments or len(rows) * 4, detail=detail)


def board(name, at, half, paint, turn=0, detail=.6):
    b = a.solid(name, paint, tris=60, res=48, detail=detail)
    b.add(Box(at, half, r=min(half) * .25, rotation=rot(y=turn)), k=.002)


if ID == 'osprey_nest_tree':  # a dead tree, long without bark: branches broken by storms, one left to stand on
    grey = wood('#aaa79c', '#6f6a5f', .15)
    limb('trunk', [(0, -2.5, 0, .40), (.02, .0, .03, .33), (-.10, 2.6, .05, .27), (.06, 5.2, -.06, .23), (.02, 7.4, .0, .19), (0, 8.7, 0, .17), (.03, HIGH - .36, .02, .12)], grey, 12, 34, .5)
    for i, (at, up, out) in enumerate(((.4, .62, .55), (2.4, .70, .50), (4.4, .66, .56))):  # the fork that holds the heap
        e = np.array([np.cos(at), 0, np.sin(at)])
        limb(f'fork{i}', [(0, HIGH - 1.25, 0, .11), (*(e * out * .55 + [0, HIGH - .85, 0]), .075), (*(e * out + [0, HIGH - 1.02 + up * .75, 0]), .045)], grey)
    limb('perch', [(0, HIGH - 1.9, 0, .11), (.55, HIGH - 1.35, .25, .075), (1.05, HIGH - .62, .42, .055), (1.42, HIGH - .02, .50, .040), (1.55, HIGH + .30, .52, .022)], grey, 8, 18)
    limb('side', [(1.05, HIGH - .62, .42, .045), (1.45, HIGH - .46, .30, .034), (2.05, HIGH - .40, .38, .018)], grey, 7, 9)
    for i, (y, at, ln) in enumerate(((3.1, 2.2, .7), (4.6, 5.1, 1.5), (5.9, .9, .9), (6.8, 3.4, 1.7))):
        e = np.array([np.cos(at), 0, np.sin(at)])
        limb(f'stub{i}', [(0, y, 0, .10), (*(e * ln * .5 + [0, y + ln * .22, 0]), .065), (*(e * ln + [0, y + ln * .30, 0]), .032)], grey, 8, 12)
else:
    tar = wood('#7d7263', '#4b4238')
    limb('pole', [(0, -4, 0, .17), (0, 0, 0, .165), (0, 3, 0, .16), (0, HIGH - .45, 0, .15)], tar, 14, 20, .5)
    plank = wood('#a2988a', '#6e6457')
    if ID == 'osprey_nest_platform':  # put up by people: planks, braces, and a smooth collar that no raccoon can climb past
        for i in range(5):
            board(f'plank{i}', (0, HIGH - .54, -.46 + i * .23), (.56, .02, .10), plank)
        for q in (1, -1):
            limb(f'brace{q}', [(q * .14, HIGH - 1.25, 0, .035), (q * .50, HIGH - .57, 0, .035)], plank, 6, 4)
            limb(f'bracez{q}', [(0, HIGH - 1.25, q * .14, .035), (0, HIGH - .57, q * .42, .035)], plank, 6, 4)
        metal = lambda c: (setattr(c, 'rgb', mix('#8d9396', '#c3c8c9', streaks(c.P, [0, 1, 0], 20, 8))), c.rough.__setitem__(slice(None), .45))  # noqa: E731
        limb('collar', [(0, 2.35, 0, .185), (0, 2.6, 0, .185), (0, 3.2, 0, .185)], metal, 16, 5)
        limb('post', [(.95, HIGH - .60, 0, .035), (.95, HIGH + .10, 0, .032), (.95, HIGH + .28, 0, .030)], plank, 7, 6)  # a place to stand beside the nest
        limb('arm', [(.50, HIGH - .56, 0, .035), (.96, HIGH - .56, 0, .035)], plank, 7, 4)
        limb('bar', [(.95, HIGH + .30, -.42, .028), (.95, HIGH + .30, 0, .030), (.95, HIGH + .30, .42, .028)], plank, 7, 6)
    else:
        for i, y in enumerate((HIGH - .60, HIGH - .52)):
            board(f'beam{i}', (0, y, 0), (.52, .035, .06) if i else (.06, .035, .52), plank)

        def sign(c):  # a green square with an odd number stands on the left for boats that come in from the sea
            x, y = (c.x * np.sign(c.z)) / .42, (c.y - (HIGH - 1.35)) / .42
            rim = np.maximum(np.abs(x), np.abs(y))
            seven = np.maximum(band(y, .42, .09, .03) * band(x, 0, .30, .03), band(x - .27 + (.42 - y) * .45, 0, .10, .03) * band(y, 0, .50, .03))
            col = mix('#0f7a45', '#0b5f36', noise(c.P, 6, 3))
            col = mix(col, '#e9f2ea', np.maximum(np.clip(seven, 0, 1), band(rim, .90, .045, .02)) * .95)
            col = mix(col, '#efece2', smoothstep(.60, .72, streaks(c.P + 9, [0, 1, 0], 16, 12, 2)) * smoothstep(-.6, 1, y) * .8)
            c.rgb = mix(col, '#7a4a2c', smoothstep(.70, .8, noise(c.P, 14, 3)) * .5)
            c.rough[:] = .5
        for q in (1, -1):
            board(f'sign{q}', (0, HIGH - 1.35, q * .19), (.42, .42, .012), sign, detail=1.0)
        limb('arm', [(.0, HIGH - .80, .0, .05), (.62, HIGH - .74, 0, .040), (.94, HIGH - .74, 0, .036)], plank, 7, 6)
        limb('post', [(.92, HIGH - .78, 0, .036), (.92, HIGH + .02, 0, .034), (.92, HIGH + .22, 0, .032)], plank, 7, 6)
        limb('bar', [(.92, HIGH + .24, -.36, .028), (.92, HIGH + .24, 0, .030), (.92, HIGH + .24, .36, .028)], plank, 7, 6)

a.animate(still, seconds=1, fps=4)
a.save()
