import { type ColorScheme, inksOf, type Tokens } from "@orz/themes";
import { describe, expect, it } from "vitest";
import { reversedOn } from "../../themes/src/reversed.ts";
import { surfacesOf } from "../../themes/src/surfaces.ts";
import { resolvedPalettes as PALETTES } from "../../themes/test/palettes.ts";
import {
  type ButtonIntent,
  type ButtonVariant,
  buttonVariants,
} from "../src/components/button.tsx";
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
  over,
  read,
  scalar,
  token,
} from "./theme-colour.ts";

/** WCAG AA for normal-size text, which every button and segment label is. */
const AA = 4.5;
/** The library's own for the words on a filled button, which follow our own comparison instead. */
const FILLED = 3;

const STATUSES = ["success", "warning", "destructive"] as const;
/** A Button's intent for each status colour: the destructive one is `danger`. */
const INTENT_OF = {
  success: "success",
  warning: "warning",
  destructive: "danger",
} as const;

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
  };
}

// The reversed words' white and near black and the luminance they part at, read
// off the token rather than transcribed, so retuning it without re-measuring
// fails here instead of passing on a stale number.
const REVERSED =
  /^color\(from var\(--orz-primary\) xyz-d65 calc\(0\.9505 \* (clamp\(([\d.]+), \(([\d.]+) - y\) \* 10000, 1\))\) \1 calc\(1\.089 \* \1\)\)$/.exec(
    token("reversed"),
  );

/** A grey of a relative luminance, as `color(xyz-d65 0.9505y y 1.089y)` draws it. */
const greyOf = (y: number) => lab(Math.cbrt(y), 0, 0);

/** The reversed words on `colour`, by theme.css's own numbers. */
function reversed(colour: Lab): Lab {
  const [least, turn] = [Number(REVERSED?.[2]), Number(REVERSED?.[3])];
  const y = contrast(colour, [0, 0, 0]) * 0.05 - 0.05;
  return greyOf(Math.min(1, Math.max(least, (turn - y) * 10000)));
}

/** The colours theme.css works out of a palette for one colour in the primary's place. */
function looks(tokens: Tokens, scheme: ColorScheme, colour: string) {
  const s = scalars(scheme);
  const card = oklab(tokens.card);
  const own = oklab(colour);
  const ink = lch(mix(own, oklab(tokens.foreground), 0.65));
  const tint = (share: number) => mix(own, card, share);
  return {
    colour: own,
    card,
    ink: lab(Math.min(s.inkMost, Math.max(s.inkLeast, ink.l)), ink.c, ink.h),
    reversed: reversed(own),
    tints: {
      rest: tint(s.tint),
      hover: tint(s.tintHover),
      held: tint(s.tintHeld),
      chosen: tint(s.tintChosen),
    },
    wash: tint(s.wash),
    // What a secondary button and a toggle are filled with, at rest and, on dark, under the pointer.
    raised: surfacesOf(tokens, scheme).raised,
    lifted: oklab(tokens.popover),
  };
}

/** The rows under their floor. */
const under = (rows: { name: string; ratio: number }[], floor: number) =>
  rows
    .filter((r) => r.ratio < floor)
    .map((r) => `${r.name} ${r.ratio.toFixed(2)}:1`);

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

/**
 * The words of a button with no colour of its own in its face, in an intent. One with no face at all
 * steps them toward the page's ink in a state (`lit`).
 */
const inks = (status: (typeof STATUSES)[number], lit = false): Look[] => {
  const words = `text-(--orz-button-ink${lit ? "-lit" : ""})`;
  return [
    ["--orz-button-ink", `[--orz-button-ink:var(--orz-${status}-ink)]`],
    ["color", "text-(--orz-button-ink)"],
    ["color", `hover:${words}`, HOVER],
    ["color", `active:${words}`, HELD],
    ["color", `aria-expanded:${words}`, OPEN],
  ];
};
/** Those on a raised face, which a dark float (`float-ground`) steps toward the page's ink in every state. */
const raisedInks = (status: (typeof STATUSES)[number]): Look[] => {
  const words =
    "text-[color-mix(in_oklab,var(--orz-button-ink),var(--orz-foreground)_var(--orz-raised-ink,0%))]";
  return [
    ["--orz-button-ink", `[--orz-button-ink:var(--orz-${status}-ink)]`],
    ["color", words],
    ["color", words, HOVER],
    ["color", words, HELD],
    ["color", words, OPEN],
  ];
};
/** A face filled with the colour, its words reversed out of it. */
const SOLID: Look[] = [
  ["background-color", "bg-primary"],
  ["color", "text-primary-foreground"],
];

