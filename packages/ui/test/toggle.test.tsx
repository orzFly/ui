import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Badge } from "../src/components/badge.tsx";
import { Toggle } from "../src/components/toggle.tsx";
import { readPart } from "../src/names/index.ts";
import {
  type DrawnQuery,
  drawn,
  type PartQuery,
  partCascaded,
  partDeclaration,
  partPx,
  px,
} from "./part-css.ts";

// What a toggle draws, read from its CSS (css/toggle.css, css/toggle.base.css) and held to the
// classes it was written in: a value as orz's Tailwind compiles that class. Each state is read
// on a toggle rendered in it, never one rerendered into it.

const PRESSED: DrawnQuery = { attributes: { "aria-pressed": "true" } };

/** What the cascade gives `property` of the toggle named `name`. */
const drawsOf = (name: string, property: string, looks: PartQuery = {}) =>
  partCascaded(screen.getByRole("button", { name }), property, looks);

describe("Toggle", () => {
  it("is a block at rest, raised under the pointer and sunk while held", () => {
    render(<Toggle>#ci</Toggle>);
    const toggle = screen.getByRole("button", { name: "#ci" });
    expect(readPart(toggle, "toggle")).toEqual({});
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    for (const [classes, property] of [
      ["bg-raised", "background-color"],
      ["shadow-raised", "--tw-shadow"],
      ["rounded-chip", "border-radius"],
      ["px-2", "padding-left"],
      ["text-ui-sm", "font-size"],
    ])
      expect(drawsOf("#ci", property), classes).toBe(
        drawn("toggle", classes, property),
      );
    for (const [classes, property] of [
      ["hover:bg-raised-hover", "background-color"],
      ["hover:shadow-raised-hover", "--tw-shadow"],
      ["hover:text-foreground", "color"],
    ])
      expect(drawsOf("#ci", property, { hover: true }), classes).toBe(
        drawn("toggle", classes, property, { hover: true }),
      );
    for (const [classes, property] of [
      ["active:bg-pressed", "background-color"],
      ["active:shadow-pressed", "--tw-shadow"],
      ["active:translate-y-(--orz-translate-press)", "--tw-translate-y"],
    ])
      expect(drawsOf("#ci", property, { active: true }), classes).toBe(
        drawn("toggle", classes, property, { active: true }),
      );
    expect(drawsOf("#ci", "outline-color", { focusVisible: true })).toBe(
      drawn("toggle", "focus-visible:focus-ring", "outline-color", {
        focusVisible: true,
      }),
    );
    expect(partPx(toggle, "height")).toBe(
      px(drawn("toggle", "h-control-xs", "height")),
    );
  });

  it("stays sunk while on, under the pointer too, its words the foreground", () => {
    render(<Toggle defaultPressed>#fetch</Toggle>);
    expect(
      screen
        .getByRole("button", { name: "#fetch" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    for (const looks of [{}, { hover: true }] as const)
      for (const [classes, property] of [
        ["aria-pressed:bg-pressed", "background-color"],
        ["aria-pressed:text-foreground", "color"],
        ["aria-pressed:shadow-pressed", "--tw-shadow"],
      ])
        expect(drawsOf("#fetch", property, looks), classes).toBe(
          drawn("toggle", classes, property, { ...PRESSED, ...looks }),
        );
  });

  it("is faint and takes no pointer while disabled", () => {
    render(<Toggle disabled>#perf</Toggle>);
    const disabled: DrawnQuery = {
      tag: "button",
      attributes: { disabled: "" },
    };
    expect(drawsOf("#perf", "opacity")).toBe(
      drawn("toggle", "disabled:opacity-50", "opacity", disabled),
    );
    expect(drawsOf("#perf", "pointer-events")).toBe(
      drawn(
        "toggle",
        "disabled:pointer-events-none",
        "pointer-events",
        disabled,
      ),
    );
  });

  it("sizes an icon to its text, and leaves one its own class sizes, or a badge in it does", () => {
    render(
      <Toggle>
        <svg data-testid="plain" />
        <svg data-testid="sized" className="size-5" />
        <Badge variant="secondary">
          <svg data-testid="badged" />3
        </Badge>
        #ci
      </Toggle>,
    );
    const plain = screen.getByTestId("plain");
    for (const side of ["width", "height"])
      expect(partCascaded(plain, side), side).toBe(
        drawn("toggle", "[&_svg:not([class*='size-'])]:size-3.5", side, {
          inside: "svg",
        }),
      );
    for (const [classes, property] of [
      ["[&_svg]:pointer-events-none", "pointer-events"],
      ["[&_svg]:shrink-0", "flex-shrink"],
    ])
      expect(partCascaded(plain, property), classes).toBe(
        drawn("toggle", classes, property, { inside: "svg" }),
      );
    const sized = screen.getByTestId("sized");
    expect(partCascaded(sized, "width", { utilities: false })).toBeUndefined();
    expect(partDeclaration(sized, "width")?.layer).toBe("utilities");
    // The badge's own icon size weighs more than the toggle's, which is about any svg in it.
    expect(
      partCascaded(screen.getByTestId("badged"), "width", { utilities: false }),
    ).toBe(drawn("badge", "[&>svg]:size-3", "width", { inside: "svg" }));
  });
});
