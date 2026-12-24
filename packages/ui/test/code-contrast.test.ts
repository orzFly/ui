import { type ColorScheme, inksOf, type Tokens } from "@orz/themes";
import { describe, expect, it } from "vitest";
import { type SurfaceName, surfacesOf } from "../../themes/src/surfaces.ts";
import { resolvedPalettes as PALETTES } from "../../themes/test/palettes.ts";
import { partClass } from "../src/names/index.ts";
import { drawn, partCascaded } from "./part-css.ts";
import {
  contrast,
  type Lab,
  lab,
  lch,
  mix,
  oklab,
  over,
  read,
  scalar,
  token,
} from "./theme-colour.ts";

const INLINE_CODE = read("../src/css/inline-code.css");

/** WCAG AA for normal-size text, which a code span in a sentence is. */
const AA = 4.5;

const STATUSES = ["success", "warning", "destructive"] as const;

/** The scalars of a side: light's in :root, dark's where .dark sets its own. */
function scalars(scheme: string) {
  const get = (name: string) => {
    if (scheme === "dark") {
      try {
        return scalar(".dark", name);
      } catch {
        // :root's holds
      }
    }
    return scalar(":root", name);
  };
  return {
    code: get("share-code"),
    codeInk: get("share-code-ink"),
    tint: get("share-tint"),
    wash: get("share-wash"),
    inkLeast: get("tint-ink-least"),
    inkMost: get("tint-ink-most"),
  };
}

/** A ground a code span sits on, the words the library writes there, and the chip's ink there. */
interface Ground {
  name: string;
  under: Lab;
  words: [string, Lab][];
  /** --orz-foreground where it is not the page's: on a frame's lid, the lid's ink. */
  ink?: Lab;
}

/** The grounds theme.css works out of a palette for a code span. */
function grounds(tokens: Tokens, scheme: ColorScheme): Ground[] {
  const s = scalars(scheme);
  const card = oklab(tokens.card);
  const on = surfacesOf(tokens, scheme);
  const foreground = oklab(tokens.foreground);
  const quiet = oklab(tokens["muted-foreground"]);
  // What lies over the page hands its own quiet words down.
  const raised = oklab(inksOf(tokens, scheme)["muted-foreground-raised"]);
  // A tint's ink, of the primary or a status colour: tint-ink, intent-ink.
  const inkOf = (colour: string) => {
    const { l, c, h } = lch(mix(oklab(colour), oklab(tokens.foreground), 0.65));
    return lab(Math.min(s.inkMost, Math.max(s.inkLeast, l)), c, h);
  };
  const surface = (name: SurfaceName, quiet: Lab): Ground => ({
    name,
    under: on[name],
    words: [
      ["foreground", foreground],
      ["muted-foreground", quiet],
    ],
  });
  return [
    ...(["shell", "paper", "groove", "block"] as const).map((name) =>
      surface(name, quiet),
    ),
    ...(["float", "hover", "chosen", "lit"] as const).map((name) =>
      surface(name, raised),
    ),
    {
      name: "tint",
      under: mix(oklab(tokens.primary), card, s.tint),
      words: [["tint-ink", inkOf(tokens.primary)]],
    },
    ...STATUSES.flatMap((status): Ground[] => {
      const ink = inkOf(tokens[status]);
      return [
        {
          name: `${status} lid`,
          under: mix(oklab(tokens[status]), card, s.tint),
          words: [["intent-ink", ink]],
          ink,
        },
        {
          name: `${status} wash`,
          under: mix(oklab(tokens[status]), card, s.wash),
          words: [
            ["foreground", foreground],
            ["muted-foreground", raised],
          ],
        },
      ];
    }),
  ];
}

describe("code span", () => {
  it("draws what this test measures", () => {
    expect(token("code")).toBe(
      "color-mix(in oklab, var(--orz-foreground) var(--orz-share-code), transparent)",
    );
    expect(token("code-ink")).toBe(
      "color-mix(in oklab, currentColor, var(--orz-foreground) var(--orz-share-code-ink))",
    );
    for (const cls of ["bg-code", "text-code-ink"]) {
      expect(INLINE_CODE).toContain(cls);
    }
    // On a frame's lid in an intent the item's words hand their colour down
    // as --orz-foreground: the chip there is the lid's ink, and its words are
    // kept. A lid in no intent hands nothing down.
    for (const intent of ["warning", undefined] as const) {
      const lid = document.body.appendChild(document.createElement("div"));
      lid.className = partClass("frame-bar", { intent });
      const words = lid.appendChild(document.createElement("span"));
      words.className = partClass("toolbar-item-text");
      expect(partCascaded(words, "--orz-foreground"), intent).toBe(
        intent &&
          drawn(
            "toolbar-item-text",
            "[--orz-foreground:currentColor]",
            "--orz-foreground",
          ),
      );
      lid.remove();
    }
  });

  it("keeps the words it sits among at 4.5:1 on its chip", () => {
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) => {
      const s = scalars(scheme);
      const foreground = oklab(tokens.foreground);
      return grounds(tokens, scheme).flatMap((ground) => {
        const chip = over(ground.ink ?? foreground, s.code, ground.under);
        return ground.words.map(([what, words]) => {
          const ink = ground.ink
            ? words
            : mix(words, foreground, 1 - s.codeInk);
          return {
            name: `${name} ${ground.name} ${what}`,
            ratio: contrast(ink, chip),
          };
        });
      });
    });
    expect(rows.length).toBeGreaterThan(0);
    expect(
      rows
        .filter((r) => r.ratio < AA)
        .map((r) => `${r.name} ${r.ratio.toFixed(2)}:1`),
    ).toEqual([]);
  });
});
