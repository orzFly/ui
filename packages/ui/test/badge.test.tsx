import { TAG_FILL } from "@orz/themes";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Badge } from "../src/components/badge.tsx";

const plainMarker = () => {
  render(<Badge variant="marker">plain</Badge>);
  return screen.getByText("plain").className;
};

describe("Badge", () => {
  it("draws marker in the module marker's colours, its fill kept under raymond's static edge", () => {
    render(<Badge variant="marker">3</Badge>);
    const badge = screen.getByText("3");
    expect(badge.dataset.variant).toBe("marker");
    const classes = badge.className.split(/\s+/);
    expect(classes).toEqual(
      expect.arrayContaining([
        "bg-marker",
        "text-primary",
        "border-primary/35",
        "raymond:shadow-[inset_1px_1px_var(--3d-shadow),inset_-1px_-1px_var(--3d-highlight)]",
        "raymond:bg-marker",
        "raymond:dark:bg-marker",
      ]),
    );
    expect(classes).not.toContain("raymond:bg-transparent");
    expect(classes).not.toContain("raymond:dark:bg-transparent");
  });

  it("draws a named tag colour from the theme's token", () => {
    render(
      <Badge variant="marker" color="red">
        bug
      </Badge>,
    );
    const badge = screen.getByText("bug");
    expect(badge.dataset.variant).toBe("marker");
    expect(badge.dataset.color).toBe("red");
    expect(badge.style.getPropertyValue("--tag-ink")).toBe("var(--tag-red)");
    const classes = badge.className.split(/\s+/);
    expect(classes).toEqual(
      expect.arrayContaining([
        "text-(color:--tag-ink)!",
        "border-(color:--tag-ink)/35",
        "raymond:bg-transparent",
        "raymond:text-inherit!",
        "raymond:before:bg-(color:--tag-ink)",
      ]),
    );
    expect(classes).not.toContain("bg-marker");
    expect(classes).not.toContain("text-primary");
    expect(classes.some((c) => c.startsWith("raymond:shadow-[inset"))).toBe(
      false,
    );
  });

  it("mixes its fill into the page by the theme's tag fill share", () => {
    render(
      <Badge variant="marker" color="blue">
        docs
      </Badge>,
    );
    const classes = screen.getByText("docs").className;
    expect(classes).toContain(
      `bg-[color-mix(in_oklab,var(--tag-ink)_${TAG_FILL.light * 100}%,var(--background))]`,
    );
    expect(classes).toContain(
      `dark:bg-[color-mix(in_oklab,var(--tag-ink)_${TAG_FILL.dark * 100}%,var(--background))]`,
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
    expect(badge.style.getPropertyValue("--tag-ink")).toMatch(/^color-mix\(/);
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
    expect(badge.style.getPropertyValue("--tag-ink")).toBe("");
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
    expect(badge.style.getPropertyValue("--tag-ink")).toBe("var(--tag-teal)");
  });

  // An empty swatch's baseline is its bottom edge, and as the first flex item it would set the
  // badge's: a tag in running text sat 1px off the line. A kept space on a line as tall as the
  // swatch's inside puts its baseline on the name's.
  it("gives a tag's swatch and dot the name's baseline", () => {
    render(
      <>
        <Badge variant="marker" color="red">
          marker
        </Badge>
        <Badge variant="dot" color="red">
          dot
        </Badge>
        <Badge variant="dot">plain dot</Badge>
      </>,
    );
    const classes = (text: string) =>
      screen.getByText(text).className.split(/\s+/);
    expect(classes("marker")).toEqual(
      expect.arrayContaining([
        "raymond:before:size-[9px]",
        "raymond:before:whitespace-pre",
        "raymond:before:leading-[7px]",
        "raymond:before:content-['_']",
      ]),
    );
    for (const dot of ["dot", "plain dot"])
      expect(classes(dot)).toEqual(
        expect.arrayContaining([
          "before:size-1.5",
          "before:whitespace-pre",
          "before:leading-1.5",
          "before:content-['_']",
          "raymond:before:size-[9px]",
          "raymond:before:leading-[7px]",
        ]),
      );
  });

  // A dot's name is among an item's own words and is set as they are, in their colour as raymond
  // had it from the start: the colour, a tag's or the accent's, is the dot's alone.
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
    const classes = (text: string) =>
      screen.getByText(text).className.split(/\s+/);
    const textColours = (text: string) =>
      classes(text).filter(
        (c) => /(^|:)text-/.test(c) && !/(^|:)text-\[length:/.test(c),
      );
    for (const text of ["named", "value", "exact", "plain"]) {
      expect(textColours(text)).toEqual([]);
      expect(classes(text)).toEqual(
        expect.arrayContaining([
          "text-[length:inherit]",
          "font-[weight:inherit]",
        ]),
      );
      expect(classes(text)).not.toContain("text-ui-xs");
      expect(classes(text)).not.toContain("font-medium");
    }
    for (const text of ["named", "value", "exact"])
      expect(classes(text)).toContain("before:bg-(color:--tag-ink)");
    expect(classes("plain")).toContain("before:bg-primary");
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
    expect(bug.style.getPropertyValue("--tag-ink")).toBe("#d73a4a");
    expect(screen.getByText("pale").style.getPropertyValue("--tag-ink")).toBe(
      "oklch(0.97 0.01 90)",
    );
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
    expect(screen.getByText("named").style.getPropertyValue("--tag-ink")).toBe(
      "var(--tag-red)",
    );
    const odd = screen.getByText("odd");
    expect(odd.style.getPropertyValue("--tag-ink")).toBe("");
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
      expect(now.className).toBe(before.className);
      expect(now.dataset.intent).toBe(intent);
      expect(before.dataset.intent).toBe(intent);
      expect(now.dataset.variant).toBe("default");
      expect(before.dataset.variant).toBe(variant);
      expect(now.className.split(/\s+/)).not.toContain("bg-primary");
    });
  }

  it("marks no intent on a badge without one", () => {
    render(<Badge variant="outline">plain</Badge>);
    expect(screen.getByText("plain").hasAttribute("data-intent")).toBe(false);
  });

  it("takes an intent with the default variant alone", () => {
    // @ts-expect-error: an intent is drawn as a tint, which only the default variant gives way to.
    render(<Badge variant="outline" intent="danger" />);
  });
});
