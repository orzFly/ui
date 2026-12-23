"""Atkinson Hyperlegible Next UI: Atkinson Hyperlegible Next with the Latin it lacks, one variable
font per style, cut into latin, latin-ext and rare files.

Atkinson draws 116 of the 1,162 codepoints in fontsource's latin-ext range, so ĉ, ŋ or ə in a
sentence would come from another face at another size and weight. Each missing character in
Noto Sans's latin and latin-ext ranges is made, in this order of preference:

- from Atkinson's own parts: a base and marks it has, placed on its GPOS anchors with the offsets
  its own accented letters use, so the c in ĉ is the c beside it;
- from Atkinson's base and Noto Sans's mark, scaled and weight-matched, on the Atkinson anchor of
  the same class;
- as Noto Sans's whole glyph, scaled to Atkinson's x-height and drawn at the Noto weight whose
  stems, so scaled, are as thick as Atkinson's.

Neither face has arrows, which the library sets as text (shortcut hints, a rename's a → b), so
← ↑ → ↓ are drawn here to Atkinson's minus, and ↵ and ⏎ with them, which a shortcut hint sets
beside them and which each system's fallback face would otherwise draw at its own size and weight.

OpenMono, which sets inline code beside this face, writes its 3 with a flat top, and Atkinson has
no such 3, so a version number would read two ways in one sentence. The 3, ³ and ¾ are rebuilt
here as Ʒ is written, from Atkinson's own 7 (the bar and the diagonal), 5 (the bar's inset and the
shoulder) and its 3's lower bowl.
"""

import math
import os
import statistics
import unicodedata

from fontTools.cu2qu import curves_to_quadratic
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.varLib import instancer
from fontTools.varLib.hvar import add_HVAR
from fontTools.varLib.models import normalizeValue, piecewiseLinearMap

from common import FONTS, SOURCES, css_rule, cut, fail, format_range, google_font, kb, load, parse_range, save_woff2, to_bytes, write_css

FAMILY = "Atkinson Hyperlegible Next UI"
SLUG = "atkinson-hyperlegible-next-ui"
SIZE = 1.05
# Every hundred: with only three or four, a weight the library uses (500, 700) is off by up to 26
# units, as a Noto outline is interpolated between Noto weights that do not lie on a line.
SAMPLES = [200, 300, 400, 500, 600, 700, 800]
ARROWS = [0x2190, 0x2191, 0x2192, 0x2193, 0x21B5, 0x23CE]
CUTS = ["rare", "latin-ext", "latin"]


def decomposition(cp):
    """Full canonical decomposition, or None."""
    d = unicodedata.decomposition(chr(cp))
    if not d or d.startswith("<"):
        return None
    out = []
    for p in (int(x, 16) for x in d.split()):
        out += decomposition(p) or [p]
    return out


def user_to_norm(font, w):
    axis = next(a for a in font["fvar"].axes if a.axisTag == "wght")
    n = normalizeValue(w, (axis.minValue, axis.defaultValue, axis.maxValue))
    if "avar" in font and "wght" in font["avar"].segments:
        n = piecewiseLinearMap(n, font["avar"].segments["wght"])
    return n


def location(font, w):
    out = {"wght": w}
    if any(a.axisTag == "wdth" for a in font["fvar"].axes):
        out["wdth"] = 100
    return out


def h_stem(font, w):
    """The mean thickness of H's stems a third of the way up the cap height."""
    glyphs = font.getGlyphSet(location=location(font, w))
    rec = DecomposingRecordingPen(glyphs)
    glyphs[font.getBestCmap()[ord("H")]].draw(rec)
    y = font["OS/2"].sCapHeight / 3
    xs, pts = [], []
    for op, args in rec.value:
        if op == "moveTo":
            pts = [args[0]]
        elif op in ("lineTo", "qCurveTo", "curveTo"):
            pts += [p for p in args if p is not None]
        elif op == "closePath":
            pts.append(pts[0])
            for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
                if (y0 - y) * (y1 - y) < 0:
                    xs.append(x0 + (y - y0) * (x1 - x0) / (y1 - y0))
    xs.sort()
    widths = [b - a for a, b in zip(xs[::2], xs[1::2])]
    return sum(widths) / len(widths)


def matched_weight(src, scale, target):
    axis = next(a for a in src["fvar"].axes if a.axisTag == "wght")
    lo, hi = axis.minValue, axis.maxValue
    if h_stem(src, hi) * scale <= target:
        return hi
    for _ in range(30):
        mid = (lo + hi) / 2
        if h_stem(src, mid) * scale < target:
            lo = mid
        else:
            hi = mid
    return round((lo + hi) / 2, 1)


def anchors(static):
    """[(kind, {mark: (class, anchor)}, {(base, class): anchor})] for MarkBasePos and MarkMarkPos."""
    out = []
    for lookup in static["GPOS"].table.LookupList.Lookup:
        for st in lookup.SubTable:
            kind = lookup.LookupType
            if kind == 9:
                kind, st = st.ExtensionLookupType, st.ExtSubTable
            if kind not in (4, 6):
                continue
            cov, arr = (st.MarkCoverage, st.MarkArray) if kind == 4 else (st.Mark1Coverage, st.Mark1Array)
            marks = {g: (r.Class, (r.MarkAnchor.XCoordinate, r.MarkAnchor.YCoordinate)) for g, r in zip(cov.glyphs, arr.MarkRecord)}
            bases = {}
            records = zip(st.BaseCoverage.glyphs, st.BaseArray.BaseRecord) if kind == 4 else zip(st.Mark2Coverage.glyphs, st.Mark2Array.Mark2Record)
            for g, r in records:
                for c, a in enumerate(r.BaseAnchor if kind == 4 else r.Mark2Anchor):
                    if a is not None:
                        bases[(g, c)] = (a.XCoordinate, a.YCoordinate)
            out.append(("base" if kind == 4 else "mark", marks, bases))
    return out


