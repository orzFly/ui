import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HighlightedInput } from "../src/components/highlighted-input.tsx";
import { readPart } from "../src/names/index.ts";
import { compiledParts } from "./compiled-selectors.ts";
import { drawn, type PartLooks, partCascaded } from "./part-css.ts";

// Compiled as the file loads: `compiledParts` compiles every look in src/css/, which takes longer
// with each look that joins, and inside a test it runs into the test's timeout.
const COMPILED = compiledParts();

/** The mirror renders whatever it is handed; these tests only need spans. */
const render1 = (value: string) => (
  <span className="text-primary">{value}</span>
);

function mount(value = "harness:codex", padding?: string) {
  const utils = render(
    <HighlightedInput
      value={value}
      onValueChange={() => {}}
      render={render1}
      aria-label="Search"
      padding={padding}
    />,
  );
  const input = utils.getByLabelText("Search") as HTMLInputElement;
  const mirror = utils.container.querySelector("[aria-hidden]") as HTMLElement;
  return { ...utils, input, mirror };
}

/** What decides where a glyph lands, under each pointer and at each width. */
const METRICS = "px-2.5 py-1 text-base md:text-ui touch:text-base";
const METRIC_PROPERTIES = [
  "padding-left",
  "padding-right",
  "padding-top",
  "padding-bottom",
  "font-size",
  "line-height",
];
const LOOKS: PartLooks[] = [
  {},
  { wide: true },
  { touch: true },
  { touch: true, wide: true },
];

