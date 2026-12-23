"""Writes @orz/ui's font files, their CSS and their licences into packages/ui/fonts/ from the
pinned inputs in sources.json: `pnpm fonts`, in the devshell, which has fontTools and brotli.

The output is committed, so neither a build nor a test runs this; run it again after changing
sources.json or these scripts, and it writes the same bytes from the same inputs.
"""

import os

import atkinson
import openmono
import standins
from common import FONTS, SOURCES, google_font


def main():
    os.makedirs(FONTS, exist_ok=True)
    licence = openmono.build()
    with open(os.path.join(FONTS, "OFL-OpenMono.txt"), "wb") as fh:
        fh.write(licence)
    atkinson.build()
    # After both: it measures the files they wrote.
    standins.build()
    # One licence for the merged face, so it names both projects whose outlines it holds.
    text = open(google_font(SOURCES["atkinson"]["license"]), encoding="utf-8").read()
    first, rest = text.split("\n", 1)
    with open(os.path.join(FONTS, "OFL-AtkinsonHyperlegibleNextUI.txt"), "w", encoding="utf-8") as fh:
        fh.write(f"{first}\n{SOURCES['atkinson']['notoCopyright']}\n{rest}")


if __name__ == "__main__":
    main()
