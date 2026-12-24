import {
  builtinThemes,
  groundOf,
  resolvePalette,
  schemesOf,
  type Tokens,
  variantsOf,
} from "@orz/themes";
import { render } from "@testing-library/react";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import {
  type ButtonIntent,
  type ButtonVariant,
  buttonVariants,
} from "../src/components/button.tsx";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "../src/components/segmented-control.tsx";
import { type PartName, partClass } from "../src/names/index.ts";
import { buttonCascaded } from "./button-css.ts";
import { type DrawnQuery, drawnBy } from "./drawn-by.ts";
import { drawn, partCascaded } from "./part-css.ts";
import {
  contrast,
  type Lab,
  lab,
  lch,
  mix,
  oklab,
  scalar,
  THEME,
  token,
} from "./theme-colour.ts";

/** WCAG AA for normal-size text, which every button and segment label is. */
const AA = 4.5;
/** WCAG 1.4.11's floor for a graphical object such as a button's icon. */
const NON_TEXT = 3;

const STATUSES = ["success", "warning", "destructive"] as const;
/** A Button's intent for each status colour: the destructive one is `danger`. */
const INTENT_OF = {
  success: "success",
  warning: "warning",
  destructive: "danger",
} as const;

// Every palette of a theme, under every variant it offers. One that paints a
// side exactly as an earlier one does is listed once, under the earlier name.
const PALETTES = builtinThemes.flatMap((theme) =>
  schemesOf(theme).flatMap((scheme) => {
    const seen = new Set<string>();
    return variantsOf(theme).flatMap(({ id }) => {
      // biome-ignore lint/style/noNonNullAssertion: schemesOf lists only present sides
      const { tokens } = resolvePalette(theme, scheme, id)!;
      const key = JSON.stringify(tokens);
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ name: `${theme.id} ${scheme} ${id}`, scheme, tokens }];
    });
  }),
);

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
    tint: get("share-tint"),
    tintHover: get("share-tint-hover"),
    tintHeld: get("share-tint-held"),
    tintChosen: get("share-tint-chosen"),
    wash: get("share-wash"),
    inkLeast: get("tint-ink-least"),
    inkMost: get("tint-ink-most"),
    key: get("step-key"),
    keyHover: get("step-key-hover"),
  };
}

// The reversed words' two lightnesses and where they part, read off the
// token rather than transcribed, so retuning it without re-measuring fails
// here instead of passing on a stale number.
const REVERSED =
  /--color-reversed: oklch\(\s*from var\(--orz-primary\) clamp\(([\d.]+), \(([\d.]+) - l\) \* 1000, 1\) 0 0\s*\);/.exec(
    THEME,
  );

/** The colours theme.css works out of a palette for one colour in the primary's place. */
function looks(tokens: Tokens, scheme: string, colour: string) {
  const s = scalars(scheme);
  const card = oklab(tokens.card);
  const own = oklab(colour);
  const { c: cardC, h: cardH } = lch(card);
  const ground = groundOf(tokens);
  const keyC =
    ground["ground-c"] === "initial" ? cardC : Number(ground["ground-c"]);
  const keyH =
    ground["ground-h"] === "initial" ? cardH : Number(ground["ground-h"]);
  const ink = lch(mix(own, oklab(tokens.foreground), 0.65));
  const tint = (share: number) => mix(own, card, share);
  const key = (step: number) => lab(card[0] + step, keyC, keyH);
  const [dark, threshold] = [Number(REVERSED?.[1]), Number(REVERSED?.[2])];
  return {
    colour: own,
    card,
    ink: lab(Math.min(s.inkMost, Math.max(s.inkLeast, ink.l)), ink.c, ink.h),
    reversed: lab(own[0] < threshold ? 1 : dark, 0, 0),
    tints: {
      rest: tint(s.tint),
      hover: tint(s.tintHover),
      held: tint(s.tintHeld),
      chosen: tint(s.tintChosen),
    },
    wash: tint(s.wash),
    keys: { rest: key(s.key), hover: key(s.keyHover) },
  };
}

/**
 * Rows kept below a floor on purpose, by test and row name, each holding the
 * lowest ratio it may fall to: the palette's own, rounded down, so a change
 * that makes one worse still fails. Catppuccin paints its published colours
 * unadjusted (@orz/themes' src/themes/catppuccin.ts): Latte's green and
 * yellow are too light to read as text on its page, and on a key fall under
 * 3:1 as a glyph too. On its light side "default" is Latte and the Gray
 * variants are Latte Gray. Latte's quiet ink, which only just holds 4.5:1,
 * falls under it on the wash of a frame or a card in an intent.
 */