describe("HighlightedInput", () => {
  it("still calls the caller's own caret-moving handlers", () => {
    const handlers = {
      onClick: vi.fn(),
      onKeyUp: vi.fn(),
      onSelect: vi.fn(),
      onScroll: vi.fn(),
    };
    const utils = render(
      <HighlightedInput
        value="x"
        onValueChange={() => {}}
        render={render1}
        aria-label="Search"
        {...handlers}
      />,
    );
    const input = utils.getByLabelText("Search");
    fireEvent.click(input);
    fireEvent.keyUp(input, { key: "a" });
    fireEvent.select(input);
    fireEvent.scroll(input);
    for (const handler of Object.values(handlers)) {
      expect(handler).toHaveBeenCalled();
    }
  });

  it("paints the string through the mirror and keeps the input transparent", () => {
    const { input, mirror } = mount();
    expect(mirror.textContent).toBe("harness:codex");
    expect(readPart(mirror, "highlighted-input-mirror")).not.toBeNull();
    expect(readPart(input, "highlighted-input-field")).not.toBeNull();
    expect(partCascaded(input, "color")).toBe(
      drawn("highlighted-input-field", "text-transparent", "color"),
    );
    expect(partCascaded(input, "caret-color")).toBe(
      drawn("highlighted-input-field", "caret-foreground", "caret-color"),
    );
    expect(mirror.getAttribute("aria-hidden")).toBe("true");
  });

  it.each([
    ["its own padding", undefined],
    ["a caller's padding", "pl-7"],
  ])("hands the two layers the same metrics, with %s", (_name, padding) => {
    // Anything that differs here moves one layer relative to the other, and
    // the caret then stands beside its character instead of on it.
    const { input, mirror } = mount(undefined, padding);
    const classes = padding ? `${METRICS} ${padding}` : METRICS;
    for (const looks of LOOKS) {
      for (const property of METRIC_PROPERTIES) {
        const want = drawn(
          "highlighted-input-mirror",
          classes,
          property,
          looks,
        );
        const at = `${property} ${JSON.stringify(looks)}`;
        expect(partCascaded(mirror, property, looks), at).toBe(want);
        expect(partCascaded(input, property, looks), at).toBe(want);
      }
    }
  });

  it("clips one layer in, where a real input clips", () => {
    // On the mirror itself, `overflow` cuts at its padding box, so a scrolled
    // query keeps painting across the padding and over an icon in it
    // (T-268). A layer inside it cuts at the content box instead.
    const { mirror } = mount();
    const clip = mirror.firstElementChild as HTMLElement;
    expect(readPart(clip, "highlighted-input-clip")).not.toBeNull();
    expect(partCascaded(clip, "overflow")).toBe("hidden");
    expect(partCascaded(mirror, "overflow")).toBeUndefined();
    // And it stays metric-free, as does the line inside it, or the two layers
    // stop agreeing on where a glyph lands and the caret ends up beside its
    // character.
    const line = clip.firstElementChild as HTMLElement;
    expect(readPart(line, "highlighted-input-text")).not.toBeNull();
    for (const el of [clip, line]) {
      for (const looks of LOOKS) {
        for (const property of [
          ...METRIC_PROPERTIES,
          "border-width",
          "letter-spacing",
        ]) {
          expect(
            partCascaded(el, property, looks),
            `${property} ${JSON.stringify(looks)}`,
          ).toBeUndefined();
        }
      }
    }
  });

  it("swaps the layers while an IME is composing", () => {
    // Pre-commit text is drawn by the browser inside the input; a transparent
    // input would swallow it.
    const { input, mirror } = mount();
    const color = (classes: string) =>
      drawn("highlighted-input-field", classes, "color");
    fireEvent.compositionStart(input);
    expect(input.hasAttribute("data-composing")).toBe(true);
    expect(partCascaded(input, "color")).toBe(color("text-foreground"));
    // Over the colour each of the caller's spans sets with a utility.
    const span = mirror.querySelector(".text-primary") as Element;
    expect(partCascaded(span, "color")).toBe(color("text-transparent"));

    fireEvent.compositionEnd(input);
    expect(input.hasAttribute("data-composing")).toBe(false);
    expect(partCascaded(input, "color")).toBe(color("text-transparent"));
    expect(mirror.hasAttribute("data-composing")).toBe(false);
    expect(partCascaded(span, "color")).toBe(color("text-primary"));
  });

  it("marks an invalid or disabled input on the frame, where it shows", () => {
    // The input is transparent and the mirror paints its text, so a state
    // drawn on the input alone neither marks the field nor quiets the text.
    const utils = render(
      <HighlightedInput
        value="from:ci"
        onValueChange={() => {}}
        render={render1}
        aria-label="Search"
        aria-invalid
        disabled
      />,
    );
    const frame = utils.container.querySelector(
      "[data-slot=highlighted-input]",
    ) as HTMLElement;
    const input = utils.getByLabelText("Search") as HTMLInputElement;
    expect(frame.querySelector("[aria-invalid=true]")).toBe(input);
    expect(input.disabled).toBe(true);
    const part = "highlighted-input";
    expect(partCascaded(frame, "--tw-inset-ring-shadow")).toBe(
      drawn(part, "inset-ring-[1.5px]", "--tw-inset-ring-shadow"),
    );
    expect(partCascaded(frame, "--tw-inset-ring-color")).toBe(
      drawn(part, "inset-ring-destructive/45", "--tw-inset-ring-color"),
    );
    expect(partCascaded(frame, "cursor")).toBe("not-allowed");
    // The caller's spans keep their own colours, which the frame's quiet ink does not reach: the
    // mirror fades, and neither layer twice.
    const mirror = frame.querySelector(
      "[data-slot=highlighted-input-mirror]",
    ) as HTMLElement;
    expect(partCascaded(mirror, "opacity")).toBe(
      drawn("highlighted-input-mirror", "opacity-60", "opacity"),
    );
    expect(partCascaded(frame, "opacity")).toBeUndefined();
    expect(partCascaded(input, "opacity")).toBeUndefined();
  });

  it("draws a valid, enabled input's frame with the field's rim, unfaded", () => {
    const { container } = mount();
    const frame = container.querySelector(
      "[data-slot=highlighted-input]",
    ) as HTMLElement;
    expect(partCascaded(frame, "--tw-inset-ring-color")).toBe(
      drawn(
        "highlighted-input",
        "inset-ring-field-edge",
        "--tw-inset-ring-color",
      ),
    );
    expect(partCascaded(frame, "opacity")).toBeUndefined();
  });

  it("leaves the selection to the page's own, which colours the text it covers", () => {
    const { input, mirror } = mount();
    for (const el of [input, mirror])
      expect(el.className).not.toContain("selection:");
    expect(COMPILED.get("highlighted-input.css")).not.toContain("::selection");
  });

  it("reports where the caret is", () => {
    const seen: number[] = [];
    const utils = render(
      <HighlightedInput
        value="harness:codex"
        onValueChange={() => {}}
        render={render1}
        onCaretChange={(p) => seen.push(p.caret)}
        aria-label="Search"
      />,
    );
    const input = utils.getByLabelText("Search") as HTMLInputElement;
    input.setSelectionRange(8, 8);
    fireEvent.select(input);
    expect(seen.at(-1)).toBe(8);
  });
});

// Reading scrollLeft forces a layout of the page, and a header's search box
// re-renders with every query its suggestions watch landing.
describe("HighlightedInput layout reads", () => {
  it("reads scrollLeft again only when focused or after its value changed", () => {
    const reads = vi.fn(() => 0);
    const spy = vi
      .spyOn(HTMLInputElement.prototype, "scrollLeft", "get")
      .mockImplementation(reads);
    const box = (value: string, placeholder: string) => (
      <HighlightedInput
        value={value}
        onValueChange={() => {}}
        render={render1}
        aria-label="Search"
        placeholder={placeholder}
      />
    );
    const utils = render(box("is:open", "a"));
    const first = reads.mock.calls.length;
    expect(first).toBeGreaterThan(0);

    utils.rerender(box("is:open", "b"));
    expect(reads.mock.calls.length).toBe(first);

    utils.rerender(box("is:closed", "b"));
    expect(reads.mock.calls.length).toBeGreaterThan(first);

    const afterValue = reads.mock.calls.length;
    (utils.getByLabelText("Search") as HTMLInputElement).focus();
    utils.rerender(box("is:closed", "c"));
    expect(reads.mock.calls.length).toBeGreaterThan(afterValue);
    spy.mockRestore();
  });
});
