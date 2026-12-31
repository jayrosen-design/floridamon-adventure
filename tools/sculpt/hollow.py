"""The nest of a barred owl: where a storm broke off a great limb, the wood inside rotted away and left a hollow stub. The bark of the trunk is at z = 0, the owl stands on the lip at y = 0, LIP in front of it.
Usage: hollow.py      writes out/owl_hollow.glb
Barred owls nest in hollows of large old trees, and in hollow broken tops (FWC, Animal Diversity Web)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kit import *  # noqa: E402,F403

LIP = .40
a = Animal('owl_hollow')


def bark(c):
    """Grey, stringy bark in long strips outside, black rot inside, pale torn wood on the edge."""
    f = streaks(c.P, [0, .8, .5], 44, 10, 3)
    split = smoothstep(.45, .22, streaks(c.P + 3, [0, .8, .5], 15, 14, 3))
    col = mix(mix('#6c6660', '#a7a299', f), mix('#4d3b2f', '#76604f', f), split * .8)
    col = mix(col, '#6f7a4c', smoothstep(.55, .75, noise(c.P + 5, 4, 3)) * .5)  # moss
    hole = c.tag('hole', .03)
    deep = smoothstep(.05, -.16, c.y - (c.z - .1) * .55)
    rot = mix('#4c3826', '#0d0a08', smoothstep(LIP + .02, LIP - .22, c.z))
    torn = mix('#a78a63', '#6b5238', f)
    col = mix(col, mix(torn, rot, smoothstep(LIP + .06, LIP - .04, c.z)), hole)
    c.rgb = col * (1 - .25 * deep * hole)[:, None]
    c.height = (f * .010 - split * .014) * (1 - .6 * hole)
    c.rough[:] = .92


stub = a.solid('stub', bark, tris=2600, res=120, detail=1.0)
stub.add(Cone((0, -.62, -.34), (0, -.02, .24), .36, .275), k=.10)
stub.add(Ellipsoid((0, -.42, -.10), (.44, .62, .20)), k=.16)  # the trunk swells where it healed
stub.add(Ellipsoid((0, .30, -.08), (.27, .34, .16)), k=.12)
stub.cut(Cone((0, -.06, -.02), (0, .42, .62), .175, .24), k=.03, tag='hole')
stub.displace(lambda P: .022 * (noise(P * [1, .25, .6], 9, 2) - .5) + .02 * (noise(P, 13, 2) - .5) * smoothstep(-.1, .1, P[:, 1]))  # an uneven, torn edge
a.animate(lambda t, p: p.rot('root'), seconds=1, fps=4)
a.save()