const EXEMPT: Record<string, Record<string, number>> = {
  surface: {
    "catppuccin light default success body quiet": 4.16,
    "catppuccin light default warning body quiet": 4.2,
    "catppuccin light default destructive body quiet": 4.1,
    "catppuccin light mocha-gray success body quiet": 4.12,
    "catppuccin light mocha-gray warning body quiet": 4.16,
    "catppuccin light mocha-gray destructive body quiet": 4.06,
  },
  icon: {
    "catppuccin light default success key": 2.62,
    "catppuccin light default success hover": 2.38,
    "catppuccin light default success card": 2.95,
    "catppuccin light default warning key": 2.05,
    "catppuccin light default warning hover": 1.86,
    "catppuccin light default warning card": 2.31,
    "catppuccin light mocha-gray success key": 2.62,
    "catppuccin light mocha-gray success hover": 2.39,
    "catppuccin light mocha-gray success card": 2.96,
    "catppuccin light mocha-gray warning key": 2.05,
    "catppuccin light mocha-gray warning hover": 1.87,
    "catppuccin light mocha-gray warning card": 2.31,
  },
};

/** The rows under their floor, and every exemption that no longer names a row under `floor`. */
function failures(
  test: string,
  rows: { name: string; ratio: number }[],
  floor: number,
): string[] {
  const exempt = EXEMPT[test] ?? {};
  const below = rows
    .filter((r) => r.ratio < (exempt[r.name] ?? floor))
    .map((r) => `${r.name} ${r.ratio.toFixed(2)}:1`);
  const stale = Object.keys(exempt)
    .filter((name) => !rows.some((r) => r.name === name && r.ratio < floor))
    .map((name) => `stale exemption: ${name}`);
  return [...below, ...stale];
}

/** The quiet ink of a lid, a header and a foot in an intent: the intent's ink. */
const QUIET_INK =
  "[--orz-muted-foreground:oklch(from_color-mix(in_oklab,var(--orz-intent),var(--orz-foreground)_35%)_clamp(var(--orz-tint-ink-least),l,var(--orz-tint-ink-most))_c_h)]";

/** An element of `part` in `intent`, on the page: a frame `inset` or raised. */
function surfaceOf(
  part: Extract<PartName, "card" | "frame">,
  intent: (typeof INTENT_OF)[(typeof STATUSES)[number]],
  inset = false,
): HTMLElement {
  const el = document.createElement("div");
  el.className = partClass(part, { intent });
  if (inset) el.setAttribute("data-inset", "");
  document.body.append(el);
  return el;
}

/** A Button of `variant` and `intent`, an icon inside it, on the page. */
function buttonOf(variant: ButtonVariant, intent?: ButtonIntent): HTMLElement {
  const button = document.createElement("button");
  button.className = buttonVariants({ variant, intent });
  button.append(document.createElementNS("http://www.w3.org/2000/svg", "svg"));
  document.body.append(button);
  return button;
}

type Look = [property: string, classes: string, query?: DrawnQuery];

const HOVER = { hover: true };
const HELD = { active: true };
const OPEN = { attributes: { "aria-expanded": "true" } };

/** The tint, held and under the pointer, that the secondary button draws whatever its intent. */
const TINT: Look[] = [
  ["border-color", "border-tint-edge"],
  ["background-color", "bg-tint"],
  ["color", "text-tint-ink"],
  ["--tw-shadow", "shadow-raised"],
  ["background-color", "hover:bg-tint-hover", HOVER],
  ["background-color", "active:bg-tint-held", HELD],
];

/** The ink an outline or a ghost key's words take in an intent, its icon in the colour. */
const KEY_INK: Look[] = [
  ["color", "text-tint-ink"],
  ["color", "hover:text-tint-ink", HOVER],
  ["color", "aria-expanded:text-tint-ink", OPEN],
  ["color", "[&_svg]:text-primary", { inside: "svg" }],
];

const BUTTON_LOOKS: [ButtonVariant, ButtonIntent | undefined, Look[]][] = [
  ["secondary", undefined, TINT],
  [
    "destructive",
    undefined,
    [["--orz-primary", "[--orz-primary:var(--orz-destructive)]"], ...TINT],
  ],
  ...STATUSES.flatMap((status): [ButtonVariant, ButtonIntent, Look[]][] => {
    const intent = INTENT_OF[status];
    const primary: Look = [
      "--orz-primary",
      `[--orz-primary:var(--orz-${status})]`,
    ];
    return [
      ["secondary", intent, [primary, ...TINT]],
      ["default", intent, [primary, ["color", "text-reversed"]]],
      ["outline", intent, [primary, ...KEY_INK]],
      ["ghost", intent, [primary, ...KEY_INK]],
    ];
  }),
];

