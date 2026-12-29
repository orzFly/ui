import { type InkName, inksOf, type TokenName } from "@orz/themes";
import { describe, expect, it } from "vitest";
import {
  contrast,
  type Lab,
  labOf,
  type Rgb,
  srgb,
} from "../../themes/src/rgb.ts";
import {
  CHANGES,
  type Change,
  type ChangeGrounds,
  changeGroundsOf,
  type SurfaceName,
  surfacesOf,
} from "../../themes/src/surfaces.ts";
import { labOfLch, labOfValue, lchOf, mixOklab } from "../../themes/src/tag.ts";
import { resolvedPalettes } from "../../themes/test/palettes.ts";
import { compiledParts } from "./compiled-selectors.ts";

// The words the code, log, tree, dump, editor and document looks draw in a state or on a ground the
// contrast probe does not reach: under the pointer, held, picked, on a changed line's tint. Each row
// says what it measures, and the CSS it stands for, which has to be in the look as written here.
// A log's own colours are in ui-ansi's ink.test.ts, a tree's values in ui-json's
// json-contrast.test.ts, and code's in ui-code's syntax-contrast.test.ts.

/** WCAG AA for text, and for a line that says something. */
const TEXT = 4.5;
const LINE = 3;

const LOOKS = compiledParts();
/** A look's CSS on one line, as the build writes it. */
const cssOf = (look: string) =>
  (LOOKS.get(`${look}.css`) ?? "")
    .replace(/\s+/g, " ")
    .replace(/\( /g, "(")
    .replace(/, ?/g, ", ");

type Palette = (typeof resolvedPalettes)[number];

function drawing({ tokens, scheme }: Palette) {
  const on = surfacesOf(tokens, scheme);
  const inks = inksOf(tokens, scheme);
  const changed = changeGroundsOf(tokens, scheme);
  const of = (name: TokenName) => labOfValue(tokens[name]);
  const ink = of("foreground");
  const dark = scheme === "dark";
  /** `colour` at `share`, laid over `ground` as a browser lays it. */
  const over = (colour: Lab, share: number, ground: Lab): Lab => {
    const [top, under] = [srgb(colour), srgb(ground)];
    return labOf(under.map((v, i) => v + ((top[i] ?? v) - v) * share) as Rgb);
  };
  const [l, c, h] = lchOf(on.shell);
  const tint = labOfLch([l * 0.65, c * 0.65, h]);
  return {
    dark,
    ink,
    of,
    on: (name: SurfaceName) => on[name],
    written: (name: InkName) => labOfValue(inks[name]),
    /** `share` of the page's ink in `colour`. */
    inked: (colour: Lab, share: number) => mixOklab(colour, ink, share),
    /** `--orz-color-pressed`, or on light another share of the ink. */
    pressed: (ground: Lab, share = 0.13) =>
      dark ? over(tint, 0.4, ground) : over(ink, share, ground),
    /** `share` of the ink, or of another colour, laid over `ground`. */
    tone: (ground: Lab, share: number, colour = ink) =>
      over(colour, share, ground),
    /** A changed line's ground, the fainter one beside its number, and a changed word's. */
    changed: (which: Change, part: keyof ChangeGrounds) => changed[which][part],
  };
}
type Drawing = ReturnType<typeof drawing>;

/** What is drawn, the look and the CSS that draw it so, and its words over their ground. */
const ROWS: [
  what: string,
  look: string,
  css: string | undefined,
  pairs: (at: Drawing) => [words: Lab, ground: Lab][],
  floor?: number,
][] = [
  [
    "a level's chip: shown, hidden, under the pointer and held",
    "ansi-view",
    undefined,
    (at) => [
      [at.ink, at.on("field")],
      [at.of("muted-foreground"), at.on("groove")],
      [at.ink, at.on("hover")],
      [at.ink, at.pressed(at.on("groove"))],
    ],
  ],
  [
    "a match in a log",
    "ansi-view",
    "color: var(--orz-selection-foreground)",
    (at) => [[at.of("selection-foreground"), at.of("selection")]],
  ],
  [
    "a fatal word, reversed on its colour",
    "ansi-view",
    "background-color: var(--orz-destructive-ink)",
    (at) => [[at.on("groove"), at.written("destructive-ink")]],
  ],
  [
    "a changed line's number",
    "code-block",
    "--diffs-fg-number-addition-override: color-mix(in oklab, var(--orz-foreground) 75%, var(--orz-diff-addition))",
    (at) =>
      CHANGES.map((each) => [
        at.inked(at.of(each), 0.75),
        at.changed(each, "number"),
      ]),
  ],
  // The syntax's own colours there are in themes' contrast.test.ts and syntax-contrast.test.ts.
  [
    "a changed line's words, and the words changed inside it",
    "code-block",
    "--diffs-bg-deletion-emphasis-override: color-mix(in oklab, var(--orz-background), oklch(from var(--orz-diff-deletion) var(--orz-diff-word-l) c h) var(--orz-share-diff-word))",
    (at) =>
      CHANGES.flatMap((each) =>
        (["line", "word"] as const).map((part): [Lab, Lab] => [
          at.ink,
          at.changed(each, part),
        ]),
      ),
  ],
  [
    "the bar beside a changed line",
    "code-block",
    "--diffs-deletion-color-override: var(--orz-diff-deletion-ink)",
    (at) =>
      CHANGES.flatMap((each) =>
        (["line", "number"] as const).map((part): [Lab, Lab] => [
          at.written(`${each}-ink`),
          at.changed(each, part),
        ]),
      ),
    LINE,
  ],
  [
    "a file header's counts, as pierre draws them",
    "code-block",
    "--diffs-addition-color-override: var(--orz-diff-addition-ink)",
    (at) => CHANGES.map((each) => [at.written(`${each}-ink`), at.on("block")]),
  ],
  [
    "a patch's counts, on the plate, the lid and the files menu",
    "patch-view",
    "color: var(--orz-diff-deletion-ink)",
    (at) =>
      CHANGES.flatMap((each) =>
        (["block", "groove", "float"] as const).map((ground): [Lab, Lab] => [
          at.written(`${each}-ink`),
          at.on(ground),
        ]),
      ),
  ],
  [
    "the files menu's command, open",
    "patch-view",
    "--orz-button-shade: color-mix(in oklab, var(--orz-foreground) 11%, transparent)",
    (at) => [[at.ink, at.pressed(at.on("groove"), 0.11)]],
  ],
  [
    "a commit's place in its series",
    "patch-view",
    "color-mix(in oklab, var(--orz-muted-foreground), var(--orz-foreground) 35%)",
    (at) => [
      [
        at.inked(at.of("muted-foreground"), 0.35),
        at.tone(at.on("block"), 0.045),
      ],
    ],
  ],
  [
    "“No newline at end of file” on a changed line",
    "patch-view",
    "color-mix(in oklab, var(--orz-muted-foreground), var(--orz-foreground) 35%)",
    (at) =>
      CHANGES.map((each) => [
        at.inked(at.of("muted-foreground"), 0.35),
        at.changed(each, "line"),
      ]),
  ],
  [
    "a tree's quiet words and its ⋯, on a row lit, picked and held",
    "json-view",
    "--orz-muted-foreground: var(--orz-muted-foreground-raised)",
    (at) => [
      [at.written("muted-foreground-raised"), at.on("hover")],
      [at.written("muted-foreground-raised"), at.on("chosen")],
      [at.ink, at.on("groove")],
    ],
  ],
  [
    "an edited byte, at rest and under the pointer",
    "hex",
    "--orz-hex-modified: color-mix(in oklab, var(--orz-destructive-ink), var(--orz-foreground) 10%)",
    (at) =>
      [at.on("block"), at.tone(at.on("block"), 0.08)].map((ground) => [
        at.inked(at.written("destructive-ink"), 0.1),
        ground,
      ]),
  ],
  [
    "a read-only editor's words",
    "code-editor",
    "--orz-foreground: var(--orz-muted-foreground)",
    (at) => [
      [at.of("muted-foreground"), at.on("field")],
      [at.of("muted-foreground"), at.on("paper")],
    ],
  ],
  [
    "a file whose upload failed",
    "staged-token",
    "color-mix(in oklab, var(--orz-destructive) 9%, var(--orz-card))",
    (at) => [
      [
        at.inked(at.written("destructive-ink"), 0.65),
        mixOklab(at.on("block"), at.of("destructive"), 0.09),
      ],
    ],
  ],
  [
    "the caret toolbar's commands: at rest, under the pointer and on",
    "editor-toolbar",
    undefined,
    (at) => [
      [at.written("muted-foreground-raised"), at.on("float")],
      [at.ink, at.on("lit")],
      [at.ink, at.pressed(at.on("float"))],
    ],
  ],
  [
    "a key cap in a list of keys, on a float",
    "kbd",
    "color-mix(in srgb, var(--orz-popover), var(--orz-foreground) 6%)",
    (at) => [
      [
        at.written("muted-foreground-raised"),
        at.dark ? at.on("lit") : at.on("block"),
      ],
    ],
  ],
  [
    "a quote",
    "markdown",
    "color-mix(in oklab, var(--orz-foreground), var(--orz-muted-foreground) 60%)",
    (at) =>
      (["paper", "block"] as const).map((ground) => [
        mixOklab(at.ink, at.of("muted-foreground"), 0.6),
        at.on(ground),
      ]),
  ],
  [
    "the line under a link in the text",
    "markdown",
    "color-mix(in oklab, currentColor 65%, transparent)",
    (at) =>
      (["paper", "block"] as const).map((ground) => [
        at.tone(at.on(ground), 0.65),
        at.on(ground),
      ]),
    LINE,
  ],
];

/** The same for files, comparisons, letters and diagrams. */
const FILES: typeof ROWS = [
  [
    "a file's name in its row, and its size, under the pointer, picked and held",
    "attachment-list",
    undefined,
    (at) => [
      [at.written("muted-foreground-raised"), at.on("hover")],
      [at.inked(at.written("muted-foreground-raised"), 0.75), at.on("chosen")],
      [at.ink, at.pressed(at.on("groove"))],
    ],
  ],
  [
    "a picked thumbnail's size",
    "attachment-list",
    undefined,
    (at) => [[at.written("muted-foreground-raised"), at.on("chosen")]],
  ],
  [
    "a cut block's bar, under the pointer and held",
    "content-collapse",
    undefined,
    (at) => [
      [at.ink, at.tone(at.on("groove"), 0.08)],
      [at.ink, at.pressed(at.on("groove"))],
    ],
  ],
  [
    "a command in the viewer's footer, under the pointer and held",
    "attachment-viewer",
    undefined,
    (at) => [
      [at.ink, at.tone(at.on("float"), 0.08)],
      [at.ink, at.pressed(at.on("float"))],
    ],
  ],
  [
    "a dimension two pictures disagree on, on a label at rest, lit, held down and floating",
    "media-compare",
    "oklch(from var(--orz-compare-mark) calc(l * .41) c h) 45%, transparent)",
    (at) =>
      CHANGES.flatMap((each) => {
        const [l, c, h] = lchOf(at.of(each));
        return [
          at.on("raised"),
          at.on("block"),
          at.on("float"),
          at.pressed(at.on("block")),
          at.pressed(at.on("float")),
          // A key on a dark float steps from the float (shared/float-ground.css), at rest and lit.
          ...(at.dark
            ? [0.06, 0.09].map((step) => at.inked(at.on("float"), step))
            : []),
        ].map((ground): [Lab, Lab] => [
          at.ink,
          at.dark
            ? at.tone(ground, 0.45, labOfLch([l * 0.41, c, h]))
            : at.tone(ground, 0.14, at.of(each)),
        ]);
      }),
  ],
  [
    "a message that cannot be read",
    "mail-message",
    "color-mix(in oklab, var(--orz-destructive) 7%, var(--orz-card))",
    (at) => {
      const ground = mixOklab(at.on("block"), at.of("destructive"), 0.07);
      return [
        [at.written("destructive-ink"), ground],
        [at.ink, ground],
      ];
    },
  ],
  [
    "what a diagram's parser complains of",
    "mermaid",
    "color-mix(in oklab, var(--orz-destructive) 8%, var(--orz-card))",
    (at) => [
      [
        at.written("destructive-ink"),
        mixOklab(at.on("block"), at.of("destructive"), 0.08),
      ],
    ],
  ],
  [
    "the numbers along a chart's axes",
    "chart",
    "color-mix(in oklab, var(--orz-muted-foreground), var(--orz-foreground) 35%)",
    (at) => [
      [at.inked(at.of("muted-foreground"), 0.35), at.on("block")],
      [at.inked(at.of("muted-foreground"), 0.35), at.on("hover")],
    ],
  ],
];

/** The rule a part's class alone draws in a look, as the build writes it. */
const share = (look: string, part: string, property: string) =>
  Number(
    new RegExp(`\\.${part} \\{[^}]*${property}: ([\\d.]+)`).exec(
      cssOf(look),
    )?.[1],
  );

// A line at the edge of a band has the block on its other side, where contrast.ts holds it to 3:1; a
// line inside one has the band on both. No fill keeps every palette's lines at 3:1, as some hold no
// more on the block, so the band is as strong as leaves them this.
it("a line reads on another series' band in every palette", () => {
  const fill = share("chart", "orz-chart-area--mark-band", "fill-opacity");
  expect(fill).toBeGreaterThan(0);
  const series = [1, 2, 3, 4, 5].map((n) => `chart-${n}` as TokenName);
  const short = resolvedPalettes.flatMap((palette) => {
    const at = drawing(palette);
    return series.flatMap((band) => {
      const ground = at.tone(at.on("block"), fill, at.of(band));
      return series
        .filter((line) => line !== band)
        .map((line) => contrast(srgb(at.of(line)), srgb(ground)))
        .filter((ratio) => ratio < 2)
        .map((ratio) => `${palette.name} on ${band} ${ratio.toFixed(2)}`);
    });
  });
  expect(short).toEqual([]);
});

describe("in every palette", () => {
  it.each([...ROWS, ...FILES])(
    "%s reads",
    (_, look, css, pairs, floor = TEXT) => {
      if (css !== undefined)
        expect(cssOf(look).toLowerCase()).toContain(css.toLowerCase());
      const short = resolvedPalettes.flatMap((palette) =>
        pairs(drawing(palette))
          .map(([words, ground]) => contrast(srgb(words), srgb(ground)))
          .filter((ratio) => ratio < floor)
          .map((ratio) => `${palette.name} ${ratio.toFixed(2)}`),
      );
      expect(short).toEqual([]);
    },
  );

  it("a key cap on a dark float stands above it, never sunk in it", () => {
    const sunk = resolvedPalettes
      .filter(({ scheme }) => scheme === "dark")
      .filter((palette) => {
        const { lit, float } = surfacesOf(palette.tokens, "dark");
        return lit[0] <= float[0];
      })
      .map(({ name }) => name);
    expect(sunk).toEqual([]);
  });
});
