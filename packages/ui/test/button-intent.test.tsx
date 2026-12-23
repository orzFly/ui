import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button, buttonVariants } from "../src/components/button.tsx";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "../src/components/segmented-control.tsx";
import { readPart } from "../src/names/index.ts";
import {
  type ButtonQuery,
  buttonCascaded,
  buttonDeclarations,
} from "./button-css.ts";
import { rulesOf } from "./cascade.ts";
import { compiledParts } from "./compiled-selectors.ts";
import { drawnBy } from "./drawn-by.ts";
import {
  type DrawnQuery,
  drawn,
  partCascaded,
  partDeclaration,
} from "./part-css.ts";

// Every property the Button's CSS sets, padding and margin as the sides the cascade reads them
// by. Read as the file loads: `compiledParts` compiles every look in src/css/, which takes longer
// with each look that joins, and inside a test it ran into the test's timeout.
const BUTTON_PROPERTIES = [
  ...new Set(
    ["button.base.css", "button.css"].flatMap((file) =>
      rulesOf(compiledParts().get(file) ?? "").flatMap((rule) =>
        Object.keys(rule.declarations).flatMap((property) => {
          const box = /^(padding|margin)(?:-|$)/.exec(property)?.[1];
          return box
            ? ["top", "right", "bottom", "left"].map((s) => `${box}-${s}`)
            : [property];
        }),
      ),
    ),
  ),
];