const BUTTON_LOOKS: [ButtonVariant, ButtonIntent | undefined, Look[]][] = [
  [
    "destructive",
    undefined,
    [["--orz-primary", "[--orz-primary:var(--orz-destructive)]"], ...SOLID],
  ],
  ...STATUSES.flatMap((status): [ButtonVariant, ButtonIntent, Look[]][] => {
    const intent = INTENT_OF[status];
    return [
      [
        "default",
        intent,
        [["--orz-primary", `[--orz-primary:var(--orz-${status})]`], ...SOLID],
      ],
      [
        "secondary",
        intent,
        [["background-color", "bg-raised"], ...raisedInks(status)],
      ],
      ["outline", intent, inks(status, true)],
      ["ghost", intent, inks(status, true)],
      ["link", intent, inks(status)],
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
        const { attributes, ...state } = query;
        for (const [name, value] of Object.entries(attributes ?? {}))
          button.setAttribute(name, value);
        expect(
          buttonCascaded(button, property, state),
          `${variant} ${intent ?? ""} ${classes}`,
        ).toBe(drawnBy(classes, property, query));
        for (const name of Object.keys(attributes ?? {}))
          button.removeAttribute(name);
      }
      // The icon has no colour of its own, so what holds for the words holds for it.
      const icon = button.querySelector("svg") as Element;
      expect(
        buttonCascaded(icon, "color"),
        `${variant} ${intent ?? ""}`,
      ).toBeUndefined();
      button.remove();
    }
    for (const status of STATUSES) {
      const button = buttonOf("default", INTENT_OF[status]);
      expect(buttonCascaded(button, "--orz-primary-foreground"), status).toBe(
        drawnBy("text-reversed", "color"),
      );
      button.remove();
    }
  });

  // A frame's and a card's intent draw from `--orz-intent`, which they set
  // themselves, by the primary's own mixes: what the tint rows measure
  // measures them too, and the wash is the tint at its own share.
  it("draw a card's intent and a frame's in their groove, in the status colour", () => {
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
        // The colour is in the groove: a card's floor, what is round a frame, or the whole of an
        // inset one. The block either holds keeps the card's (test/groove-contrast.test.ts measures
        // the floor).
        ["card", card, "bg-(--orz-groove-tint)"],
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
      // Quiet words stand on the block or on the groove's tint, which the plain ink is held on.
      expect(
        partCascaded(card, "--orz-muted-foreground"),
        status,
      ).toBeUndefined();
      for (const el of [frame, sample])
        expect(partCascaded(el, "--orz-frame-floor"), status).toBe(
          "var(--orz-groove-tint)",
        );
      expect(partCascaded(header, "background-color"), status).toBeUndefined();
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
    expect(under(rows, AA)).toEqual([]);
  });

  // White until a fill's luminance reaches the number our own comparison came
  // to, near black over it, which on some fills is the one with the lower ratio.
  it("reverse the words out of a status colour where @orz/themes does, at 3:1 or more", () => {
    expect(REVERSED?.[3]).toBe("0.3");
    for (const { name, tokens } of PALETTES)
      for (const status of STATUSES) {
        const fill = oklab(tokens[status]);
        expect(
          contrast(reversed(fill), reversedOn(fill)),
          `${name} ${status}`,
        ).toBeLessThan(1.02);
      }
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) =>
      STATUSES.map((status) => {
        const look = looks(tokens, scheme, tokens[status]);
        return {
          name: `${name} ${status}`,
          ratio: contrast(look.reversed, look.colour),
        };
      }),
    );
    expect(under(rows, FILLED)).toEqual([]);
  });

  it("hold words in a status colour to AA, on the card and on a raised face", () => {
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) =>
      STATUSES.flatMap((status) => {
        const look = looks(tokens, scheme, tokens[status]);
        const ink = oklab(inksOf(tokens, scheme)[`${status}-ink`]);
        return [
          ["card", look.card],
          ["raised", look.raised],
          ["lifted", look.lifted],
        ].map(([where, ground]) => ({
          name: `${name} ${status} ${where}`,
          ratio: contrast(ink, ground as Lab),
        }));
      }),
    );
    expect(under(rows, AA)).toEqual([]);
  });

  // On a dark float, a step above a card, a block that is pressed steps from the float's own ground.
  it("stand a raised block on a dark float, its words to AA at rest and under the pointer", () => {
    const css = read("../src/css/shared/float-ground.css").replace(/\s+/g, " ");
    const [rest = 0, hover = 0, step = 0] = [
      /--orz-color-raised: color-mix\( in oklab, var\(--orz-popover\), var\(--orz-foreground\) (\d+)% \)/,
      /--orz-color-raised-hover: color-mix\( in oklab, var\(--orz-popover\), var\(--orz-foreground\) (\d+)% \)/,
      /--orz-raised-ink: (\d+)%/,
    ].map((share) => Number(share.exec(css)?.[1]) / 100);
    expect(0 < rest && rest < hover && 0 < step).toBe(true);
    const rows = PALETTES.filter(({ scheme }) => scheme === "dark").flatMap(
      ({ name, tokens }) => {
        const foreground = oklab(tokens.foreground);
        const faces = [rest, hover].map((share) =>
          mix(foreground, oklab(tokens.popover), share),
        );
        const [face, lit] = faces as [Lab, Lab];
        const inks = inksOf(tokens, "dark");
        const quiet = oklab(inks["muted-foreground-raised"]);
        const stepped = (words: Lab) => mix(foreground, words, step);
        return [
          ["words", foreground, lit],
          ["a select's placeholder", quiet, face],
          ["a select's placeholder, pointed at", stepped(quiet), lit],
          ["a toggle's words", mix(foreground, quiet, 0.4), face],
          ...STATUSES.map(
            (status) =>
              [status, stepped(oklab(inks[`${status}-ink`])), lit] as const,
          ),
        ].map(([what, words, ground]) => ({
          name: `${name} ${what}`,
          ratio: contrast(words as Lab, ground as Lab),
        }));
      },
    );
    expect(under(rows, AA)).toEqual([]);
  });

  // An outline or a ghost button has no face: under the pointer its colour is washed over whatever
  // layer it stands on.
  it("hold the words of a washed button to AA on every layer", () => {
    const css = read("../src/css/button.css").replace(/\s+/g, " ");
    const [wash, step] = [
      /--orz-button-wash: color-mix\(in oklab, var\(--orz-primary\) (\d+)%, transparent\)/,
      /--orz-button-ink-lit: color-mix\( in oklab, var\(--orz-button-ink\), var\(--orz-foreground\) (\d+)% \)/,
    ].map((share) => Number(share.exec(css)?.[1]) / 100);
    expect([wash, step].some(Number.isNaN)).toBe(false);
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) =>
      STATUSES.flatMap((status) => {
        const ink = oklab(inksOf(tokens, scheme)[`${status}-ink`]);
        const words = mix(oklab(tokens.foreground), ink, step);
        const on = surfacesOf(tokens, scheme);
        return (["shell", "paper", "block", "float"] as const).map((where) => ({
          name: `${name} ${status} ${where}`,
          ratio: contrast(words, over(oklab(tokens[status]), wash, on[where])),
        }));
      }),
    );
    expect(under(rows, AA)).toEqual([]);
  });
});

describe("frame and card intents", () => {
  it("hold the words on a lid, a header and a foot, and on what they hold, to AA", () => {
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) =>
      STATUSES.flatMap((status) => {
        const look = looks(tokens, scheme, tokens[status]);
        const foreground = oklab(tokens.foreground);
        // A frame and a card in an intent hand down the raised quiet words, as a
        // wash lies over the block.
        const quiet = oklab(inksOf(tokens, scheme)["muted-foreground-raised"]);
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
    expect(under(rows, AA)).toEqual([]);
  });
});
