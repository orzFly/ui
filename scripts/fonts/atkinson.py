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
← ↑ → ↓ are drawn here to Atkinson's minus.
"""

import os
import statistics
import unicodedata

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
# Every hundred: with only three or four, a weight the library uses (500, 700) is off by up to 26
# units, as a Noto outline is interpolated between Noto weights that do not lie on a line.
SAMPLES = [200, 300, 400, 500, 600, 700, 800]
ARROWS = [0x2190, 0x2191, 0x2192, 0x2193]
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
        self.report = {"atkinson": [], "hybrid": [], "noto": [], "arrows": []}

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

    def arrow(self, cp, w):
        """An arrow as thick as Atkinson's minus at weight w: ↑ ↓ from the baseline to the cap
        height in the minus's advance, ← → as long, centred on the minus, with one and a half of
        its sidebearings."""
        m = self.atk.statics[w]
        g = m["glyf"][self.atk.cmap[0x2212]]
        g.recalcBounds(m["glyf"])
        madv, mlsb = m["hmtx"][self.atk.cmap[0x2212]]
        t = g.yMax - g.yMin
        axis = (g.yMin + g.yMax) / 2
        length = self.font["OS/2"].sCapHeight
        r = 0.70710678
        # The head is half as tall as the arrow is long at the regular weight, and grows with the
        # stroke, so a bold head keeps the notch between its arms and the shaft.
        arm = (0.106 * length + t / 2) / r + t
        side = round(1.5 * mlsb)
        # → with its tail at x=0 on y=0, counter-clockwise, then reversed for TrueType
        A = (length, 0)
        B = (A[0] - arm * r, arm * r)
        C = (B[0] - t * r, B[1] - t * r)
        s_ = (C[1] - t / 2) / r
        D = (C[0] + s_ * r, t / 2)
        pts = [A, B, C, D, (0, t / 2), (0, -t / 2), (D[0], -D[1]), (C[0], -C[1]), (B[0], -B[1])]
        pts.reverse()
        if cp == 0x2192:
            pts = [(x + side, y + axis) for x, y in pts]
            adv = round(length + 2 * side)
        elif cp == 0x2190:
            pts = [(length - x + side, y + axis) for x, y in reversed(pts)]
            adv = round(length + 2 * side)
        else:
            up = [(-y, x) for x, y in pts]  # a quarter turn: tip at the top
            if cp == 0x2193:
                up = [(x, length - y) for x, y in reversed(up)]
            pts = [(x + madv / 2, y) for x, y in up]
            adv = madv
        pen = TTGlyphPen(None)
        pen.moveTo((round(pts[0][0]), round(pts[0][1])))
        for x, y in pts[1:]:
            pen.lineTo((round(x), round(y)))
        pen.closePath()
        return pen.glyph(), adv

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
        shapes = {(tuple(g.endPtsOfContours), tuple(f & 1 for f in g.flags)) if g.numberOfContours else ()
                  for g, _ in drawings.values()}
        if len(shapes) != 1:
            fail(f"{self.style} {name}: the outline's points differ between weights")
        glyph, adv = drawings[400]
        self.register(name, glyph, adv, cp, mark)
        # the four phantom points carry the advance's change across weights, which HVAR then reads
        coords = {w: list(g.coordinates) + [(0, 0), (a, 0), (0, 0), (0, 0)] for w, (g, a) in drawings.items()}
        self.variations(name, coords, False, list(glyph.endPtsOfContours) if glyph.numberOfContours else [])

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
        for cp in wanted + ARROWS:
            name = f"uni{cp:04X}" if cp <= 0xFFFF else f"u{cp:05X}"
            if name in self.names:
                name += ".merged"
            mark = unicodedata.category(chr(cp)).startswith("M")
            if cp in ARROWS:
                self.add_simple(name, {w: self.arrow(cp, w) for w in SAMPLES}, cp, mark)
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
                extra=["size-adjust: 105%"],
            ))
    write_css(
        os.path.join(FONTS, f"{SLUG}.css"),
        "/* Generated by `pnpm fonts` (scripts/fonts/atkinson.py). Do not edit. */\n",
        [rule for name in CUTS for rule in rules[name]],
    )
