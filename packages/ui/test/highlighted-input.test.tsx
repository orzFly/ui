import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HighlightedInput } from "../src/components/highlighted-input.tsx";

/** The mirror renders whatever it is handed; these tests only need spans. */
const render1 = (value: string) => (
  <span className="text-primary">{value}</span>
);

function mount(value = "harness:codex") {
  const utils = render(
    <HighlightedInput
      value={value}
      onValueChange={() => {}}
      render={render1}
      aria-label="Search"
    />,
  );
  const input = utils.getByLabelText("Search") as HTMLInputElement;
  const mirror = utils.container.querySelector("[aria-hidden]") as HTMLElement;
  return { ...utils, input, mirror };
}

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
    expect(input.className).toContain("text-transparent");
    expect(input.className).toContain("caret-foreground");
    expect(mirror.getAttribute("aria-hidden")).toBe("true");
  });

  it("hands the two layers the same metrics", () => {
    // Anything that differs here moves one layer relative to the other, and
    // the caret then stands beside its character instead of on it.
    const { input, mirror } = mount();
    for (const cls of ["px-2.5", "py-1", "text-base", "md:text-ui"]) {
      expect(input.className).toContain(cls);
      expect(mirror.className).toContain(cls);
    }
  });

  it("clips one layer in, where a real input clips", () => {
    // On the mirror itself, `overflow` cuts at its padding box, so a scrolled
    // query keeps painting across the padding and over an icon in it
    // (T-268). A layer inside it cuts at the content box instead.
    const { mirror } = mount();
    const clip = mirror.querySelector(".overflow-hidden") as HTMLElement;
    expect(clip).not.toBeNull();
    expect(clip.parentElement).toBe(mirror);
    expect(mirror.className).not.toContain("overflow-hidden");
    // And it stays metric-free, or the two layers stop agreeing on where a
    // glyph lands and the caret ends up beside its character.
    for (const cls of ["px-", "py-", "p-", "text-", "border"]) {
      expect(clip.className).not.toContain(cls);
    }
  });

  it("swaps the layers while an IME is composing", () => {
    // Pre-commit text is drawn by the browser inside the input; a transparent
    // input would swallow it.
    const { input, mirror } = mount();
    fireEvent.compositionStart(input);
    expect(input.className).toContain("text-foreground");
    expect(input.className).not.toContain(" text-transparent");
    expect(mirror.className).toContain("[&_span]:text-transparent");

    fireEvent.compositionEnd(input);
    expect(input.className).toContain("text-transparent");
    expect(mirror.className).not.toContain("[&_span]:text-transparent");
  });

  it("marks an invalid or disabled input on the frame, where it shows", () => {
    // The input is transparent and the mirror paints its text, so a state
    // drawn on the input alone neither rings the field nor fades the text.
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
    for (const cls of [
      "has-aria-invalid:border-destructive",
      "has-aria-invalid:ring-1",
      "has-aria-invalid:ring-destructive",
      "has-[input:disabled]:cursor-not-allowed",
      "has-[input:disabled]:opacity-50",
      "raymond:has-[input:disabled]:opacity-100",
      // Each of the mirror's spans sets its own colour: the frame marks itself, and a rule
      // under a container query on the mark greys them (UI-508).
      "raymond:has-[input:disabled]:[--highlighted-input-disabled:1]",
      "[@container_style(--highlighted-input-disabled:1)]:[div&&&_span]:text-(--3d-shadow)",
    ]) {
      expect(frame.className.split(" ")).toContain(cls);
    }
    // Faded once, by the frame.
    expect(input.className).not.toContain("disabled:opacity-50");
  });

  it("leaves the selection to the page's own, which colours the text it covers", () => {
    expect(mount().input.className).not.toContain("selection:");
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