describe("intent and tint looks", () => {
  it("draw what this test measures", () => {
    expect(REVERSED).not.toBeNull();
    // A Button's look is its own CSS: what it draws is read from there, held
    // to the classes this measures.
    for (const [variant, intent, checks] of BUTTON_LOOKS) {
      const button = buttonOf(variant, intent);
      for (const [property, classes, query = {}] of checks) {
        const { inside, attributes, ...state } = query;
        const target = inside ? button.querySelector(inside) : button;
        for (const [name, value] of Object.entries(attributes ?? {}))
          button.setAttribute(name, value);
        expect(
          target && buttonCascaded(target, property, state),
          `${variant} ${intent ?? ""} ${classes}`,
        ).toBe(drawnBy(classes, property, query));
        for (const name of Object.keys(attributes ?? {}))
          button.removeAttribute(name);
      }
      button.remove();
    }
    // A segment's intent stands the status colour in for the primary; chosen, it is held in
    // the colour's tint, edged and inked as these rows measure, and at rest its icon is in the
    // colour.
    const { container, unmount } = render(
      createElement(
        SegmentedControl,
        { "aria-label": "Verdict" },
        STATUSES.map((status) =>
          createElement(
            SegmentedControlItem,
            { key: status, value: status, intent: INTENT_OF[status] },
            createElement("svg", { "aria-hidden": true }),
            status,
          ),
        ),
      ),
    );
    const segments = container.querySelectorAll(
      "[data-slot=segmented-control-item]",
    );
    expect(segments).toHaveLength(STATUSES.length);
    for (const [i, status] of STATUSES.entries()) {
      const segment = segments[i];
      const icon = segment?.querySelector("svg");
      if (!segment || !icon) throw new Error(`no ${status} segment`);
      expect(partCascaded(segment, "--orz-primary"), status).toBe(
        `var(--orz-${status})`,
      );
      expect(partCascaded(icon, "color"), status).toBe(
        drawn("segmented-control-item", "[&_svg]:text-primary", "color", {
          tag: "button",
          inside: "svg",
        }),
      );
      const chosen = document.createElement("button");
      chosen.className = partClass("segmented-control-item", {
        intent: INTENT_OF[status],
      });
      chosen.setAttribute("aria-pressed", "true");
      document.body.append(chosen);
      for (const [property, classes] of [
        ["border-color", "aria-pressed:border-tint-held-edge"],
        ["background-color", "aria-pressed:bg-tint-chosen"],
        ["color", "aria-pressed:text-tint-ink"],
      ])
        expect(partCascaded(chosen, property), `${status} ${classes}`).toBe(
          drawn("segmented-control-item", classes, property, {
            tag: "button",
            attributes: { "aria-pressed": "true" },
          }),
        );
      chosen.remove();
    }
    unmount();
  });

  // A frame's and a card's intent draw from `--orz-intent`, which they set
  // themselves, by the primary's own mixes: what the tint rows measure
  // measures them too, and the wash is the tint at its own share.
  it("draw a card's intent by the tint's mixes, in the status colour, and a frame's in its groove", () => {
    const own = (name: string) =>
      token(name).replaceAll("--orz-primary", "--orz-intent");
    expect(token("intent-tint")).toBe(own("tint"));
    expect(token("intent-edge")).toBe(own("tint-edge"));
    expect(token("intent-ink")).toBe(own("tint-ink"));
    expect(token("intent-reversed")).toBe(own("reversed"));
    expect(token("intent-wash")).toBe(
      own("tint").replace("--orz-share-tint", "--orz-share-wash"),
    );
    for (const status of STATUSES) {
      const intent = INTENT_OF[status];
      const card = surfaceOf("card", intent);
      const header = card.appendChild(document.createElement("div"));
      header.className = partClass("card-header");
      const frame = surfaceOf("frame", intent);
      const sample = surfaceOf("frame", intent, true);
      for (const [part, el, fill] of [
        ["card", card, "bg-intent-wash"],
        // The colour is in the groove round a frame, or the whole of an inset one; the block a
        // raised one holds keeps the card's (test/groove-contrast.test.ts measures the floor).
        ["frame", frame, "bg-card"],
        ["frame", sample, "bg-(--orz-frame-floor)"],
      ] as const) {
        expect(partCascaded(el, "--orz-intent"), `${part} ${status}`).toBe(
          `var(--orz-${status})`,
        );
        expect(partCascaded(el, "background-color"), `${part} ${status}`).toBe(
          drawn(part, fill, "background-color"),
        );
      }
      for (const el of [frame, sample])
        expect(partCascaded(el, "--orz-frame-floor"), status).toBe(
          "var(--orz-groove-tint)",
        );
      expect(partCascaded(header, "background-color"), status).toBe(
        drawn("card-header", "bg-intent-tint", "background-color"),
      );
      // Words a caller writes in quiet ink on a lid or a header read in the
      // ink instead, which these rows measure on the tint.
      expect(partCascaded(header, "--orz-muted-foreground"), status).toBe(
        drawn("card-header", QUIET_INK, "--orz-muted-foreground"),
      );
      // A frame's lid and foot (FrameBar) take the intent their frame gives them.
      const lid = frame.appendChild(document.createElement("div"));
      lid.className = partClass("frame-bar", { intent });
      expect(partCascaded(lid, "background-color"), status).toBe(
        "var(--orz-frame-floor)",
      );
      expect(partCascaded(lid, "--orz-frame-floor"), status).toBe(
        "var(--orz-groove-tint)",
      );
      expect(partCascaded(lid, "--orz-muted-foreground"), status).toBe(
        drawn("frame-bar", QUIET_INK, "--orz-muted-foreground"),
      );
      for (const el of [card, frame, sample]) el.remove();
    }
  });

  it("hold a tint's words to AA at rest, under the pointer, held and chosen", () => {
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) =>
      (["primary", ...STATUSES] as const).flatMap((colour) => {
        const look = looks(tokens, scheme, tokens[colour]);
        return Object.entries(look.tints).map(([state, tint]) => ({
          name: `${name} ${colour} ${state}`,
          ratio: contrast(look.ink, tint),
        }));
      }),
    );
    expect(failures("tint", rows, AA)).toEqual([]);
  });

  it("hold the words reversed out of a status colour to AA", () => {
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) =>
      STATUSES.map((status) => {
        const look = looks(tokens, scheme, tokens[status]);
        return {
          name: `${name} ${status}`,
          ratio: contrast(look.reversed, look.colour),
        };
      }),
    );
    expect(failures("solid", rows, AA)).toEqual([]);
  });

  it("hold a key's words in a status colour's ink to AA, on the card and on a key", () => {
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) =>
      STATUSES.flatMap((status) => {
        const look = looks(tokens, scheme, tokens[status]);
        return [
          ["card", look.card],
          ["key", look.keys.rest],
          ["hover", look.keys.hover],
        ].map(([where, under]) => ({
          name: `${name} ${status} ${where}`,
          ratio: contrast(look.ink, under as Lab),
        }));
      }),
    );
    expect(failures("words", rows, AA)).toEqual([]);
  });

  it("keep a key's icon in the bare status colour above 3:1", () => {
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) =>
      STATUSES.flatMap((status) => {
        const look = looks(tokens, scheme, tokens[status]);
        return [
          ["card", look.card],
          ["key", look.keys.rest],
          ["hover", look.keys.hover],
        ].map(([where, under]) => ({
          name: `${name} ${status} ${where}`,
          ratio: contrast(look.colour, under as Lab),
        }));
      }),
    );
    expect(failures("icon", rows, NON_TEXT)).toEqual([]);
  });
});

describe("frame and card intents", () => {
  it("hold the words on a lid, a header and a foot, and on what they hold, to AA", () => {
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) =>
      STATUSES.flatMap((status) => {
        const look = looks(tokens, scheme, tokens[status]);
        const foreground = oklab(tokens.foreground);
        const quiet = oklab(tokens["muted-foreground"]);
        return (
          [
            // The lid's or the header's words, and any quiet ink there.
            ["lid words", look.ink, look.tints.rest],
            // A flat command on the lid at rest.
            ["lid command", foreground, look.tints.rest],
            ["body words", foreground, look.wash],
            ["body quiet", quiet, look.wash],
          ] as const
        ).map(([what, x, y]) => ({
          name: `${name} ${status} ${what}`,
          ratio: contrast(x, y),
        }));
      }),
    );
    expect(failures("surface", rows, AA)).toEqual([]);
  });
});
