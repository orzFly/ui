"""OpenMono, subset so that every symbol is one cell wide and every character draws as typed.

- NWID's single-cell forms go into the cmap: the library's cell model (lib/cell-width.ts) counts
  → … ● ⌘ as one cell, canvas measuring ignores font-feature-settings, and pierre sets its own
  features in its shadow DOM, so only the cmap reaches every renderer.
- No ligatures: monospace here shows what a reader copies and compares, and `!==` drawn as ≢ is
  not what they typed.
- A reverse-slashed zero, as Atkinson Hyperlegible Next's leans, so a version in either face reads
  the same and neither zero looks like Ø. The features that bring the other zeros back are dropped
  with the rest.
"""

import math
import os
import zipfile

from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.reverseContourPen import ReverseContourPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen

from common import FONTS, SOURCES, css_rule, cut, fetch, format_range, kb, load, parse_range, save_woff2, to_bytes, write_css

FAMILY = "OpenMono"
FEATURES = ["ccmp", "locl", "mark", "mkmk", "cv02", "cv03", "cv04", "frac", "numr", "dnom", "lnum"]
ZEROS = ("zero", "uni2070", "uni2080")
# fontsource's order, latin last: where two ranges share a codepoint, the face declared last wins.
FONTSOURCE = ["cyrillic-ext", "cyrillic", "greek-ext", "greek", "vietnamese", "latin-ext", "latin"]


def lookups(font, tag):
    gsub = font["GSUB"].table
    for record in gsub.FeatureList.FeatureRecord:
        if record.FeatureTag != tag:
            continue
        for index in record.Feature.LookupListIndex:
            lookup = gsub.LookupList.Lookup[index]
            for table in lookup.SubTable:
                kind = lookup.LookupType
                if kind == 7:
                    kind, table = table.ExtensionLookupType, table.ExtSubTable
                yield kind, table


def single_subs(font, tag):
    out = {}
    for kind, table in lookups(font, tag):
        if kind == 1:
            out.update(table.mapping)
    return out


def bake_single_cells(font):
    """NWID's forms in the cmap, and no character NWID leaves two cells wide (the long arrows
    ⟵ ⟶ ⟷, ⥈, ⬰): the cell model counts those as one too, so the system's face, which fits
    them in one, draws them instead."""
    narrow = single_subs(font, "NWID")
    hmtx = font["hmtx"]
    cell = hmtx["zero"][0]
    dropped = set()
    for table in font["cmap"].tables:
        if not table.isUnicode():
            continue
        for cp, glyph in list(table.cmap.items()):
            glyph = narrow.get(glyph, glyph)
            if hmtx[glyph][0] > cell:
                del table.cmap[cp]
                dropped.add(cp)
            else:
                table.cmap[cp] = glyph
    return dropped


def reverse_zeros(font):
    """Each cv01 zero (a slash up to the right) mirrored about its own ring, written over the
    default zero. An italic is unslanted first and slanted again after, so the ring keeps its lean
    and only the slash turns."""
    glyphs = font.getGlyphSet()
    glyf = font["glyf"]
    hmtx = font["hmtx"]
    t = math.tan(math.radians(-font["post"].italicAngle))
    slashed = single_subs(font, "cv01")
    for name in ZEROS:
        rec = DecomposingRecordingPen(glyphs)
        glyphs[slashed[name]].draw(rec)
        points = [p for _, args in rec.value for p in args if p is not None]
        upright = [x - y * t for x, y in points]
        c = (min(upright) + max(upright)) / 2
        # unslant, mirror about x = c, slant again: x' = -x + 2ty + 2c
        pen = TTGlyphPen(None)
        rec.replay(TransformPen(ReverseContourPen(pen), (-1, 0, 2 * t, 1, 2 * c, 0)))
        glyph = pen.glyph()
        glyph.recalcBounds(glyf)
        glyf[name] = glyph
        hmtx[name] = (hmtx[name][0], glyph.xMin)


def build():
    src = SOURCES["openmono"]
    archive = zipfile.ZipFile(fetch(src["url"], src["sha256"]))
    fontsource = {name: parse_range(SOURCES["fontsourceRanges"][name]) for name in FONTSOURCE}
    taken = set().union(*fontsource.values())
    symbols = {name: parse_range(spec) - taken for name, spec in SOURCES["symbolRanges"].items()}
    out_dir = os.path.join(FONTS, "openmono")
    rules, sizes = [], {}
    for style, info in src["styles"].items():
        font = load(archive.read(info["file"]))
        dropped = bake_single_cells(font)
        reverse_zeros(font)
        data = to_bytes(font)
        cmap = set(font.getBestCmap())
        sizes[style] = 0
        # symbols first: they share no codepoint with fontsource's ranges, whose order matters
        for name, unicodes in [*symbols.items(), *fontsource.items()]:
            if not unicodes & cmap:
                continue
            file = f"OpenMono-{style}-{name}.woff2"
            size = save_woff2(cut(data, unicodes, FEATURES, name_ids=["*"]), os.path.join(out_dir, file))
            sizes[style] += size
            # A symbol range names only what the file draws, so a ✓ in a code block does not fetch
            # a file that lacks it; fontsource's ranges stay as Noto Sans Mono's were.
            spec = format_range(unicodes & cmap) if name in symbols else SOURCES["fontsourceRanges"][name]
            rules.append(css_rule(
                f"openmono-{name}-{info['weight']}-{info['style']}",
                FAMILY,
                f"./openmono/{file}",
                info["weight"],
                info["style"],
                spec,
            ))
            if name == "latin":
                left = " ".join(f"U+{cp:04X}" for cp in sorted(dropped))
                print(f"openmono {style} latin: {kb(size)}; left out, two cells wide: {left}")
    write_css(
        os.path.join(FONTS, "openmono.css"),
        "/* Generated by `pnpm fonts` (scripts/fonts/openmono.py). Do not edit. */\n",
        rules,
    )
    total = sum(sizes.values())
    print("openmono per style:", ", ".join(f"{s} {kb(v)}" for s, v in sizes.items()), f"— all {kb(total)}")
    return archive.read(src["license"])
