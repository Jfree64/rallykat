"""Builds the 3D bikes on rider profiles. Needs Blender 4.2 or later:

    blender -b --factory-startup -P scripts/bikes.py                  # models and thumbnails
    blender -b --factory-startup -P scripts/bikes.py -- --only track

Writes public/bikes/<type>.glb and <type>.png (the thumbnail in the profile editor).

Each model has a `base` node plus one node per option (`bars_drop`, `wheels_mag`, …), one for the
underglow and one for the logo. The site shows one of each and colors the materials listed in BIKE_PAINT in app/lib/bike.ts. Option names
have to match BIKE_TYPES there.

The site draws these at a very low resolution to get the pixel look (see BikeScene.ts), so parts
are chunkier than on a real bike. Anything thinner than about half a unit breaks up.

One unit is about 24 mm. x points forward, y left and z up, with the ground at z = 0.
"""

import argparse
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parent.parent / "public" / "bikes"

# Riders pick everything down to glow. The rest have to match PART_COLORS in BikeScene.ts.
COLORS = {
    "frame": "#f4f4f4",
    "fork": "#f4f4f4",
    "bars": "#c9ced6",
    "hardware": "#c9ced6",
    "accent": "#c98a4b",
    "rims": "#c9ced6",
    "glow": "#ffffff",
    "logo": "#ffffff",
    "tire": "#3b3d45",
    "metal": "#c9ced6",
    "spokes": "#b4bac4",
    "dark": "#5a5d68",
    "basket": "#c39a63",
    "weave": "#94693a",
    "wood": "#b98650",
    "bottle": "#dfe6ee",
}


# --- Drawing -----------------------------------------------------------------------------------


def rounded(points, radius=2.0, steps=4):
    """The same path with its corners rounded off."""
    points = [Vector(q) for q in points]
    out = [points[0]]
    for before, corner, after in zip(points, points[1:], points[2:]):
        a = corner + (before - corner).normalized() * min(radius, (before - corner).length / 2)
        b = corner + (after - corner).normalized() * min(radius, (after - corner).length / 2)
        for i in range(steps + 1):
            t = i / steps
            out.append(a.lerp(corner, t).lerp(corner.lerp(b, t), t))
    return out + [points[-1]]


