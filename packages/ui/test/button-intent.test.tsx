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
import { type DrawnQuery, drawn, partCascaded } from "./part-css.ts";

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

  it("reverses a filled button's words, and the light on its edge, out of the colour", () => {
    render(<Button intent="warning">Request changes</Button>);
    const button = screen.getByRole("button", { name: "Request changes" });
    // Both read the primary's foreground, which the intent stands its own in for.
    expect(buttonCascaded(button, "color")).toBe(
      drawnBy("text-primary-foreground", "color"),
    );
    expect(buttonCascaded(button, "--orz-primary-foreground")).toBe(
      drawnBy("text-reversed", "color"),
    );
  });

  // The face is the look's own, and the colour is in the words: the icon beside them, which has no
  // colour of its own, takes theirs.
  it.each([
    ["secondary", "bg-raised"],
    ["outline", undefined],
    ["ghost", undefined],
  ] as const)(
    "leaves a %s button its face, and writes its words and icon in the colour, held and open too",
    (variant, face) => {
      render(
        <Button variant={variant} intent="success">
          <svg aria-hidden />
          Approve
        </Button>,
      );
      const button = screen.getByRole("button", { name: "Approve" });
      expect(buttonCascaded(button, "background-color")).toBe(
        face && drawnBy(face, "background-color"),
      );
      // One with no face is washed or shaded in its states, and its words step toward the page's ink.
      // A raised face is lighter on a dark float alone, which hands down how far its words step.
      const ink = face
        ? "color-mix(in oklab,var(--orz-button-ink),var(--orz-foreground) var(--orz-raised-ink, 0%))"
        : "var(--orz-button-ink)";
      const lit = face ? ink : "var(--orz-button-ink-lit)";
      expect(buttonCascaded(button, "--orz-button-ink")).toBe(
        "var(--orz-success-ink)",
      );
      expect(buttonCascaded(button, "color")).toBe(ink);
      for (const state of [{ hover: true }, { active: true }])
        expect(
          buttonCascaded(button, "color", state),
          JSON.stringify(state),
        ).toBe(lit);
      button.setAttribute("aria-expanded", "true");
      expect(buttonCascaded(button, "color")).toBe(lit);
      // biome-ignore lint/style/noNonNullAssertion: the button holds an svg
      const icon = button.querySelector("svg")!;
      expect(buttonCascaded(icon, "color")).toBeUndefined();
    },
  );

  it("leaves a button without one in the primary", () => {
    render(<Button variant="secondary">Save draft</Button>);
    const button = screen.getByRole("button", { name: "Save draft" });
    expect(readPart(button, "button")?.intent).toBeUndefined();
    expect(buttonCascaded(button, "--orz-primary")).toBeUndefined();
  });

  // Every property the Button's CSS sets, in forty-nine states, read together in each: one at a
  // time, every rule was matched again for each property it sets, which on a busy machine ran past
  // fifteen seconds. It takes a second or two, and up to five there.
  it("draws destructive as the primary button in the danger intent", () => {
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
      drawn(buttonVariants({ intent: "danger" })),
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

  it("lays a breath of its colour on the chosen segment, and colours each icon, chosen or not", () => {
    render(<Verdict value="approve" />);
    const approve = segment("Approve");
    expect(readPart(approve, "segmented-control-item")?.intent).toBe("success");
    expect(partCascaded(approve, "--orz-primary")).toBe("var(--orz-success)");
    expect(partCascaded(segment("Reject"), "--orz-primary")).toBe(
      "var(--orz-destructive)",
    );
    expect(partCascaded(approve, "background-color")).toBe(
      chosen(
        "aria-pressed:bg-[var(--orz-color-current,color-mix(in_oklab,var(--orz-card),var(--orz-primary)_9%))]",
        "background-color",
      ),
    );
    expect(partCascaded(approve, "color")).toBe(
      chosen(
        "aria-pressed:text-[color-mix(in_oklab,var(--orz-success-ink),var(--orz-foreground)_var(--orz-raised-ink,0%))]",
        "color",
      ),
    );
    // Not chosen, its words are as quiet as any segment's; its icon says the verdict.
    expect(partCascaded(segment("Reject"), "color")).toBe(
      drawn("segmented-control-item", "text-muted-foreground", "color", {
        tag: "button",
      }),
    );
    for (const [name, classes] of [
      ["Approve", "[&_svg]:text-success-ink"],
      ["Reject", "[&_svg]:text-destructive-ink"],
    ])
      expect(partCascaded(icon(name), "color"), name).toBe(
        drawn("segmented-control-item", classes, "color", {
          tag: "button",
          inside: "svg",
        }),
      );
    // Without an intent it lends its icon nothing.
    const comment = segment("Comment");
    expect(readPart(comment, "segmented-control-item")?.intent).toBeUndefined();
    expect(partCascaded(comment, "--orz-primary")).toBeUndefined();
    expect(partCascaded(icon("Comment"), "color")).toBeUndefined();
  });

  it("stands a chosen segment without one as a block in the groove", () => {
    render(<Verdict value="comment" />);
    const comment = segment("Comment");
    expect(comment.getAttribute("aria-pressed")).toBe("true");
    for (const [property, classes] of [
      [
        "background-color",
        "aria-pressed:bg-[var(--orz-color-current,var(--orz-card))]",
      ],
      ["--tw-shadow", "aria-pressed:shadow-raised"],
      ["color", "aria-pressed:text-foreground"],
    ])
      expect(partCascaded(comment, property), property).toBe(
        chosen(classes, property),
      );
    // The rest lie in the groove with no face of their own.
    expect(partCascaded(segment("Reject"), "background-color")).toBeUndefined();
  });
});