describe("a button's intent", () => {
  it("stands the status colour in for the primary", () => {
    render(<Button intent="success">Approve</Button>);
    const button = screen.getByRole("button", { name: "Approve" });
    expect(readPart(button, "button")?.intent).toBe("success");
    expect(buttonCascaded(button, "--orz-primary")).toBe("var(--orz-success)");
  });

  it("names the destructive colour danger", () => {
    render(
      <Button variant="secondary" intent="danger">
        Reject
      </Button>,
    );
    expect(
      buttonCascaded(
        screen.getByRole("button", { name: "Reject" }),
        "--orz-primary",
      ),
    ).toBe("var(--orz-destructive)");
  });

  it("reverses a filled button's words out of the colour, not the primary's foreground", () => {
    render(<Button intent="warning">Request changes</Button>);
    const color = buttonCascaded(
      screen.getByRole("button", { name: "Request changes" }),
      "color",
    );
    expect(color).toBe(drawnBy("text-reversed", "color"));
    expect(color).not.toBe(drawnBy("text-primary-foreground", "color"));
  });

  it("keeps an outline key grey, its icon in the colour and its words in the colour's ink", () => {
    render(
      <Button variant="outline" intent="success">
        <svg aria-hidden />
        Approve
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Approve" });
    const hover = { hover: true } as const;
    expect(buttonCascaded(button, "background-color")).toBe(
      drawnBy("bg-key", "background-color"),
    );
    expect(buttonCascaded(button, "color")).toBe(
      drawnBy("text-tint-ink", "color"),
    );
    expect(buttonCascaded(button, "color", hover)).toBe(
      drawnBy("hover:text-tint-ink", "color", hover),
    );
    expect(buttonCascaded(button, "color", hover)).not.toBe(
      drawnBy("hover:text-foreground", "color", hover),
    );
    // biome-ignore lint/style/noNonNullAssertion: the button holds an svg
    const icon = button.querySelector("svg")!;
    expect(buttonCascaded(icon, "color")).toBe(
      drawnBy("[&_svg]:text-primary", "color", { inside: "svg" }),
    );
  });

  it("leaves a button without one in the primary", () => {
    render(<Button variant="secondary">Save draft</Button>);
    const button = screen.getByRole("button", { name: "Save draft" });
    expect(readPart(button, "button")?.intent).toBeUndefined();
    expect(buttonCascaded(button, "--orz-primary")).toBeUndefined();
  });

  // Every property the Button's CSS sets, in forty-nine states, read together in each: one at a
  // time, every rule was matched again for each property it sets, which on a busy machine ran past
  // fifteen seconds. It takes a second or two, and up to five there.
  it("draws destructive as the secondary button in the danger intent", () => {
    const properties = BUTTON_PROPERTIES;
    expect(properties).toEqual(
      expect.arrayContaining([
        "--orz-primary",
        "background-color",
        "padding-left",
      ]),
    );
    const states: ButtonQuery[] = [
      {},
      { hover: true },
      { active: true },
      { hover: true, active: true },
      { focusVisible: true },
      { touch: true },
      { touch: true, active: true },
    ];
    const attributes = [
      {},
      { "aria-expanded": "true" },
      { "aria-pressed": "true" },
      { "aria-invalid": "true" },
      { "aria-current": "page" },
      { "aria-haspopup": "menu", "aria-expanded": "true" },
      { disabled: "" },
    ];
    /** What a button of `classes` draws, on itself, its icon and its hit area, in every state. */
    const drawn = (classes: string) => {
      const button = document.createElement("button");
      button.className = classes;
      const icon = button.appendChild(
        document.createElementNS("http://www.w3.org/2000/svg", "svg"),
      );
      document.body.append(button);
      const out: Record<string, string> = {};
      for (const set of attributes) {
        for (const [name, value] of Object.entries(set))
          button.setAttribute(name, value);
        for (const state of states) {
          const at = `${JSON.stringify(set)} ${JSON.stringify(state)}`;
          for (const [what, el, after] of [
            ["", button, false],
            [" svg", icon, false],
            [" ::after", button, true],
          ] as const) {
            const won = buttonDeclarations(el, properties, { ...state, after });
            for (const [property, { value }] of won)
              out[`${at}${what} ${property}`] = value;
          }
        }
        for (const name of Object.keys(set)) button.removeAttribute(name);
      }
      button.remove();
      return out;
    };
    expect(drawn(buttonVariants({ variant: "destructive" }))).toEqual(
      drawn(buttonVariants({ variant: "secondary", intent: "danger" })),
    );
  });
});

describe("a segment's intent", () => {
  function Verdict({ value }: { value: string }) {
    return (
      <SegmentedControl aria-label="Verdict" defaultValue={value}>
        <SegmentedControlItem value="approve" intent="success">
          <svg aria-hidden />
          Approve
        </SegmentedControlItem>
        <SegmentedControlItem value="reject" intent="danger">
          <svg aria-hidden />
          Reject
        </SegmentedControlItem>
        <SegmentedControlItem value="comment">
          <svg aria-hidden />
          Comment
        </SegmentedControlItem>
      </SegmentedControl>
    );
  }
  const segment = (name: string) => screen.getByRole("button", { name });
  // biome-ignore lint/style/noNonNullAssertion: each segment holds an svg
  const icon = (name: string) => segment(name).querySelector("svg")!;
  /** What `classes` draw on a bare segment, chosen. */
  const chosen = (classes: string, property: string, query: DrawnQuery = {}) =>
    drawn("segmented-control-item", classes, property, {
      tag: "button",
      attributes: { "aria-pressed": "true" },
      ...query,
    });

  it("holds the chosen segment in its colour's tint, and colours the others' icons", () => {
    render(<Verdict value="approve" />);
    const approve = segment("Approve");
    expect(readPart(approve, "segmented-control-item")?.intent).toBe("success");
    expect(partCascaded(approve, "--orz-primary")).toBe("var(--orz-success)");
    expect(partCascaded(segment("Reject"), "--orz-primary")).toBe(
      "var(--orz-destructive)",
    );
    // Chosen, in the colour's tint, edged further into it, its words the colour's ink: not the
    // grey held key.
    expect(partCascaded(approve, "background-color")).toBe(
      chosen("aria-pressed:bg-tint-chosen", "background-color"),
    );
    expect(partCascaded(approve, "background-color")).not.toBe(
      chosen("aria-pressed:bg-key-held", "background-color"),
    );
    expect(partCascaded(approve, "border-color")).toBe(
      chosen("aria-pressed:border-tint-held-edge", "border-color"),
    );
    expect(partCascaded(approve, "color")).toBe(
      chosen("aria-pressed:text-tint-ink", "color"),
    );
    // At rest a segment with an intent stays a grey key, its icon in the colour; chosen, its
    // icon takes the words' ink.
    expect(partCascaded(segment("Reject"), "--orz-segment-rest")).toBe(
      drawn(
        "segmented-control-item",
        "not-aria-pressed:[--orz-segment-rest:1]",
        "--orz-segment-rest",
        { tag: "button" },
      ),
    );
    // Over a colour the caller wrote on the icon.
    icon("Reject").setAttribute("class", "[&&]:text-muted-foreground");
    expect(partDeclaration(icon("Reject"), "color")).toMatchObject({
      value: drawn("segmented-control-item", "[&_svg]:text-primary", "color", {
        tag: "button",
        inside: "svg",
      }),
      layer: "utilities",
    });
    expect(partCascaded(approve, "--orz-segment-rest")).toBeUndefined();
    expect(partCascaded(icon("Approve"), "color")).toBeUndefined();
    // Without an intent, at rest, it lends its icon nothing.
    const comment = segment("Comment");
    expect(readPart(comment, "segmented-control-item")?.intent).toBeUndefined();
    expect(partCascaded(comment, "--orz-primary")).toBeUndefined();
    expect(partCascaded(comment, "--orz-segment-rest")).toBeUndefined();
    expect(partCascaded(icon("Comment"), "color")).toBeUndefined();
  });

  it("holds a chosen segment without one as a grey key", () => {
    render(<Verdict value="comment" />);
    const comment = segment("Comment");
    expect(comment.getAttribute("aria-pressed")).toBe("true");
    for (const [property, classes] of [
      ["background-color", "aria-pressed:bg-key-held"],
      ["border-color", "aria-pressed:border-key-held-edge"],
    ])
      expect(partCascaded(comment, property), property).toBe(
        chosen(classes, property),
      );
    // Nothing of the tint.
    expect(partCascaded(comment, "color")).toBe(
      drawn("segmented-control-item", "text-foreground", "color", {
        tag: "button",
      }),
    );
  });
});
