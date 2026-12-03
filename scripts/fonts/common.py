"""What the font build's two faces share: the pinned inputs, unicode-ranges, woff2 and CSS."""

import hashlib
import io
import json
import os
import sys
import urllib.parse
import urllib.request

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../.."))
SOURCES = json.load(open(os.path.join(ROOT, "scripts/fonts/sources.json")))
CACHE = os.path.join(ROOT, "node_modules/.cache/orz-fonts")
FONTS = os.path.join(ROOT, "packages/ui/fonts")


def fail(message):
    sys.exit(f"fonts: {message}")


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def fetch(url, digest):
    """The file at url, kept in the cache under its sha256, which it must have."""
    path = os.path.join(CACHE, digest)
    if os.path.exists(path):
        if sha256(path) != digest:
            fail(f"{path} is not {url}: its sha256 is not {digest}; delete it to fetch it again")
        return path
    os.makedirs(CACHE, exist_ok=True)
    print(f"fetching {url}", file=sys.stderr)
    request = urllib.request.Request(url, headers={"User-Agent": "orz-fonts"})
    part = f"{path}.part"
    with urllib.request.urlopen(request) as response, open(part, "wb") as out:
        while chunk := response.read(1 << 20):
            out.write(chunk)
    got = sha256(part)
    if got != digest:
        os.remove(part)
        fail(f"{url} has sha256 {got}, not the pinned {digest}")
    os.replace(part, path)
    return path


def google_font(path):
    """A file from the pinned google/fonts commit."""
    gf = SOURCES["googleFonts"]
    url = f"https://raw.githubusercontent.com/google/fonts/{gf['commit']}/{urllib.parse.quote(path)}"
    return fetch(url, gf["files"][path])


def parse_range(spec):
    out = set()
    for part in spec.replace(" ", "").split(","):
        part = part.removeprefix("U+")
        if "-" in part:
            a, b = part.split("-")
            out.update(range(int(a, 16), int(b, 16) + 1))
        else:
            out.add(int(part, 16))
    return out


def format_range(codepoints):
    """Codepoints as a unicode-range, each run of consecutive ones as one span."""
    runs = []
    for cp in sorted(codepoints):
        if runs and cp == runs[-1][1] + 1:
            runs[-1][1] = cp
        else:
            runs.append([cp, cp])
    return ",".join(f"U+{a:04X}" if a == b else f"U+{a:04X}-{b:04X}" for a, b in runs)


def load(data):
    # The source's head.modified is kept, never the build's clock, so building twice writes the
    # same bytes and a rebuild with nothing changed leaves git with nothing to commit.
    return TTFont(io.BytesIO(data), recalcTimestamp=False)


def to_bytes(font):
    buf = io.BytesIO()
    font.save(buf)
    return buf.getvalue()


def cut(data, unicodes, features, name_ids=None, notdef_outline=False):
    """The font in data subset to unicodes and the given layout features."""
    options = subset.Options()
    options.layout_features = features
    options.notdef_outline = notdef_outline
    if name_ids is not None:
        options.name_IDs = name_ids
    font = load(data)
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=unicodes)
    subsetter.subset(font)
    # The subsetter keeps every codepoint of a glyph it keeps (⫮ beside ∤, which share one), so
    # a file would map characters its unicode-range never sends it.
    for table in font["cmap"].tables:
        if table.format != 14:
            table.cmap = {cp: glyph for cp, glyph in table.cmap.items() if cp in unicodes}
    return font


def save_woff2(font, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    font.flavor = "woff2"
    font.save(path)
    return os.path.getsize(path)


def css_rule(comment, family, url, weight, style, unicode_range, extra=()):
    lines = [
        f"/* {comment} */",
        "@font-face {",
        f'  font-family: "{family}";',
        f'  src: url("{url}") format("woff2");',
        f"  font-weight: {weight};",
        f"  font-style: {style};",
        "  font-display: swap;",
        *(f"  {line};" for line in extra),
        f"  unicode-range: {unicode_range};",
        "}",
    ]
    return "\n".join(lines) + "\n"


def write_css(path, header, rules):
    with open(path, "w") as fh:
        fh.write(header + "\n" + "\n".join(rules))


def kb(size):
    return f"{size / 1024:.1f} KB"
