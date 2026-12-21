import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "../src/components/button.tsx";
import { ToolbarButton } from "../src/components/toolbar.tsx";
import { type ButtonQuery, buttonCascaded } from "./button-css.ts";
import { drawnBy } from "./drawn-by.ts";

// What `pressed-cue` sets, read off theme.css's utility rather than listed here.
const CUE = (() => {
  const theme = readFileSync(join(import.meta.dirname, "../theme.css"), "utf8");
  const body = /@utility pressed-cue \{([^}]*)\}/.exec(theme)?.[1] ?? "";
  return [...body.matchAll(/^\s*([\w-]+):/gm)].map((m) => m[1] as string);
})();

// At rest, and under the pointer and held down, where the class held too: Tailwind writes aria-*
// after those.
const STATES: ButtonQuery[] = [{}, { hover: true }, { active: true }];

/** What `el` draws, in each state, for each property `pressed-cue` sets. */
const looks = (el: Element) =>
  STATES.map((state) =>
    CUE.map((property) => buttonCascaded(el, property, state)),
  );

describe("a ghost button that stays on", () => {
  const cue = () =>
    STATES.map((state) =>
      CUE.map((property) =>
        drawnBy("aria-pressed:pressed-cue", property, {
          ...state,
          attributes: { "aria-pressed": "true" },
        }),
      ),
    );

  it("draws the held key from aria-pressed itself", () => {
    expect(CUE).toEqual(
      expect.arrayContaining(["background-color", "box-shadow"]),
    );
    render(
      <Button variant="ghost" aria-pressed>
        Wrap lines
      </Button>,
    );
    expect(looks(screen.getByRole("button", { name: "Wrap lines" }))).toEqual(
      cue(),
    );
  });

  it("draws it for a toolbar's command too, a ghost button by default", () => {
    render(
      <ToolbarButton aria-label="Wrap lines" aria-pressed>
        <svg aria-hidden />
      </ToolbarButton>,
    );
    expect(looks(screen.getByRole("button", { name: "Wrap lines" }))).toEqual(
      cue(),
    );
  });

  it("leaves the other variants' own looks alone", () => {
    render(
      <Button variant="outline" aria-pressed>
        Bold
      </Button>,
    );
    const bold = screen.getByRole("button", { name: "Bold" });
    const pressed = looks(bold);
    bold.removeAttribute("aria-pressed");
    expect(pressed).toEqual(looks(bold));
  });
});