def base_anchor(lookups, kind, base, ref_mark):
    """Where ref_mark's class attaches on base (a glyph, or a mark for kind 'mark')."""
    for k, m, b in lookups:
        if k == kind and ref_mark in m and (base, m[ref_mark][0]) in b:
            return b[(base, m[ref_mark][0])]
    return None


def mark_anchor(lookups, mark):
    for k, m, _ in lookups:
        if k == "base" and mark in m:
            return m[mark][1]
    return None


def bounds(font, name):
    g = font["glyf"][name]
    g.recalcBounds(font["glyf"])
    return getattr(g, "yMin", 0), getattr(g, "yMax", 0)


def contours_of(static, name):
    """A glyph's contours as [(x, y, on_curve)]."""
    glyf = static["glyf"]
    coords, ends, flags = glyf[name].getCoordinates(glyf)
    out, start = [], 0
    for end in ends:
        out.append([(coords[i][0], coords[i][1], bool(flags[i] & 1)) for i in range(start, end + 1)])
        start = end + 1
    return out


def slanted(points, tan):
    return [(x + y * tan, y, on) for x, y, on in points]


def contour_glyph(contours):
    pen = TTGlyphPen(None)
    for points in contours:
        first = next(i for i, p in enumerate(points) if p[2])
        points = points[first:] + points[:first]
        pen.moveTo((round(points[0][0]), round(points[0][1])))
        offs = []
        for x, y, on in points[1:] + points[:1]:
            if not on:
                offs.append((round(x), round(y)))
            elif offs:
                pen.qCurveTo(*offs, (round(x), round(y)))
                offs = []
            else:
                pen.lineTo((round(x), round(y)))
        if offs:
            pen.qCurveTo(*offs, (round(points[0][0]), round(points[0][1])))
        pen.closePath()
    return pen.glyph()