class Part:
    """Closed shapes that overlap freely. Each face is (corners, material)."""

    def __init__(self):
        self.verts = []
        self.faces = []
        self.marks = []
        self.uvs = []

    def add(self, verts, faces, mat):
        start = len(self.verts)
        self.verts += [tuple(v) for v in verts]
        self.faces += [([start + i for i in face], mat) for face in faces]

    def skin(self, rings, mat, loop=False):
        """Joins cross-sections that have the same number of points, and caps the ends."""
        n = len(rings[0])
        pairs = [(i, i + 1) for i in range(len(rings) - 1)] + ([(len(rings) - 1, 0)] if loop else [])
        faces = [(a * n + k, a * n + (k + 1) % n, b * n + (k + 1) % n, b * n + k) for a, b in pairs for k in range(n)]
        if not loop:
            faces += [tuple(range(n)), tuple(range(len(rings) * n - n, len(rings) * n))]
        self.add([v for ring in rings for v in ring], faces, mat)

    def tube(self, points, r, mat, end=None, sides=8):
        """A round bar along a path. `end` tapers it."""
        points = [Vector(q) for q in points]
        end = r if end is None else end
        side = (points[1] - points[0]).orthogonal().normalized()
        rings = []
        for i, point in enumerate(points):
            along = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
            side = (side - along * side.dot(along)).normalized()
            up = along.cross(side)
            size = r + (end - r) * i / (len(points) - 1)
            turns = [2 * math.pi * k / sides for k in range(sides)]
            rings.append([point + (side * math.cos(a) + up * math.sin(a)) * size for a in turns])
        self.skin(rings, mat)

    def both(self, points, r, mat, bend=2.0, **kwargs):
        """A tube on the left, mirrored on the right."""
        points = rounded(points, bend)
        self.tube(points, r, mat, **kwargs)
        self.tube([(x, -y, z) for x, y, z in points], r, mat, **kwargs)

    def box(self, lo, hi, mat):
        self.slab([(x, y) for x, y in ((lo[0], lo[1]), (hi[0], lo[1]), (hi[0], hi[1]), (lo[0], hi[1]))], lo[2], None, hi[2], mat)

    def slab(self, bottom, z0, top, z1, mat):
        """Between two outlines, given as (x, y) corners."""
        self.skin([[(x, y, z0) for x, y in bottom], [(x, y, z1) for x, y in (top or bottom)]], mat)

    def block(self, center, axes, half, mat):
        """A box turned to face along `axes`."""
        c, (a, b, n) = Vector(center), [Vector(axis) * h for axis, h in zip(axes, half)]
        self.skin([[c + a * i + b * j + n * k for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for k in (-1, 1)], mat)

    def plate(self, outline, y0, y1, mat):
        """A side view, given as (x, z) corners, with some thickness."""
        self.skin([[(x, y, z) for x, z in outline] for y in (y0, y1)], mat)

    def lathe(self, x, z, outline, mat, arc=None, segments=40, y=0):
        """Spins an outline of (radius, y) points around an axle. `arc` is in degrees from forward."""
        start, stop = arc or (0, 360)
        count = max(3, round(segments * (stop - start) / 360))
        rings = []
        for i in range(count if arc is None else count + 1):
            a = math.radians(start + (stop - start) * i / count)
            rings.append([(x + math.cos(a) * r, y + side, z + math.sin(a) * r) for r, side in outline])
        self.skin(rings, mat, loop=arc is None)


def band(r0, r1, half):
    return [(r0, -half), (r1, -half), (r1, half), (r0, half)]


def circle(r, size, sides=8):
    return [(r + size * math.cos(2 * math.pi * k / sides), size * math.sin(2 * math.pi * k / sides)) for k in range(sides)]


def p(point, y=0):
    return (point[0], y, point[1])


# --- Shared parts ------------------------------------------------------------------------------


def lacing(holes=28, crosses=3):
    """Where each spoke starts and ends, as (flange, hub angle, rim angle) in degrees. Flanges are 1 and -1."""
    step = 360 / holes
    swing = crosses * 2 * 360 / holes
    spokes = []
    for i in range(holes):
        # Holes alternate between flanges, and each flange's spokes alternate between pulling each way.
        flange, pull = (1, -1)[i % 2], (1, -1)[i // 2 % 2]
        spokes.append((flange, i * step, i * step + pull * swing))
    return spokes


def wheel(part, x, z, r, style="spoked", tire=0.95, knobs=False):
    """`r` is the outside radius and `tire` is half the tire's width."""
    part.lathe(x, z, circle(r - tire, tire), "tire")
    rim = r - tire * 1.6
    if style == "disc":
        part.lathe(x, z, [(0.01, -1.1), (rim, -0.5), (rim, 0.5), (0.01, 1.1)], "rims")
        part.lathe(x, z, band(0.01, 2.6, 1.3), "dark", segments=16)
    elif style == "mag":
        part.lathe(x, z, band(rim - 1.9, rim, 0.6), "rims")
        part.lathe(x, z, band(0.01, 2.3, 1.1), "rims", segments=16)
        for i in range(5):
            a = math.radians(90 + i * 72)
            out, across = Vector((math.cos(a), 0, math.sin(a))), Vector((-math.sin(a), 0, math.cos(a)))
            rings = []
            for d, w in ((1, 1.7), (rim * 0.5, 1.15), (rim - 1, 1.5)):
                at = Vector((x, 0, z)) + out * d
                rings.append([at + across * w * i + Vector((0, 0.5 * j, 0)) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
            part.skin(rings, "rims")
    else:
        depth = 4.2 if style == "deep" else 1.2
        part.lathe(x, z, [(rim - depth, -0.3), (rim, -0.7), (rim, 0.7), (rim - depth, 0.3)], "rims")
        end = rim - depth + 0.2
        for flange, start, stop in lacing():
            a, b = math.radians(start), math.radians(stop)
            hub = (x + math.cos(a) * 1.35, flange * 1.25, z + math.sin(a) * 1.35)
            part.tube([hub, (x + math.cos(b) * end, flange * 0.15, z + math.sin(b) * end)], 0.25, "spokes", sides=4)
        for y in (-1.25, 1.25):
            part.lathe(x, z, band(0.01, 1.6, 0.2), "hardware", segments=14, y=y)
    part.lathe(x, z, band(0.01, 0.9 if style in ("spoked", "deep") else 1.3, 1.6), "hardware", segments=12)
    if knobs:
        tread(part, x, z, r, tire)


def tread(part, x, z, r, tire, rows=36):
    """Mountain bike knobs: tapered blocks in pairs down the middle, chunky lugs along both
    shoulders, and small blocks filling in between on every other row."""
    turn = 2 * math.pi / rows
    for i in range(rows):
        pair = 13 if i % 2 else 21
        # Degrees around the tire from its crown, rows ahead, then half length, half width and height.
        knobs = [(pair, 0, 0.55, 0.36, 0.42), (60, 0, 0.72, 0.42, 0.5)]
        if i % 2:
            knobs.append((37, 0.5, 0.36, 0.26, 0.34))
        for lean, ahead, length, width, height in knobs:
            a = (i + ahead) * turn
            out, along = Vector((math.cos(a), 0, math.sin(a))), Vector((-math.sin(a), 0, math.cos(a)))
            for side in (-1, 1):
                b = math.radians(lean) * side
                up = out * math.cos(b) + Vector((0, math.sin(b), 0))
                across = up.cross(along)
                foot = Vector((x, 0, z)) + out * (r - tire) + up * tire
                rings = []
                for lift, taper in ((-0.15, 1.15), (height, 0.8)):
                    corners = ((-1, -1), (1, -1), (1, 1), (-1, 1))
                    rings.append([foot + up * lift + (along * length * j + across * width * k) * taper for j, k in corners])
                part.skin(rings, "tire")


def bars(part, kind, x, z, w=8.3, brakes=True, mat="hardware"):
    """Handlebars, from the stem clamp out. `accent` is the tape or grips."""

    def grip(points, r, bend):
        """Runs a touch past the end of the bar, to cover it."""
        beyond = (points[-1] - points[-2]).normalized() * 0.25
        part.both([*points[:-1], points[-1] + beyond], r, "accent", bend)

    def draw(points, wrap, bend=2.0):
        """`wrap` is where the tape starts: the index of a point, and how far along to the next."""
        points = [Vector((x + a, b, z + c)) for a, b, c in points]
        part.both(points, 0.55, mat, bend)
        i, t = wrap
        grip([points[i].lerp(points[i + 1], t), *points[i + 1 :]], 0.85, bend)

    if kind == "drop":
        draw([(0, 0, 0), (0, w, 0), (4, w, 0), (4.6, w, -3.4), (2.8, w, -6), (-2, w, -6.2)], (0, 0.4))
        if brakes:
            part.both([(x + 3.4, w, z), (x + 5.2, w, z + 0.4), (x + 6, w, z + 2)], 0.95, "dark", end=0.7)
            part.both([(x + 5.6, w, z + 0.6), (x + 6.5, w, z - 2), (x + 5.6, w, z - 4.4)], 0.38, "hardware")
    elif kind == "bullhorn":
        draw([(0, 0, 0), (0, w, 0), (4, w, 0), (7.4, w, 2.2)], (0, 0.75))
    elif kind == "swept":
        draw([(0, 0, 0), (1.5, 3, 0.4), (2, 7, 1.8), (-2, w + 0.8, 2), (-7.5, w + 1, 1.2)], (3, 0.1), 2.5)
    elif kind == "riser":
        draw([(0, 0, 0), (0, 2, 0), (-0.2, 4.4, 3), (-1, w + 2, 3.2)], (2, 0.3), 1.2)
    elif kind == "bmx":
        # Four-piece: the uprights run past the clamp tube to a welded corner, and only bend at the top.
        part.tube([(x, -2.9, z), (x, 2.9, z)], 0.6, mat)
        upright = [Vector(q) for q in ((x, 2.6, z - 0.7), (x - 0.5, 6.8, z + 8.9), (x - 1.8, 13.4, z + 9.8))]
        part.both(upright, 0.65, mat, 2.8)
        grip([upright[1].lerp(upright[2], 0.36), upright[2]], 0.92, bend=0)
        part.tube([(x - 0.35, -5.6, z + 6.3), (x - 0.35, 5.6, z + 6.3)], 0.5, mat)
    else:
        draw([(0, 0, 0), (0, w * 0.6, 0), (-1, w + 1, 0)], (0, 0.98), 1.0)


def stem(part, top, clamp):
    """From the top of the head tube to the bars."""
    part.tube(rounded([p(top), (top[0] - 0.2, 0, clamp[1] - 0.2), p(clamp)], 1.0), 0.75, "hardware")
    part.lathe(clamp[0], clamp[1], band(0.01, 1.05, 1.1), "hardware", segments=10)


def on_axis(top, bottom):
    """Turns (forward, up) offsets from the top of the steerer into (x, z), along the steering angle."""
    up = Vector((top[0] - bottom[0], top[1] - bottom[1])).normalized()
    return lambda f, u: (top[0] + up.y * f + up.x * u, top[1] - up.x * f + up.y * u)


def topload_stem(part, head, crown):
    """A BMX stem: a machined block with the bars clamped in from above. Returns the middle of the bars."""
    at = on_axis(head, crown)
    part.tube([p(at(0, -0.1)), p(at(0, 0.8))], 1.35, "hardware", sides=12)  # spacer
    body = [(-2.0, 0.7), (-2.0, 3.0), (1.2, 3.0), (1.4, 4.5), (5.0, 4.5), (5.5, 4.0), (5.5, 1.5), (4.2, 0.7)]
    part.plate([at(*q) for q in body], -1.8, 1.8, "hardware")
    clamp = (3.4, 2.9)
    part.plate([at(f, u) for f, u in ((4.6, 2.7), (5.55, 2.7), (5.55, 3.1), (4.6, 3.1))], -1.82, 1.82, "dark")
    for f, y in ((2.1, -1.15), (2.1, 1.15), (4.4, -1.15), (4.4, 1.15)):
        part.tube([p(at(f, 4.0), y), p(at(f, 4.6), y)], 0.45, "dark", sides=6)
    part.tube([p(at(0, 2.8)), p(at(0, 3.1))], 1.0, "dark", sides=10)  # top cap
    return at(*clamp)


def straight_fork(part, head, crown, axle, mat, gap=2.7):
    """A BMX fork: straight, tapered legs from round shoulders, with the axle held ahead on plates."""
    at = on_axis(crown, (2 * crown[0] - head[0], 2 * crown[1] - head[1]))
    up = Vector((head[0] - crown[0], head[1] - crown[1])).normalized()
    drop = Vector((axle[0] - crown[0], axle[1] - crown[1]))
    down, ahead = -drop.dot(up), drop.x * up.y - drop.y * up.x
    part.tube([p(at(0, 0.1)), p(at(0, -1.2))], 1.45, mat, sides=12)
    legs = [p(at(0, -0.7), 0.4), p(at(0, -1.2), gap - 0.2), p(at(0, -down + 1.6), gap)]
    part.both(legs, 1.15, mat, 1.6, end=0.7)
    tab = [(-0.7, 2.6), (0.7, 2.6), (ahead + 0.9, 0.9), (ahead + 0.9, -0.9), (ahead - 0.6, -0.9), (-0.7, 1.0)]
    for side in (-1, 1):
        part.plate([at(f, u - down) for f, u in tab], side * (gap - 0.35), side * (gap + 0.35), mat)


def saddle(part, x, z, long=True, tilt=0):
    """`tilt` lifts the nose, in degrees."""
    cos, sin = math.cos(math.radians(tilt)), math.sin(math.radians(tilt))
    rings = []
    nose = 5.2 if long else 3.4
    for at, half, lift in ((-4.8, 1.3, 0.5), (-4.2, 2.6, 0.7), (-2.4, 2.7, 0.5), (-0.4, 1.5, 0.2), (nose - 1, 0.8, 0.1), (nose, 0.5, 0)):
        turns = [2 * math.pi * k / 10 for k in range(10)]
        section = [(at, half * math.cos(a), lift + 0.75 * math.sin(a)) for a in turns]
        rings.append([(x + f * cos - u * sin, y, z + f * sin + u * cos) for f, y, u in section])
    part.skin(rings, "accent")


def belt(circles):
    """The path of a chain around `circles`, given as (center, radius, turn) in side view. `turn` is
    -1 for clockwise as seen from the drive side and 1 for the other way. Starts and ends halfway
    along the first straight."""
    runs = []
    for (a, ra, ta), (b, rb, tb) in zip(circles, circles[1:] + circles[:1]):
        a, b = Vector(a), Vector(b)
        across = b - a
        angle = math.atan2(across.y, across.x) - math.asin((rb * tb - ra * ta) / across.length)
        left = Vector((-math.sin(angle), math.cos(angle)))
        runs.append((a - left * ra * ta, b - left * rb * tb))
    path = [(runs[0][0] + runs[0][1]) / 2]
    for i, (center, r, turn) in enumerate(circles[1:] + circles[:1]):
        arrive, leave = runs[i][1] - Vector(center), runs[(i + 1) % len(runs)][0] - Vector(center)
        start = math.atan2(arrive.y, arrive.x)
        sweep = (math.atan2(leave.y, leave.x) - start) * turn % (2 * math.pi)
        steps = max(2, math.ceil(sweep / 0.4))
        for k in range(steps + 1):
            a = start + turn * sweep * k / steps
            path.append(Vector(center) + Vector((math.cos(a), math.sin(a))) * r)
    return path + path[:1]


def drivetrain(part, rear, bb, ring, cog=1.9, length=7, derailleur=None):
    """Chain, chainring and cranks. The drive side is the right, at negative y. `derailleur` is
    where its knuckle and its upper and lower pulleys sit, measured from the rear axle."""
    y = -2.3
    part.lathe(*rear, band(0.01, cog, 0.3), "hardware", y=y, segments=16)
    part.lathe(*bb, band(ring - 1.1, ring, 0.35), "hardware", y=y, segments=28)
    for i in range(5):
        a = math.radians(18 + i * 72)
        part.tube([p(bb, y), (bb[0] + math.cos(a) * (ring - 0.5), y, bb[1] + math.sin(a) * (ring - 0.5))], 0.4, "hardware", sides=6)
    chain = [(rear, cog, -1), (bb, ring, -1)]
    if derailleur:
        # The chain comes back along the bottom to the lower pulley, around behind it, then over the
        # front of the upper one and onto the cog.
        knuckle, upper, lower = (Vector(rear) + Vector(at) for at in derailleur)
        chain += [(lower, 0.9, -1), (upper, 0.9, 1)]
        for pulley in (upper, lower):
            part.lathe(*pulley, band(0.01, 0.75, 0.3), "dark", y=y, segments=12)
        part.tube([p(rear, y - 0.4), p(knuckle, y - 0.5)], 0.5, "hardware", sides=6)
        part.tube([p(knuckle, y - 0.6), p(upper, y - 0.9)], 0.75, "hardware", end=0.65, sides=6)
        part.tube([p(upper, y - 0.75), p(lower, y - 0.75)], 0.5, "hardware", end=0.4, sides=6)
    part.tube([p(q, y) for q in belt(chain)], 0.36, "dark", sides=6)
    part.tube([p(bb, -3.4), p(bb, 3.4)], 0.9, "hardware")
    # Right foot forward, a little below level.
    dx, dz = length * math.cos(0.25), -length * math.sin(0.25)
    for s, y in ((1, -3.4), (-1, 3.4)):
        tip = (bb[0] + s * dx, bb[1] + s * dz)
        part.tube([p(bb, y), p(tip, y)], 0.7, "hardware", end=0.5)
        lo, hi = sorted((y * 1.05, y * 2))
        part.box((tip[0] - 1.6, lo, tip[1] - 0.45), (tip[0] + 1.6, hi, tip[1] + 0.45), "dark")


def stays(part, top, axle, mat="frame", gap=2.0, r=0.55):
    """A pair of thin tubes from the frame, around the wheel, to the axle."""
    third = [(top[i] * 2 + axle[i]) / 3 for i in range(2)]
    part.both([p(top, 0.4), p(third, gap), p(axle, gap)], r, mat)


def fork(part, crown, axle, mat="frame", gap=2.0, r=0.75):
    bend = (crown[0] + (axle[0] - crown[0]) * 0.5, crown[1] + (axle[1] - crown[1]) * 0.7)
    part.both([p(crown), p((crown[0] + 0.1, crown[1] - 0.6), gap), p(bend, gap), p(axle, gap)], r, mat, 1.0, end=r * 0.75)


def underglow(rear, bb, tube, r, gap=2.0, stay=0.55):
    """Light strips under the chainstays and the downtube. `tube` is the downtube's path from the
    bottom bracket, and `r` is its radius. The rest matches `stays`."""
    part = Part()
    strip = []
    for i, point in enumerate(tube):
        along = Vector(tube[min(i + 1, len(tube) - 1)]) - Vector(tube[max(i - 1, 0)])
        strip.append(Vector(point) + Vector((along.y, -along.x)).normalized() * (r + 0.3))
    strip[0] = strip[0].lerp(strip[1], 0.12)
    strip[-1] = strip[-1].lerp(strip[-2], 0.14)
    part.tube([p(q) for q in strip], 0.5, "glow", sides=6)
    drop = Vector((0, stay + 0.3))
    third, end = (Vector(bb).lerp(Vector(rear), t) - drop for t in (0.34, 0.86))
    part.both([p(third, gap), p(end, gap)], 0.45, "glow", sides=6)
    # The site lights the floor and the parts nearby from these points.
    part.marks = [end, Vector(bb) - drop, strip[-1]]
    return part


def logo(back, front, r, trim):
    """Where the rider's logo goes on both sides of the downtube, which runs from `back` to `front`.
    `trim` is how much of each end to leave bare. It reads left to right from either side.

    v goes from 0 to 1 up the tube as seen from the side. u is on the same scale and 0 in the middle,
    so the site can work out the shape of the space."""
    part = Part()
    back, front = Vector(back), Vector(front)
    along = (front - back).normalized()
    back, front = back + along * trim[0], front - along * trim[1]
    up = Vector((-along.y, along.x))
    wrap, steps = math.radians(70), 6
    high = 2 * r * math.sin(wrap)
    reach = (front - back).length / high / 2
    for side in (-1, 1):
        # Seen from the left, the front of the bike is on the left.
        ends = [(back, -reach), (front, reach)] if side < 0 else [(front, -reach), (back, reach)]
        verts, uvs = [], []
        for end, u in ends:
            for k in range(steps + 1):
                a = wrap * (2 * k / steps - 1)
                at = end + up * math.sin(a) * (r + 0.06)
                verts.append((at.x, side * math.cos(a) * (r + 0.06), at.y))
                uvs.append((u, 0.5 + math.sin(a) / math.sin(wrap) / 2))
        faces = [(k, k + steps + 1, k + steps + 2, k + 1) for k in range(steps)]
        part.add(verts, faces, "logo")
        part.uvs += [uvs[i] for face in faces for i in face]
    return part


def mudguard(part, x, z, r, arc, mat="frame"):
    part.lathe(x, z, [(r, -1.7), (r + 0.7, -0.9), (r + 0.7, 0.9), (r, 1.7), (r - 0.1, 0.8), (r - 0.1, -0.8)], mat, arc)


# --- The bikes ---------------------------------------------------------------------------------


def road():
    base, rear, front, bb = Part(), (-20, 14.4), (21, 14.4), (-3, 11.4)
    seat, head, crown = (-9, 31), (12, 34.6), (14, 29.4)
    base.tube([p(bb), p(seat)], 1.0, "frame")
    base.tube([p((-8.6, 29.4)), p((12.3, 33.6))], 0.95, "frame")
    base.tube([p(bb), p((13.5, 30.6))], 1.55, "frame")
    base.tube([p(head), p(crown)], 1.4, "frame")
    stays(base, (-8.3, 28.6), rear)
    stays(base, bb, rear)
    fork(base, crown, front)
    base.tube([p(seat), p((-11.2, 39))], 0.65, "hardware")
    saddle(base, -11, 39.8)
    stem(base, head, (16, 37))
    base.tube([p((1.8, 21.2)), p((5.5, 25.5))], 1.35, "bottle")
    base.tube([p((5.5, 25.5)), p((6.4, 26.6))], 0.8, "dark")
    drivetrain(base, rear, bb, 4.2, derailleur=((-1.1, -1.9), (0.9, -3.9), (2.2, -6.2)))
    parts = {
        "base": base,
        "glow": underglow(rear, bb, [bb, (13.5, 30.6)], 1.55),
        "logo": logo(bb, (13.5, 30.6), 1.55, (5, 2.6)),
    }
    for kind in ("drop", "flat"):
        bars(parts.setdefault(f"bars_{kind}", Part()), kind, 16, 37)
    for style in ("spoked", "deep", "disc"):
        w = parts.setdefault(f"wheels_{style}", Part())
        wheel(w, *rear, 14.4, style)
        # Nobody rides a front disc outdoors.
        wheel(w, *front, 14.4, "deep" if style == "disc" else style)
    return parts


def track():
    base, rear, front, bb = Part(), (-18, 14.4), (20, 14.4), (-2, 12.4)
    seat, head, crown = (-8, 34), (13, 35), (15, 29.4)
    base.tube([p(bb), p(seat)], 1.0, "frame")
    base.tube([p((-7.7, 33.4)), p((13.4, 33.6))], 0.95, "frame")
    base.tube([p(bb), p((14.5, 30.6))], 1.55, "frame")
    base.tube([p(head), p(crown)], 1.4, "frame")
    stays(base, (-7.6, 32.4), rear)
    stays(base, bb, rear)
    fork(base, crown, front)
    base.tube([p(seat), p((-9.9, 39.8))], 0.65, "hardware")
    saddle(base, -10, 40.6)
    stem(base, head, (17, 36.4))
    drivetrain(base, rear, bb, 5.2)
    parts = {
        "base": base,
        "glow": underglow(rear, bb, [bb, (14.5, 30.6)], 1.55),
        "logo": logo(bb, (14.5, 30.6), 1.55, (6, 2.6)),
    }
    for kind in ("drop", "flat", "riser", "bullhorn"):
        width = 7 if kind in ("flat", "riser") else 8.3
        bars(parts.setdefault(f"bars_{kind}", Part()), kind, 17, 36.4, width, brakes=False)
    for style in ("spoked", "deep", "mag", "disc"):
        w = parts.setdefault(f"wheels_{style}", Part())
        wheel(w, *rear, 14.4, style)
        wheel(w, *front, 14.4, "mag" if style == "disc" else style)
    return parts


def mountain():
    base, rear, front, bb = Part(), (-20, 15), (26, 15), (-2, 13.4)
    seat, head, crown = (-7, 28), (15, 37), (17, 31.4)
    base.tube([p(bb), p(seat)], 1.05, "frame")
    base.tube([p((-6.4, 26)), p((15.2, 35.4))], 1.05, "frame")
    base.tube([p(bb), p((16.4, 32.6))], 1.8, "frame")
    base.tube([p(head), p(crown)], 1.6, "frame")
    stays(base, (-6, 25), rear, gap=2.9, r=0.65)
    stays(base, bb, rear, gap=2.9, r=0.65)
    # Suspension fork: shiny stanchions into dark lowers.
    base.box((15.9, -3.6, 30.4), (18.7, 3.6, 32), "dark")
    base.both([p((17.5, 31), 2.9), p((21.4, 24), 2.9)], 0.75, "metal")
    base.both([p((21, 24.7), 2.9), p(front, 2.9)], 1.05, "dark")
    base.tube([(21.8, -2.9, 23.4), (21.8, 2.9, 23.4)], 0.8, "dark")
    base.tube([p(seat), p((-9, 36))], 0.7, "hardware")
    saddle(base, -9, 36.8)
    stem(base, head, (17.4, 38.6))
    drivetrain(base, rear, bb, 3.4, 3, derailleur=((-1.6, -2.2), (1.1, -5), (1.8, -8.6)))
    parts = {
        "base": base,
        "glow": underglow(rear, bb, [bb, (16.4, 32.6)], 1.8, gap=2.9, stay=0.65),
        "logo": logo(bb, (16.4, 32.6), 1.8, (4.2, 2.6)),
    }
    for kind in ("flat", "riser"):
        bars(parts.setdefault(f"bars_{kind}", Part()), kind, 17.4, 38.6, 10.5)
    w = parts.setdefault("wheels_spoked", Part())
    wheel(w, *rear, 14.6, tire=1.7, knobs=True)
    wheel(w, *front, 14.6, tire=1.7, knobs=True)
    return parts


def commuter():
    base, rear, front, bb = Part(), (-20, 14.4), (22, 14.4), (-3, 11.4)
    seat, head, crown = (-9, 30), (12, 38), (15, 29.4)
    base.tube([p(bb), p(seat)], 1.0, "frame")
    base.tube(rounded([p((-5.6, 19.6)), p((3, 24.4)), p((13, 35.6))], 7), 0.95, "frame")  # step-through
    base.tube([p(bb), p((14.4, 31))], 1.5, "frame")
    base.tube([p(head), p(crown)], 1.4, "frame")
    stays(base, (-8.2, 28), rear)
    stays(base, bb, rear)
    fork(base, crown, front)
    mudguard(base, *rear, 15.4, (30, 185))
    mudguard(base, *front, 15.4, (55, 200))
    # Rear rack
    base.both([(-10, 1.2, 32), (-12, 2.4, 33), (-29, 2.4, 33)], 0.45, "hardware")
    for x in (-28.6, -23, -17):
        base.tube([(x, -2.4, 33), (x, 2.4, 33)], 0.45, "hardware")
    base.both([(-24, 2.4, 33), (-20, 2.4, 15)], 0.45, "hardware")
    base.box((-30.2, -1, 30.6), (-29.2, 1, 32.8), "accent")  # tail light
    base.tube([p(seat), p((-11, 38))], 0.65, "hardware")
    saddle(base, -11, 38.8, long=False)
    stem(base, head, (12.6, 42.4))
    # Basket: a woven tub with a solid lip
    z0, z1, rows = 32.6, 40.6, 6

    def wall(z):
        grow = (z - z0) / (z1 - z0)
        return 16.4 - grow * 0.6, 25.4 + grow * 1.8, 5 + grow * 1.2  # back, front, half width

    for row in range(rows):
        lo, hi = (z0 + (z1 - z0) * (row + k) / rows for k in range(2))
        (a0, a1, ah), (b0, b1, bh) = wall(lo), wall(hi)
        low = [Vector(c) for c in ((a0, -ah), (a1, -ah), (a1, ah), (a0, ah))]
        high = [Vector(c) for c in ((b0, -bh), (b1, -bh), (b1, bh), (b0, bh))]
        for side in range(4):
            inward = Vector(((0, 1), (-1, 0), (0, -1), (1, 0))[side]) * 0.5
            cells = 7
            for i in range(cells):
                edges = []
                for ring in (low, high):
                    a, b = (ring[side].lerp(ring[(side + 1) % 4], (i + k) / cells) for k in range(2))
                    edges.append([a, b, b + inward, a + inward])
                base.slab(edges[0], lo, edges[1], hi, "basket" if (row + i) % 2 else "weave")
    base.box((16.4, -5, z0 - 0.4), (25.4, 5, z0 + 0.3), "weave")
    x0, x1, h = wall(z1)
    for a, b in (((x0, -h), (x1, -h)), ((x1, -h), (x1, h)), ((x1, h), (x0, h)), ((x0, h), (x0, -h))):
        base.tube([(*a, z1), (*b, z1)], 0.6, "basket")
    base.both([(23, 2.4, 32.4), (22, 2.4, 15)], 0.4, "hardware")
    base.tube([p((26, 35)), p((28.4, 35))], 1.4, "bottle")  # headlight
    drivetrain(base, rear, bb, 4.2)
    base.tube([(-18, -2.6, 17.2), (-2, -2.6, 16.6)], 0.8, "frame")  # chain guard
    parts = {
        "base": base,
        "glow": underglow(rear, bb, [bb, (14.4, 31)], 1.5),
        "logo": logo(bb, (14.4, 31), 1.5, (5, 2.6)),
    }
    for kind in ("swept", "flat", "drop"):
        bars(parts.setdefault(f"bars_{kind}", Part()), kind, 12.6, 42.4)
    w = parts.setdefault("wheels_spoked", Part())
    wheel(w, *rear, 14.4, tire=1.1)
    wheel(w, *front, 14.4, tire=1.1)
    return parts


def bmx():
    base, rear, front, bb = Part(), (-15, 10.6), (21, 10.6), (0, 11.6)
    seat, head, crown = (-3, 22.4), (15, 28.4), (16.5, 22.7)
    base.tube([p(bb), p(seat)], 1.05, "frame")
    base.tube([p((-2.8, 21.2)), p((15.3, 27))], 1.1, "frame")
    base.tube([p(bb), p((16.1, 24.2))], 1.6, "frame")
    base.tube([p(head), p(crown)], 1.6, "frame")
    stays(base, (-2.6, 20), rear, gap=2.6, r=0.65)
    stays(base, bb, rear, gap=2.6, r=0.65)
    straight_fork(base, head, crown, front, "fork")
    base.tube([p(seat), p((-3.9, 25.8))], 0.75, "hardware")
    saddle(base, -4, 26.2, long=False, tilt=26)
    clamp = topload_stem(base, head, crown)
    # Pegs
    for x, z in (rear, front):
        base.both([(x, 3, z), (x, 7.4, z)], 1.0, "hardware")
    drivetrain(base, rear, bb, 3.2, 1.4, 6.4)
    parts = {
        "base": base,
        "glow": underglow(rear, bb, [bb, (16.1, 24.2)], 1.6, gap=2.6, stay=0.65),
        "logo": logo(bb, (16.1, 24.2), 1.6, (4, 2.6)),
    }
    bars(parts.setdefault("bars_bmx", Part()), "bmx", *clamp, mat="bars")
    for style in ("spoked", "mag"):
        w = parts.setdefault(f"wheels_{style}", Part())
        wheel(w, *rear, 10.6, style, tire=1.5)
        wheel(w, *front, 10.6, style, tire=1.5)
    return parts


def cargo():
    base, rear, front, bb = Part(), (-34, 13.4), (38, 10.4), (-18, 11.4)
    seat, head = (-23, 29), (-5, 34)
    base.tube([p(bb), p(seat)], 1.1, "frame")
    base.tube([p((-20.4, 19.6)), p((-4, 30))], 1.1, "frame")
    base.tube([p(head), p((-0.6, 10))], 1.5, "frame")
    stays(base, (-22, 26.6), rear, gap=2.4, r=0.65)
    stays(base, bb, rear, gap=2.4, r=0.65)
    # Low beam under the box, up to the front head tube
    base.tube(rounded([p(bb), p((-1, 8.6)), p((25, 8.6)), p((31, 25.6))], 3), 1.5, "frame")
    base.tube([p((30.4, 27)), p((32.6, 21.6))], 1.6, "frame")
    fork(base, (32.6, 21.8), front, gap=2.3, r=0.85)
    base.tube([(-1, 3, 7), (34, 3, 8)], 0.4, "metal")  # steering rod
    # Box: planks with a painted lip, wider at the top

    def outline(z, inset=0.0):
        grow = (z - 11) / 15
        x0, x1, half = 1 - grow * 0.6 + inset, 24.4 + grow * 3 - inset, 8 + grow * 2 - inset
        return [(x0, -half), (x1, -half), (x1, half), (x0, half)]

    for lo, hi in ((11, 15.4), (15.9, 20.3), (20.8, 25.4)):
        for side in range(4):
            edges = []
            for z in (lo, hi):
                outer, inner = outline(z), outline(z, 0.8)
                edges.append([outer[side], outer[(side + 1) % 4], inner[(side + 1) % 4], inner[side]])
            base.slab(edges[0], lo, edges[1], hi, "wood")
    base.slab(outline(11, 0.4), 11, outline(25, 0.4), 11.8, "wood")
    for z in (15.65, 20.55):  # dark gaps between the planks
        for side in range(4):
            a, b, c, d = outline(z, 0.3)[side], outline(z, 0.3)[(side + 1) % 4], outline(z, 0.6)[(side + 1) % 4], outline(z, 0.6)[side]
            base.slab([a, b, c, d], z - 0.35, None, z + 0.35, "dark")
    lip = outline(25.6, 0.4)
    for a, b in zip(lip, lip[1:] + lip[:1]):
        base.tube([(*a, 25.6), (*b, 25.6)], 0.85, "frame")
    base.box((4.4, -8, 18), (8, 8, 19), "accent")  # bench
    mudguard(base, *rear, 14.6, (30, 185))
    base.both([(-15, 2.6, 9.4), (-13, 3.4, 1)], 0.6, "hardware")  # stand
    base.tube([p(seat), p((-25, 38))], 0.75, "hardware")
    saddle(base, -25, 38.8, long=False)
    stem(base, head, (-5, 41))
    drivetrain(base, rear, bb, 4.2)
    # The box hides the beam, so the logo goes on the sides of the box.
    sign = Part()
    x0, x1, z0, z1 = 2.5, 23.5, 13.5, 23.5
    low, high = (-outline(z)[0][1] + 0.12 for z in (z0, z1))
    reach = (x1 - x0) / math.hypot(z1 - z0, high - low) / 2
    for side, left, right in ((-1, x0, x1), (1, x1, x0)):
        corners = [(left, side * low, z0), (right, side * low, z0), (right, side * high, z1), (left, side * high, z1)]
        sign.add(corners, [(0, 1, 2, 3)], "logo")
        sign.uvs += [(-reach, 0), (reach, 0), (reach, 1), (-reach, 1)]
    parts = {
        "base": base,
        "glow": underglow(rear, bb, [bb, (-1, 8.6), (25, 8.6)], 1.5, gap=2.4, stay=0.65),
        "logo": sign,
    }
    for kind in ("swept", "flat"):
        bars(parts.setdefault(f"bars_{kind}", Part()), kind, -5, 41)
    w = parts.setdefault("wheels_spoked", Part())
    wheel(w, *rear, 13.4, tire=1.3)
    wheel(w, *front, 10.4, tire=1.3)
    return parts


BIKES = {"road": road, "track": track, "mountain": mountain, "commuter": commuter, "bmx": bmx, "cargo": cargo}


# --- Output ------------------------------------------------------------------------------------


def material(name):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    srgb = [int(COLORS[name][i : i + 2], 16) / 255 for i in (1, 3, 5)]
    linear = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    shader = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (*linear, 1)
    shader.inputs["Roughness"].default_value = 0.8
    return mat


def add_object(name, part):
    names = sorted({mat for _, mat in part.faces})
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(part.verts, [], [face for face, _ in part.faces])
    for n in names:
        mesh.materials.append(material(n))
    mesh.polygons.foreach_set("material_index", [names.index(mat) for _, mat in part.faces])
    if part.uvs:
        layer = mesh.uv_layers.new(name="uv")
        for corner, uv in zip(layer.data, part.uvs):
            corner.uv = uv
    else:
        # Point every face outward. This only works on closed shapes, so logos do it themselves.
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
    # Keep edges sharper than a tube's crisp.
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=math.radians(50))
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    for i, mark in enumerate(part.marks):
        empty = bpy.data.objects.new(f"{name}_{i}", None)
        empty.location = p(mark)
        bpy.context.scene.collection.objects.link(empty)
    return obj


def render(objects, path, size, pixelated=False, view=(0.48, -1, 0.31)):
    scene = bpy.context.scene
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.type = "ORTHO"
    direction = Vector(view).normalized()
    camera.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
    scene.collection.objects.link(camera)
    scene.camera = camera
    scene.render.resolution_x, scene.render.resolution_y = size
    # Fill the picture with whatever is in it.
    turn = camera.rotation_euler.to_matrix().transposed()
    points = [turn @ v.co for o in objects for v in o.data.vertices]
    lo, hi = ([f(q[i] for q in points) for i in range(3)] for f in (min, max))
    camera.data.ortho_scale = 1.04 * max(hi[0] - lo[0], (hi[1] - lo[1]) * size[0] / size[1])
    center = Vector([(lo[i] + hi[i]) / 2 for i in range(2)] + [hi[2] + 50])
    camera.location = turn.transposed() @ center
    camera.data.clip_end = 500

    lamps = []
    for strength, angle in ((2.1, (35, 20, 20)), (0.8, (70, 0, -50))):
        lamp = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
        lamp.data.energy = strength
        lamp.rotation_euler = [math.radians(a) for a in angle]
        scene.collection.objects.link(lamp)
        lamps.append(lamp)
    scene.world = scene.world or bpy.data.worlds.new("world")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.75, 0.8, 1, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.45

    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 128 if pixelated else 24
    # One ray down the middle of each pixel, so edges come out as hard steps.
    scene.cycles.pixel_filter_type = "GAUSSIAN"
    scene.cycles.filter_width = 0.01 if pixelated else 1.5
    scene.cycles.use_denoising = False
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "Standard"
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    for obj in [camera, *lamps]:
        bpy.data.objects.remove(obj)


def build(name, out, sheet=None):
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj)
    objects = {part: add_object(part, drawn) for part, drawn in BIKES[name]().items()}

    out.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(out / f"{name}.glb"),
        export_format="GLB",
        export_animations=False,
        export_skins=False,
        export_morph=False,
    )

    groups = {k: [o for o in objects if o.startswith(k)] for k in ("bars_", "wheels_")}

    def show(bars, wheels):
        shown = {"base", bars, wheels}
        for part, obj in objects.items():
            obj.hide_render = part not in shown
        return [objects[part] for part in shown]

    # The first option of each is the default.
    render(show(groups["bars_"][0], groups["wheels_"][0]), out / f"{name}.png", (72, 48), pixelated=True)
    if sheet:
        sheet.mkdir(parents=True, exist_ok=True)
        for i in range(max(len(g) for g in groups.values())):
            pick = [g[min(i, len(g) - 1)] for g in groups.values()]
            render(show(*pick), sheet / f"{name}-{i}.png", (720, 480))
    print(f"{name}: {sum(len(o.data.polygons) for o in objects.values())} faces")


def main():
    parser = argparse.ArgumentParser(prog="bikes.py")
    parser.add_argument("--only", choices=BIKES, help="build one bike")
    parser.add_argument("--sheet", type=Path, help="also render larger previews of the options into this folder")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
    for name in [args.only] if args.only else BIKES:
        build(name, OUT, args.sheet)


main()
