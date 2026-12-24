import { readFileSync } from "node:fs";
import { join } from "node:path";
import { TAG_FILL } from "@orz/themes";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Badge } from "../src/components/badge.tsx";
import { readPart } from "../src/names/index.ts";
import {
  type DrawnQuery,
  drawn,
  type PartQuery,
  partCascaded,
  partDeclaration,
} from "./part-css.ts";

const BADGE_CSS = readFileSync(
  join(import.meta.dirname, "../src/css/badge.css"),
  "utf8",
);

const plainMarker = () => {
  render(<Badge variant="marker">plain</Badge>);
  return screen.getByText("plain").className;
};

/** What `classes` give `property` on a bare badge, in the look's vocabulary. */
const value = (classes: string, property: string, looks: DrawnQuery = {}) =>
  drawn("badge", classes, property, looks);

/** What the cascade gives `property` of the badge that reads `text`. */
const drawsOf = (text: string, property: string, looks: PartQuery = {}) =>
  partCascaded(screen.getByText(text), property, looks);

describe("Badge", () => {
  it("draws a marker in the accent on the theme's marker tint", () => {
    render(<Badge variant="marker">3</Badge>);
    const badge = screen.getByText("3");
    expect(readPart(badge, "badge")?.variant).toBe("marker");
    expect(drawsOf("3", "--orz-badge-ink")).toBe(
      "var(--orz-tag-ink, var(--orz-primary))",
    );
    expect(drawsOf("3", "color")).toBe(
      value("text-(--orz-badge-ink)", "color"),
    );
    expect(drawsOf("3", "background-color")).toBe(
      value("bg-marker", "background-color"),
    );
    expect(badge.style.getPropertyValue("--orz-tag-ink")).toBe("");
  });

  it("draws a named tag colour from the theme's token", () => {
    render(
      <Badge variant="marker" color="red">
        bug
      </Badge>,
    );
    const badge = screen.getByText("bug");
    expect(readPart(badge, "badge")?.variant).toBe("marker");
    expect(badge.dataset.color).toBe("red");
    expect(badge.style.getPropertyValue("--orz-tag-ink")).toBe(
      "var(--orz-tag-red)",
    );
    expect(drawsOf("bug", "color")).toBe(
      value("text-(--orz-badge-ink)", "color"),
    );
  });

  // The theme solves a tag's ink against this fill, so the two shares are one number, and the fill
  // is opaque, or the ink would stand on another where the badge stands on another layer.
  it("fills with the theme's tag fill share, mixed into the card on light, the groove on dark", () => {
    render(
      <Badge variant="marker" color="blue">
        docs
      </Badge>,
    );
    expect(drawsOf("docs", "background-color")).toBe("var(--orz-badge-fill)");
    expect(drawsOf("docs", "--orz-badge-fill")?.replace(/\s+/g, " ")).toBe(
      `color-mix(in oklab, var(--orz-badge-ink) ${TAG_FILL.light * 100}%, var(--orz-card))`,
    );
    // The dark fill sits under the dark scheme's container query, which the cascade here never
    // holds: it is read from the look as written.
    expect(BADGE_CSS.replace(/\s+/g, " ")).toContain(
      `@variant dark { --orz-badge-fill: color-mix( in oklab, var(--orz-badge-ink) ${TAG_FILL.dark * 100}%, var(--orz-color-groove) ); }`,
    );
  });

  it("draws any other colour value from the theme's tag colours", () => {
    render(
      <Badge variant="marker" color="#d73a4a">
        bug
      </Badge>,
    );
    const badge = screen.getByText("bug");
    expect(badge.dataset.color).toBe("value");
    expect(badge.style.getPropertyValue("--orz-tag-ink")).toMatch(
      /^color-mix\(/,
    );
  });

  it("draws a value that does not parse as no colour at all", () => {
    const plain = plainMarker();
    render(
      <Badge variant="marker" color="var(--x)">
        odd
      </Badge>,
    );
    const badge = screen.getByText("odd");
    expect(badge.dataset.color).toBeUndefined();
    expect(badge.style.getPropertyValue("--orz-tag-ink")).toBe("");
    expect(badge.className).toBe(plain);
  });

  it("keeps the caller's style after its own", () => {
    render(
      <Badge variant="marker" color="teal" style={{ marginLeft: 4 }}>
        ci
      </Badge>,
    );
    const badge = screen.getByText("ci");
    expect(badge.style.marginLeft).toBe("4px");
    expect(badge.style.getPropertyValue("--orz-tag-ink")).toBe(
      "var(--orz-tag-teal)",
    );
  });

  // An empty dot's baseline is its bottom edge, and as the first flex item it would set the
  // badge's: a tag in running text sat 1px off the line. A kept space on a line as tall as the
  // dot's inside puts its baseline on the name's.
  it("gives a dot the name's baseline", () => {
    render(
      <>
        <Badge variant="dot" color="red">
          dot
        </Badge>
        <Badge variant="dot">plain dot</Badge>
      </>,
    );
    for (const dot of ["dot", "plain dot"])
      for (const [classes, property] of [
        ["before:size-[7px]", "width"],
        ["before:whitespace-pre", "white-space"],
        ["before:leading-[7px]", "line-height"],
        ["before:content-['_']", "content"],
      ])
        expect(
          drawsOf(dot, property, { pseudo: "::before" }),
          `${dot} ${classes}`,
        ).toBe(value(classes, property, { pseudo: "::before" }));
  });

  // A dot's name is among an item's own words and is set as they are, in their colour: the
  // colour, a tag's or the accent's, is the dot's alone.
  it("sets a dot's name as the text around it, the colour in the dot alone", () => {
    render(
      <>
        <Badge variant="dot" color="red">
          named
        </Badge>
        <Badge variant="dot" color="#d73a4a">
          value
        </Badge>
        <Badge variant="dot" color="#d73a4a" exact>
          exact
        </Badge>
        <Badge variant="dot">plain</Badge>
      </>,
    );
    for (const text of ["named", "value", "exact", "plain"]) {
      expect(drawsOf(text, "color"), text).toBeUndefined();
      expect(drawsOf(text, "font-size"), text).toBe("inherit");
      expect(drawsOf(text, "font-weight"), text).toBe("inherit");
      expect(drawsOf(text, "line-height"), text).toBe("inherit");
    }
    const dot = { pseudo: "::before" } as const;
    for (const text of ["named", "value", "exact", "plain"])
      expect(drawsOf(text, "background-color", dot), text).toBe(
        value("before:bg-(--orz-badge-ink)", "background-color", dot),
      );
  });

  // A dot's words are among an item's own, with no room for a rim: they take the colour.
  it("rims an invalid badge in the destructive colour, and writes an invalid dot in it", () => {
    render(
      <>
        <Badge variant="marker" color="red" aria-invalid>
          inked
        </Badge>
        <Badge variant="outline" aria-invalid>
          plain
        </Badge>
        <Badge variant="dot" color="blue" aria-invalid>
          dotted
        </Badge>
      </>,
    );
    const rim = "--tw-inset-ring-shadow";
    for (const text of ["inked", "plain"]) {
      expect(drawsOf(text, rim), text).toBe(value("inset-ring-[1.5px]", rim));
      expect(drawsOf(text, "--tw-inset-ring-color"), text).toBe(
        value("inset-ring-destructive", "--tw-inset-ring-color"),
      );
    }
    expect(drawsOf("dotted", rim)).toBe(value("inset-ring-0", rim));
    expect(drawsOf("dotted", "color")).toBe(
      value("text-destructive-ink", "color"),
    );
    expect(drawsOf("dotted", "--orz-badge-ink")).toBe("var(--orz-destructive)");
  });

  it("draws an exact colour value as it is", () => {
    render(
      <>
        <Badge variant="dot" color="#d73a4a" exact>
          bug
        </Badge>
        <Badge variant="marker" color="oklch(0.97 0.01 90)" exact>
          pale
        </Badge>
      </>,
    );
    const bug = screen.getByText("bug");
    expect(bug.dataset.color).toBe("value");
    expect(bug.style.getPropertyValue("--orz-tag-ink")).toBe("#d73a4a");
    expect(
      screen.getByText("pale").style.getPropertyValue("--orz-tag-ink"),
    ).toBe("oklch(0.97 0.01 90)");
  });

  it("draws an exact tag name, or a value that does not parse, as without exact", () => {
    const plain = plainMarker();
    render(
      <>
        <Badge variant="marker" color="red" exact>
          named
        </Badge>
        <Badge variant="marker" color="var(--x)" exact>
          odd
        </Badge>
      </>,
    );
    expect(
      screen.getByText("named").style.getPropertyValue("--orz-tag-ink"),
    ).toBe("var(--orz-tag-red)");
    const odd = screen.getByText("odd");
    expect(odd.style.getPropertyValue("--orz-tag-ink")).toBe("");
    expect(odd.className).toBe(plain);
    expect(odd.hasAttribute("exact")).toBe(false);
  });

  it("takes a colour on marker alone", () => {
    // @ts-expect-error: only a marker takes a tag colour.
    render(<Badge variant="outline" color="red" />);
    // @ts-expect-error: nor is anything else's colour exact.
    render(<Badge variant="outline" exact />);
  });
});

describe("Badge intent", () => {
  // Something waits for the reader: the one status filled whole.
  it("fills warning whole, its words reversed out of it, and tints the others", () => {
    render(
      <>
        <Badge intent="success">Passed</Badge>
        <Badge intent="warning">Needs answer</Badge>
        <Badge intent="danger">Failed</Badge>
      </>,
    );
    expect(drawsOf("Needs answer", "background-color")).toBe(
      value("bg-warning", "background-color"),
    );
    expect(drawsOf("Needs answer", "color")).toBe(
      value("text-reversed", "color"),
    );
    for (const [text, status] of [
      ["Passed", "success"],
      ["Failed", "destructive"],
    ] as const) {
      expect(drawsOf(text, "background-color"), text).toBe(
        "var(--orz-badge-fill)",
      );
      expect(drawsOf(text, "color"), text).toBe("var(--orz-badge-ink)");
      expect(drawsOf(text, "--orz-primary"), text).toBe(`var(--orz-${status})`);
      expect(drawsOf(text, "--orz-badge-ink"), text).toBe(
        `var(--orz-${status}-ink)`,
      );
    }
    expect(drawsOf("Needs answer", "--orz-primary")).toBe("var(--orz-warning)");
  });

  // The three status variants are the intents' old names, drawn alike.
  const ALIAS = {
    success: "success",
    warning: "warning",
    danger: "destructive",
  } as const;

  for (const [intent, variant] of Object.entries(ALIAS) as [
    keyof typeof ALIAS,
    (typeof ALIAS)[keyof typeof ALIAS],
  ][]) {
    it(`draws ${intent} as variant="${variant}" did, and marks it`, () => {
      render(
        <>
          <Badge intent={intent}>new</Badge>
          <Badge variant={variant}>old</Badge>
        </>,
      );
      const now = screen.getByText("new");
      const before = screen.getByText("old");
      for (const property of ["background-color", "color", "outline-color"]) {
        for (const looks of [{}, { hover: true }, { focusVisible: true }])
          expect(
            partCascaded(now, property, looks),
            `${property} ${JSON.stringify(looks)}`,
          ).toBe(partCascaded(before, property, looks));
      }
      expect(readPart(now, "badge")).toEqual({ variant: "default", intent });
      expect(readPart(before, "badge")).toEqual({ variant, intent });
      // As links, under the pointer too, where the default look's fill gives way to the intent's.
      render(
        <>
          <Badge intent={intent} asChild>
            <a href="#new">new link</a>
          </Badge>
          <Badge variant={variant} asChild>
            <a href="#old">old link</a>
          </Badge>
        </>,
      );
      for (const looks of [{}, { hover: true }])
        expect(
          partDeclaration(
            screen.getByText("new link"),
            "background-color",
            looks,
          )?.selector,
          JSON.stringify(looks),
        ).toContain(`.orz-badge--intent-${intent}`);
      expect(
        partCascaded(screen.getByText("new link"), "background-color", {
          hover: true,
        }),
      ).toBe(
        partCascaded(screen.getByText("old link"), "background-color", {
          hover: true,
        }),
      );
      expect(partCascaded(now, "background-color")).not.toBe(
        value("bg-primary", "background-color"),
      );
    });
  }

  it("marks no intent on a badge without one", () => {
    render(<Badge variant="outline">plain</Badge>);
    const plain = screen.getByText("plain");
    expect(readPart(plain, "badge")).toEqual({ variant: "outline" });
    expect(plain.hasAttribute("data-intent")).toBe(false);
    expect(plain.hasAttribute("data-variant")).toBe(false);
  });

  it("takes an intent with the default variant alone", () => {
    // @ts-expect-error: an intent draws the badge itself, which only the default variant gives way to.
    render(<Badge variant="outline" intent="danger" />);
  });
});