def sample_spline(points, n=24):
    """Points along a TrueType quadratic run [on, off..., on], n to each of its segments."""
    offs = [p[:2] for p in points[1:-1]]
    if not offs:
        a, c = points[0][:2], points[-1][:2]
        offs = [((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)]
    segments, start = [], points[0][:2]
    for i, off in enumerate(offs):
        end = points[-1][:2] if i == len(offs) - 1 else ((off[0] + offs[i + 1][0]) / 2, (off[1] + offs[i + 1][1]) / 2)
        segments.append((start, off, end))
        start = end
    out = [points[0][:2]]
    for a, b, c in segments:
        for j in range(1, n + 1):
            u = j / n
            out.append(((1 - u) ** 2 * a[0] + 2 * (1 - u) * u * b[0] + u * u * c[0],
                        (1 - u) ** 2 * a[1] + 2 * (1 - u) * u * b[1] + u * u * c[1]))
    return out


def fit_cubic(poly, t0, t1):
    """A cubic from poly[0] to poly[-1] leaving along t0 and arriving along t1 (unit vectors, t1
    pointing back from the end), its two handle lengths fitted to poly by least squares on
    chord-length parameters: one step of Schneider's fit."""
    p0, p3 = poly[0], poly[-1]
    d = [0.0]
    for (xa, ya), (xb, yb) in zip(poly, poly[1:]):
        d.append(d[-1] + math.hypot(xb - xa, yb - ya))
    c11 = c12 = c22 = x1 = x2 = 0.0
    for (px, py), s in zip(poly, d):
        u = s / d[-1]
        b1, b2 = 3 * (1 - u) ** 2 * u, 3 * (1 - u) * u * u
        a1 = (t0[0] * b1, t0[1] * b1)
        a2 = (t1[0] * b2, t1[1] * b2)
        tx = px - (p0[0] * ((1 - u) ** 3 + b1) + p3[0] * (b2 + u ** 3))
        ty = py - (p0[1] * ((1 - u) ** 3 + b1) + p3[1] * (b2 + u ** 3))
        c11 += a1[0] * a1[0] + a1[1] * a1[1]
        c12 += a1[0] * a2[0] + a1[1] * a2[1]
        c22 += a2[0] * a2[0] + a2[1] * a2[1]
        x1 += a1[0] * tx + a1[1] * ty
        x2 += a2[0] * tx + a2[1] * ty
    det = c11 * c22 - c12 * c12
    l1 = (x1 * c22 - x2 * c12) / det
    l2 = (c11 * x2 - c12 * x1) / det
    return (p0, (p0[0] + t0[0] * l1, p0[1] + t0[1] * l1), (p3[0] + t1[0] * l2, p3[1] + t1[1] * l2), p3)


def distance_to_line(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    return abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / math.hypot(dx, dy)


class ThreeParts:
    """What a flat-topped 3 is built from, read off Atkinson's own 7 and 5 at one weight, upright."""

    def __init__(self, static, tan):
        cmap = static.getBestCmap()
        self.cap = static["OS/2"].sCapHeight
        seven = slanted(contours_of(static, cmap[0x37])[0], -tan)
        if len(seven) != 7:
            fail(f"Atkinson's 7 has {len(seven)} points, not the 7 its bar and diagonal are read from")
        # From the stem's bottom left: under the bar's right end, under its left end, its top
        # left, its top right, the right end's foot, the stem's bottom right.
        self.bar = seven[3][1] - seven[2][1]
        self.diagonal = (distance_to_line(seven[5], seven[0], seven[1]) + distance_to_line(seven[6], seven[0], seven[1])) / 2
        five = slanted(contours_of(static, cmap[0x35])[0], -tan)
        bar_right = max(x for x, y, on in five if on and y >= self.cap - 1)
        bowl_right = max(x for x, y, on in five if y < self.cap * 0.6)
        self.inset = bowl_right - bar_right
        # The 5's bowl from its top to its right extreme: a straight stroke running into a round
        # bowl, as the 3's diagonal now does. [on, off..., on]
        right = max((i for i, (x, y, on) in enumerate(five) if on and y < self.cap * 0.5), key=lambda i: five[i][0])
        top = max(i for i in range(right) if five[i][2])
        self.shoulder = five[top: right + 1]


def three_landmarks(c):
    """Indices in an upright 3's contour: the waist's left end (its bottom and top corners) and
    the lower bowl's outer right extreme."""
    ys = [y for _, y, _ in c]
    lo, hi = min(ys), max(ys)
    h = hi - lo
    band = [i for i, (x, y, on) in enumerate(c) if on and lo + 0.35 * h < y < lo + 0.65 * h]
    bottom, top = sorted(sorted(band, key=lambda i: c[i][0])[:2], key=lambda i: c[i][1])
    if top != bottom + 1:
        fail("the 3's waist does not end on the left in an upright cut")
    # The notch on the right where the two bowls meet; the lower bowl's right extreme follows it.
    notch = min((i for i in band if i > top + 3 and c[i][0] > c[bottom][0] + 0.1 * h), key=lambda i: c[i][0])
    right = max((i for i in range(notch, len(c)) if c[i][2]), key=lambda i: c[i][0])
    return bottom, top, right


def lower_bowl_stroke(c):
    """The lower bowl's thickness at its bottom: its outer bottom to its inner bottom."""
    bottom, _, _ = three_landmarks(c)
    inner = min(y for _, y, on in c[bottom // 3: bottom] if on)
    return inner - min(y for _, y, _ in c)


def flat_three(c, parts, cap, scale, stroke, heavy):
    """An upright 3's contour with its top written as Ʒ's: a bar along `cap`, a diagonal from its
    right end down to the waist's left end, the lower bowl kept. `scale` is the glyph's size and
    `stroke` its strokes' thickness to the full 3's; `heavy` runs from 0 at 400 to 1 at 800.

    Returns the points up to the bowl's new outer top, that top as one cubic, and the points
    after it, so the cubics of every weight can be made quadratic together."""
    bottom, top, right = three_landmarks(c)
    r = c[right]
    bar_bottom = cap - parts.bar * stroke
    # The lower terminal's outer edge, so the 3's left side reads as one line.
    left = min(x for x, y, on in c[:bottom] if on)
    bar_right = r[0] - parts.inset * scale
    # Of the waist's upright cut, a part 0.4 of its stroke tall is kept; the diagonal landing on
    # its top corner left a beak at 200 and a spur at 800.
    cut_x = c[bottom][0]
    cut_top = c[bottom][1] + 0.4 * (c[top][1] - c[bottom][1])
    # The 7's diagonal stands alone, this one runs into a bowl: thinned towards 800, so the notch
    # between them stays open.
    thickness = parts.diagonal * stroke * (1 - 0.1 * heavy)
    a, b = bar_right - cut_x, bar_bottom - cut_top
    # The diagonal's lower edge leaves the bar's bottom right corner, its upper edge passes over
    # the cut's top, `thickness` apart.
    angle = math.atan2(b, a) + math.asin(thickness / math.hypot(a, b))
    upper_x = cut_x + (bar_bottom - cut_top) / math.tan(angle)
    # The bowl's outer top: the 5's shoulder scaled to run from the waist's top to the 3's right
    # extreme, level to its left, where a steep diagonal may meet it first.
    sh = parts.shoulder
    s5 = (c[top][1] - r[1]) / (sh[0][1] - sh[-1][1])
    mapped = [(r[0] - (sh[-1][0] - x) * s5, r[1] + (y - sh[-1][1]) * s5, on) for x, y, on in sh]
    poly = [(mapped[0][0] - 400 * scale + j * 25 * scale, mapped[0][1]) for j in range(16)] + sample_spline(mapped)
    ux, uy = math.cos(angle), math.sin(angle)
    side = [(px - bar_right) * uy - (py - bar_bottom) * ux for px, py in poly]
    i = next(j for j in range(len(poly) - 1) if side[j] <= 0 < side[j + 1] or side[j] >= 0 > side[j + 1])
    f = side[i] / (side[i] - side[i + 1])
    meet = (poly[i][0] + (poly[i + 1][0] - poly[i][0]) * f, poly[i][1] + (poly[i + 1][1] - poly[i][1]) * f)
    leave = (poly[i + 1][0] - poly[i][0], poly[i + 1][1] - poly[i][1])
    # Arriving at the right extreme along the 3's own tangent there keeps an italic's bowl smooth.
    arrive = (c[right - 1][0] - r[0], c[right - 1][1] - r[1])
    cubic = fit_cubic([meet] + poly[i + 1:], unit(leave), unit(arrive))
    before = c[: bottom + 1] + [
        (cut_x, cut_top, True),
        (upper_x, bar_bottom, True),
        (left, bar_bottom, True),
        (left, cap, True),
        (bar_right, cap, True),
        (bar_right, bar_bottom, True),
    ]
    return before, cubic, c[right:]


def unit(v):
    n = math.hypot(*v)
    return v[0] / n, v[1] / n


def arrow_points(length, t, head):
    """→ with its tail at x=0 on y=0, clockwise: a shaft and arms at 45°, all t thick, the arms'
    tips head × length + t/2 + t√½ off the axis."""
    r = math.sqrt(0.5)
    arm = (head * length + t / 2) / r + t
    A = (length, 0)
    B = (A[0] - arm * r, arm * r)
    C = (B[0] - t * r, B[1] - t * r)
    s = (C[1] - t / 2) / r
    D = (C[0] + s * r, t / 2)
    return [(B[0], -B[1]), (C[0], -C[1]), (D[0], -D[1]), (0, -t / 2), (0, t / 2), D, C, B, A]


def turned_up(left, tail, t, top):
    """← (clockwise, tip first) with its tail at x=`tail` turned up to `top` in a stroke as thick
    as the shaft: ↵."""
    i = next(i for i, (x, y) in enumerate(left) if x == tail and y > left[0][1])
    x, y = left[i]
    return left[:i] + [(x - t, y), (x - t, top), (x, top)] + left[i + 1:]


def hollow_return_points(length, rise, e, shaft, half):
    """⏎ with its tip at (0, 0), as two contours e apart: the outline of a ↵ whose shaft is
    `shaft` wide and head 2 × `half` tall, turning up at x=length to `rise`. The head's back
    corners are cut, as an outline drawn round a 45° corner ends in a spur."""
    outer = [
        (0, 0),
        (half, -half),
        (half, -shaft / 2),
        (length, -shaft / 2),
        (length, rise),
        (length - shaft, rise),
        (length - shaft, shaft / 2),
        (half, shaft / 2),
        (half, half),
    ]
    inner = offset_polygon(outer, e)
    b = 0.9 * e
    r = math.sqrt(0.5)
    cut = [outer[0], (half - b * r, -half + b * r), (half, -half + b), *outer[2:8], (half, half - b), (half - b * r, half - b * r)]
    return clockwise(cut), counter_clockwise(inner)


def offset_polygon(poly, d):
    """Each edge of a counter-clockwise polygon moved d inwards, its corners met again."""
    n = len(poly)
    lines = []
    for i in range(n):
        (x0, y0), (x1, y1) = poly[i], poly[(i + 1) % n]
        nx, ny = unit((-(y1 - y0), x1 - x0))
        lines.append(((x0 + nx * d, y0 + ny * d), (x1 + nx * d, y1 + ny * d)))
    return [intersection(*lines[i - 1], *lines[i]) for i in range(n)]


def intersection(p1, p2, p3, p4):
    """Where the line through p1 and p2 meets the line through p3 and p4."""
    (x1, y1), (x2, y2), (x3, y3), (x4, y4) = p1, p2, p3, p4
    den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4)
    a = x1 * y2 - y1 * x2
    b = x3 * y4 - y3 * x4
    return (a * (x3 - x4) - (x1 - x2) * b) / den, (a * (y3 - y4) - (y1 - y2) * b) / den


def area(points):
    return sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(points, points[1:] + points[:1])) / 2


def clockwise(points):
    return points if area(points) < 0 else points[::-1]


def counter_clockwise(points):
    return points if area(points) > 0 else points[::-1]


def polygon_glyph(contours):
    pen = TTGlyphPen(None)
    for points in contours:
        pen.moveTo((round(points[0][0]), round(points[0][1])))
        for x, y in points[1:]:
            pen.lineTo((round(x), round(y)))
        pen.closePath()
    return pen.glyph()


class Source:
    """A variable font read at the weights that stand for Atkinson's sampled weights."""

    def __init__(self, data, weights, scale):
        self.font = load(data)
        self.cmap = dict(self.font.getBestCmap())
        self.weights = weights
        self.scale = scale
        self.statics = {w: instancer.instantiateVariableFont(load(data), location(self.font, sw)) for w, sw in weights.items()}
        self.lookups = {w: anchors(s) for w, s in self.statics.items()}
        gdef = self.font["GDEF"].table
        self.classes = gdef.GlyphClassDef.classDefs if gdef.GlyphClassDef else {}

    def outline(self, name, w, pen):
        s = self.scale
        glyphs = self.statics[w].getGlyphSet()
        rec = DecomposingRecordingPen(glyphs)
        glyphs[name].draw(rec)
        rec.replay(TransformPen(pen, (s, 0, 0, s, 0, 0)))
        return round(glyphs[name].width * s)

    def anchor(self, mark, w):
        a = mark_anchor(self.lookups[w], mark)
        return None if a is None else (a[0] * self.scale, a[1] * self.scale)


class Merge:
    def __init__(self, style, ranges):
        self.style = style
        self.ranges = ranges
        conf = SOURCES["atkinson"]
        self.atk = Source(read(conf[style]), {w: w for w in SAMPLES}, 1)
        self.font = self.atk.font
        self.order = self.font.getGlyphOrder()
        self.names = set(self.order)
        noto = read(conf["notoNormal" if style == "normal" else "notoItalic"])
        ref = load(noto)
        scale = self.font["OS/2"].sxHeight / ref["OS/2"].sxHeight
        weights = {w: matched_weight(ref, scale, h_stem(self.font, w)) for w in SAMPLES}
        self.noto = Source(noto, weights, scale)
        self.learn()
        self.noto_marks = {}
        self.report = {"atkinson": [], "hybrid": [], "noto": [], "arrows": [], "replaced": []}

    def learn(self):
        """How Atkinson's own accented letters pick their parts, and how far they move a mark off its anchor."""
        atk = self.atk
        glyf = self.font["glyf"]
        self.base_for, self.mark_for, nudges = {}, {}, {}
        for cp, name in atk.cmap.items():
            parts = decomposition(cp)
            g = glyf[name]
            if not parts or len(parts) != 2 or not g.isComposite() or len(g.components) != 2:
                continue
            b, m = parts
            if b not in atk.cmap or m not in atk.cmap:
                continue
            upper = chr(b).isupper()
            cb, cm = g.components
            self.base_for[(atk.cmap[b], self.top(atk.cmap[m]))] = cb.glyphName
            seen = self.mark_for.setdefault((atk.cmap[m], upper), {})
            seen[cm.glyphName] = seen.get(cm.glyphName, 0) + 1
            for w, s in atk.statics.items():
                sb, sm = s["glyf"][name].components
                ba = base_anchor(atk.lookups[w], "base", sb.glyphName, sm.glyphName)
                ma = mark_anchor(atk.lookups[w], sm.glyphName)
                if ba and ma:
                    nudges.setdefault((cm.glyphName, upper, w), []).append(
                        (sm.x - sb.x - (ba[0] - ma[0]), sm.y - sb.y - (ba[1] - ma[1])))
        self.nudge = {k: (round(statistics.median(x for x, _ in v)), round(statistics.median(y for _, y in v)))
                      for k, v in nudges.items()}

    def top(self, mark):
        return bounds(self.font, mark)[0] >= 0

    def plan(self, cp):
        """The base and marks of cp: Atkinson's, or Atkinson's base with Noto's marks; None for a whole Noto glyph."""
        parts = decomposition(cp)
        atk, noto = self.atk, self.noto
        if not parts or parts[0] not in atk.cmap:
            return None
        base_cp, marks = parts[0], parts[1:]
        upper = chr(base_cp).isupper()
        noto_marks = []
        if any(m not in atk.cmap for m in marks):
            g = noto.font["glyf"][noto.cmap[cp]]
            if not g.isComposite():
                return None
            noto_marks = [c.glyphName for c in g.components if noto.classes.get(c.glyphName) == 3]
            if len(noto_marks) != len(marks):
                return None
        out = []
        for i, m in enumerate(marks):
            if m in atk.cmap:
                mark = atk.cmap[m]
                seen = self.mark_for.get((mark, upper))
                if seen:
                    mark = max(seen, key=seen.get)
                elif upper and f"{mark}.case" in self.names:
                    mark = f"{mark}.case"
                out.append(("atk", mark, self.top(mark)))
            else:
                mark = noto_marks[i]
                ref = self.ref_mark(mark)
                if ref is None:
                    return None
                out.append(("noto", mark, self.top(ref), ref))
        base = atk.cmap[base_cp]
        top_first = out[0][2]
        base = self.base_for.get((base, top_first), base)
        if top_first and chr(base_cp) in "ij" and base == atk.cmap[base_cp]:
            base = atk.cmap.get(0x131 if chr(base_cp) == "i" else 0x237, base)
        return {"base": base, "marks": out, "upper": upper}

    def ref_mark(self, mark):
        """An Atkinson mark in the same anchor class as a Noto mark, matched through a mark both faces have."""
        noto = self.noto
        lookups = noto.lookups[400]
        cls = next(((m[mark][0], id(m)) for k, m, _ in lookups if k == "base" and mark in m), None)
        if cls is None:
            return None
        rev = {g: c for c, g in noto.cmap.items()}
        for k, m, _ in lookups:
            if k == "base" and id(m) == cls[1]:
                for g, (c, _) in m.items():
                    if c == cls[0] and g in rev and rev[g] in self.atk.cmap:
                        return self.atk.cmap[rev[g]]
        return None

    def composite(self, plan, w):
        """[(glyph, (x, y))] and advance at weight w, or None when an anchor is missing."""
        atk = self.atk
        lk = atk.lookups[w]
        comps = [(plan["base"], (0, 0))]
        placed = []  # (top, glyph, x, y) of the marks set so far
        for entry in plan["marks"]:
            src, mark, top = entry[0], entry[1], entry[2]
            prev = next((p for p in reversed(placed) if p[0] == top), None)
            if src == "atk":
                ma = mark_anchor(lk, mark)
                if prev is None:
                    ba = base_anchor(lk, "base", plan["base"], mark)
                    if ba is None or ma is None:
                        return None
                    nx, ny = self.nudge.get((mark, plan["upper"], w), (0, 0))
                    x, y = ba[0] - ma[0] + nx, ba[1] - ma[1] + ny
                else:
                    a2 = base_anchor(lk, "mark", prev[1], mark)
                    m1 = next((m[mark][1] for k, m, _ in lk if k == "mark" and mark in m), None)
                    if a2 is None or m1 is None or prev[1].endswith(".noto"):
                        return None
                    x, y = prev[2] + a2[0] - m1[0], prev[3] + a2[1] - m1[1]
                name = mark
            else:
                if prev is not None:
                    return None
                ba = base_anchor(lk, "base", plan["base"], entry[3])
                ma = self.noto.anchor(mark, w)
                if ba is None or ma is None:
                    return None
                x, y = ba[0] - ma[0], ba[1] - ma[1]
                name = self.noto_mark(mark)
            x, y = round(x), round(y)
            comps.append((name, (x, y)))
            placed.append((top, name, x, y))
        return comps, atk.statics[w]["hmtx"][plan["base"]][0]

    def noto_mark(self, mark):
        if mark not in self.noto_marks:
            name = f"{mark}.noto"
            drawings = {}
            for w in SAMPLES:
                pen = TTGlyphPen(None)
                self.noto.outline(mark, w, pen)
                drawings[w] = (pen.glyph(), 0)
            self.add_simple(name, drawings, None, True)
            self.noto_marks[mark] = name
        return self.noto_marks[mark]

    def whole(self, cp, w):
        pen = TTGlyphPen(None)
        adv = self.noto.outline(self.noto.cmap[cp], w, pen)
        return pen.glyph(), adv

    def minus(self, w):
        """Atkinson's minus at weight w: its thickness, the height of its axis, its advance and its
        left sidebearing."""
        m = self.atk.statics[w]
        name = self.atk.cmap[0x2212]
        g = m["glyf"][name]
        g.recalcBounds(m["glyf"])
        adv, lsb = m["hmtx"][name]
        return g.yMax - g.yMin, (g.yMin + g.yMax) / 2, adv, lsb

    def arrow(self, cp, w):
        """An arrow as thick as Atkinson's minus at weight w: ↑ ↓ from the baseline to the cap
        height in the minus's advance; ← →, and ↵ with its tail turned up to the cap height, as
        long, centred on the minus, with one and a half of its sidebearings."""
        t, axis, madv, mlsb = self.minus(w)
        cap = length = self.font["OS/2"].sCapHeight
        side = round(1.5 * mlsb)
        # The head is 0.62 of the arrow's length at 400 and grows with the stroke, so a bold head
        # keeps the notch between its arms and the shaft, until its arms would pass the baseline.
        head = min(0.1696, (axis - t / 2 - t * math.sqrt(0.5)) / length)
        pts = arrow_points(length, t, head)
        if cp == 0x2192:
            pts = [(x + side, y + axis) for x, y in pts]
        elif cp in (0x2190, 0x21B5):
            pts = [(length - x + side, y + axis) for x, y in reversed(pts)]
            if cp == 0x21B5:
                pts = turned_up(pts, length + side, t, cap)
        else:
            up = [(-y, x) for x, y in pts]  # a quarter turn: tip at the top
            if cp == 0x2193:
                up = [(x, length - y) for x, y in reversed(up)]
            return polygon_glyph([[(x + madv / 2, y) for x, y in up]]), madv
        return polygon_glyph([pts]), round(length + 2 * side)

    def return_key(self, w):
        """⏎ as Unicode's chart and OpenMono draw it: a ↵ whose shaft is wide enough to be drawn
        in outline, its head a right-angled triangle, on ←'s axis and sidebearings."""
        t, axis, _, mlsb = self.minus(w)
        cap = self.font["OS/2"].sCapHeight
        side = round(1.5 * mlsb)
        # The edge thickens at half the minus's rate, and the hole is never narrower than the
        # edge, so at 700 and 13px the ⏎ still reads hollow.
        e400 = 0.75 * self.minus(400)[0]
        e = e400 + 0.5 * (0.75 * t - e400)
        shaft = 2 * e + max(e, e400)
        half = min(shaft / 2 + 2.9 * e, axis)
        length = max(cap, half + 2.2 * shaft)
        outer, inner = hollow_return_points(length, cap - axis, e, shaft, half)
        contours = [[(x + side, y + axis) for x, y in c] for c in (outer, inner)]
        return polygon_glyph(contours), round(length + 2 * side)

    def tents(self):
        """Each sampled weight's region on the normalized axis: from the sample before it to the one after."""
        norms = {w: user_to_norm(self.font, w) for w in SAMPLES}
        neg = sorted(n for n in norms.values() if n < 0)
        pos = sorted(n for n in norms.values() if n > 0)
        t = {}
        for i, n in enumerate(neg):
            t[n] = (neg[i - 1] if i else -1.0, n, neg[i + 1] if i + 1 < len(neg) else 0.0)
        for i, n in enumerate(pos):
            t[n] = (pos[i - 1] if i else 0.0, n, pos[i + 1] if i + 1 < len(pos) else 1.0)
        return {w: t[n] for w, n in norms.items() if n}

    def register(self, name, glyph, advance, cp, mark):
        self.order.append(name)
        self.names.add(name)
        self.font.setGlyphOrder(self.order)
        glyf = self.font["glyf"]
        glyf.glyphOrder = self.order
        glyf[name] = glyph
        glyph.recalcBounds(glyf)
        self.font["hmtx"][name] = (advance, getattr(glyph, "xMin", 0))
        if cp is not None:
            for table in self.font["cmap"].tables:
                if table.format in (4, 12) and table.isUnicode() and (table.format == 12 or cp <= 0xFFFF):
                    table.cmap[cp] = name
        gdef = self.font["GDEF"].table
        if gdef.GlyphClassDef:
            gdef.GlyphClassDef.classDefs[name] = 3 if mark else 1

    def variations(self, name, coords, composite, ends):
        base = coords[400]
        tvs = []
        for w, tent in self.tents().items():
            delta = [(x1 - x0, y1 - y0) for (x0, y0), (x1, y1) in zip(base, coords[w])]
            if not any(x or y for x, y in delta):
                continue
            tv = TupleVariation({"wght": tent}, delta)
            if not composite:
                tv.optimize(base, ends, tolerance=0.5)
            tvs.append(tv)
        self.font["gvar"].variations[name] = tvs

    def add_simple(self, name, drawings, cp, mark):
        self.check_points(name, drawings)
        glyph, adv = drawings[400]
        self.register(name, glyph, adv, cp, mark)
        self.simple_variations(name, drawings)

    def replace_simple(self, name, drawings):
        """Redraws one of Atkinson's simple glyphs where it stands in the glyph order, cmap and GDEF."""
        self.check_points(name, drawings)
        glyph, adv = drawings[400]
        glyf = self.font["glyf"]
        glyf[name] = glyph
        glyph.recalcBounds(glyf)
        self.font["hmtx"][name] = (adv, glyph.xMin)
        self.simple_variations(name, drawings)
        self.report["replaced"].append(name)

    def check_points(self, name, drawings):
        shapes = {(tuple(g.endPtsOfContours), tuple(f & 1 for f in g.flags)) if g.numberOfContours else ()
                  for g, _ in drawings.values()}
        if len(shapes) != 1:
            fail(f"{self.style} {name}: the outline's points differ between weights")

    def simple_variations(self, name, drawings):
        glyph = drawings[400][0]
        # the four phantom points carry the advance's change across weights, which HVAR then reads
        coords = {w: list(g.coordinates) + [(0, 0), (a, 0), (0, 0), (0, 0)] for w, (g, a) in drawings.items()}
        self.variations(name, coords, False, list(glyph.endPtsOfContours) if glyph.numberOfContours else [])

    def flat_threes(self):
        """The 3, ³ and ¾ with the 3 written as Ʒ, at every sampled weight; ¾ keeps its slash and 4,
        and three.tf, the tabular 3, is a reference to three."""
        tan = math.tan(math.radians(-self.font["post"].italicAngle))
        for name in ("three", "uni00B3", "threequarters"):
            drawn = {}
            for w, static in self.atk.statics.items():
                parts = ThreeParts(static, tan)
                full = slanted(contours_of(static, "three")[0], -tan)
                full_lo, full_hi = min(y for _, y, _ in full), max(y for _, y, _ in full)
                contours = contours_of(static, name)
                # ¾'s other contours (the slash, the 4 and its counter) are all far shorter.
                at = max(range(len(contours)), key=lambda i: len(contours[i]))
                c = slanted(contours[at], -tan)
                lo, hi = min(y for _, y, _ in c), max(y for _, y, _ in c)
                scale = (hi - lo) / (full_hi - full_lo)
                stroke = lower_bowl_stroke(c) / lower_bowl_stroke(full)
                # The full 3's bar lies on the cap height, without the overshoot of the round top
                # it replaces; a smaller 3's sits as far below its own top.
                cap = parts.cap if name == "three" else hi - (full_hi - parts.cap) * scale
                drawn[w] = (contours, at, flat_three(c, parts, cap, scale, stroke, max(0, (w - 400) / 400)),
                            static["hmtx"][name][0])
            # Made quadratic together, the bowl's top has as many points at every weight.
            splines = curves_to_quadratic([d[2][1] for d in drawn.values()], [0.5] * len(drawn))
            drawings = {}
            for (w, (contours, at, (before, _, after), adv)), spline in zip(drawn.items(), splines):
                top = [(*spline[0], True)] + [(*p, False) for p in spline[1:-1]]
                contours = list(contours)
                contours[at] = slanted(before + top + after, tan)
                drawings[w] = (contour_glyph(contours), adv)
            self.replace_simple(name, drawings)

    def add_composite(self, name, layouts, cp):
        comps, adv = layouts[400]
        pen = TTGlyphPen(self.names)
        for g, (x, y) in comps:
            pen.addComponent(g, (1, 0, 0, 1, x, y))
        glyph = pen.glyph()
        self.register(name, glyph, adv, cp, False)
        coords = {w: [xy for _, xy in c] + [(0, 0), (a, 0), (0, 0), (0, 0)] for w, (c, a) in layouts.items()}
        self.variations(name, coords, True, [])

    def blanks(self):
        """The characters text holds but nothing draws: tab, line feed and carriage return as the
        space, NULL and every format character of the two ranges (ZWSP, ZWJ, the bidi controls,
        the BOM) as an empty glyph with no width, the soft hyphen as the hyphen. A browser
        looks each one up in the font stack like any character, and finding it in no Atkinson
        file, fetches Noto Sans's latin file, whose range starts at U+0000: WebKit for a line
        break in running text, Chromium for a soft hyphen or a ZWSP."""
        cmap = self.atk.cmap
        latin, latin_ext = self.ranges["latin"], self.ranges["latin-ext"]
        empty = "blank"
        self.register(empty, TTGlyphPen(None).glyph(), 0, None, False)
        self.font["gvar"].variations[empty] = []
        glyphs = {0x09: cmap[0x20], 0x0A: cmap[0x20], 0x0D: cmap[0x20], 0x00: empty, 0xAD: cmap[0x2D]}
        for cp in sorted(latin | latin_ext):
            if cp not in glyphs and cp not in cmap and unicodedata.category(chr(cp)) == "Cf":
                glyphs[cp] = empty
        for cp, name in glyphs.items():
            for table in self.font["cmap"].tables:
                if table.format in (4, 12) and table.isUnicode():
                    table.cmap[cp] = name
        self.report["blanks"] = sorted(glyphs)

    def rename(self):
        for rec in self.font["name"].names:
            text = rec.toUnicode()
            if rec.nameID == 0:
                text = f"{text} {SOURCES['atkinson']['notoCopyright']}"
            elif rec.nameID in (1, 4, 16):
                text = text.replace("Atkinson Hyperlegible Next", FAMILY)
            elif rec.nameID in (3, 6, 25):
                text = text.replace("AtkinsonHyperlegibleNext", FAMILY.replace(" ", ""))
            rec.string = text

    def run(self):
        atk = self.atk
        latin, latin_ext = self.ranges["latin"], self.ranges["latin-ext"]
        wanted = sorted(c for c in latin | latin_ext
                        if c not in atk.cmap and c in self.noto.cmap
                        and unicodedata.category(chr(c)) not in ("Cc", "Cf"))
        self.flat_threes()
        for cp in wanted + ARROWS:
            name = f"uni{cp:04X}" if cp <= 0xFFFF else f"u{cp:05X}"
            if name in self.names:
                name += ".merged"
            mark = unicodedata.category(chr(cp)).startswith("M")
            if cp in ARROWS:
                drawings = {w: self.return_key(w) if cp == 0x23CE else self.arrow(cp, w) for w in SAMPLES}
                self.add_simple(name, drawings, cp, mark)
                self.report["arrows"].append(cp)
                continue
            plan = self.plan(cp)
            layouts = {w: self.composite(plan, w) for w in SAMPLES} if plan else None
            if layouts and all(layouts.values()):
                self.add_composite(name, layouts, cp)
                hybrid = any(m[0] != "atk" for m in plan["marks"])
                self.report["hybrid" if hybrid else "atkinson"].append(cp)
                continue
            self.add_simple(name, {w: self.whole(cp, w) for w in SAMPLES}, cp, mark)
            self.report["noto"].append(cp)
        self.blanks()
        add_HVAR(self.font)
        self.rename()
        return to_bytes(self.font)

    def cuts(self):
        """latin keeps Atkinson's own characters, the arrows and a few everyday Noto ones (µ, ′,
        spaces, hyphens), so a Latin page fetches one small file; latin-ext holds what is drawn
        from Atkinson's letters; rare holds Noto's glyphs, which a page rarely needs and which
        weigh the most, each carrying all seven weights."""
        latin, latin_ext = self.ranges["latin"], self.ranges["latin-ext"]
        noto = set(self.report["noto"])
        everyday = parse_range(SOURCES["atkinson"]["everyday"])
        # Atkinson's characters past both ranges (≤ ≥ ≠ ∞ ...), but not its few Greek letters:
        # Greek is Noto Sans's, so a Greek word is drawn by one face.
        extras = {c for c in self.atk.cmap if c not in latin and c not in latin_ext and not 0x370 <= c <= 0x3FF}
        first = (latin | extras | set(ARROWS)) - (noto - everyday)
        # What both of fontsource's ranges name (ı, Œ, †) goes in latin alone, but a combining
        # mark in both: a letter and the mark after it are shaped from one file.
        shared = {c for c in first if not unicodedata.category(chr(c)).startswith("M")}
        return {
            "latin": first,
            "latin-ext": latin_ext - noto - shared,
            "rare": noto - everyday,
        }


def read(path):
    with open(google_font(path), "rb") as fh:
        return fh.read()


def build():
    ranges = {name: parse_range(SOURCES["fontsourceRanges"][name]) for name in ("latin", "latin-ext")}
    out_dir = os.path.join(FONTS, SLUG)
    rules = {name: [] for name in CUTS}
    for style in ("normal", "italic"):
        merge = Merge(style, ranges)
        data = merge.run()
        counts = ", ".join(f"{k} {len(v)}" for k, v in merge.report.items())
        weights = ", ".join(f"{w}→{n}" for w, n in merge.noto.weights.items())
        print(f"atkinson {style}: {counts}; Noto weights {weights}")
        for name, unicodes in merge.cuts().items():
            font = cut(data, unicodes, ["*"], notdef_outline=True)
            file = f"{name}-{style}.woff2"
            size = save_woff2(font, os.path.join(out_dir, file))
            cmap = set(font.getBestCmap())
            print(f"  {name}: {len(cmap)} characters, {kb(size)}")
            rules[name].append(css_rule(
                f"{SLUG}-{name}-{style}",
                FAMILY,
                f"./{SLUG}/{file}",
                "200 800",
                style,
                format_range(cmap),
                extra=[f"size-adjust: {SIZE:.0%}"],
            ))
    write_css(
        os.path.join(FONTS, f"{SLUG}.css"),
        "/* Generated by `pnpm fonts` (scripts/fonts/atkinson.py). Do not edit. */\n",
        [rule for name in CUTS for rule in rules[name]],
    )
