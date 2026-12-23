import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render } from "@testing-library/react";
import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "../src/components/dialog.tsx";
import {
  TOOLTIP_DELAY_MS,
  TOOLTIP_SKIP_DELAY_MS,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../src/components/tooltip.tsx";

const shown = () =>
  [...document.querySelectorAll('[data-slot="tooltip-content"]')]
    .filter((el) => el.getAttribute("data-state") !== "closed")
    .map((el) => el.firstChild?.textContent);

const content = () =>
  document.querySelector<HTMLElement>('[data-slot="tooltip-content"]');

const button = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("button")].find(
    (el) => el.textContent === name,
  ) as HTMLElement;

/** A mouse resting on a trigger, then leaving it, as Radix hears them. */
const hover = (name: string) =>
  fireEvent.pointerMove(button(name), { pointerType: "mouse" });
const leave = (name: string) =>
  fireEvent.pointerLeave(button(name), {
    pointerType: "mouse",
    clientX: 900,
    clientY: 900,
  });
const wait = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

function Tip({
  name,
  ...props
}: { name: string } & React.ComponentProps<typeof Tooltip>) {
  return (
    <Tooltip {...props}>
      <TooltipTrigger asChild>
        <button type="button">{name}</button>
      </TooltipTrigger>
      <TooltipContent>{`${name} it`}</TooltipContent>
    </Tooltip>
  );
}

function Row({ children }: { children?: React.ReactNode }) {
  return (
    <TooltipProvider>
      <Tip name="Archive" />
      <Tip name="Delete" />
      {children}
    </TooltipProvider>
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("a tooltip's timing (UI-518)", () => {
  it("opens once the pointer has rested on its trigger for the delay", () => {
    render(<Row />);
    hover("Archive");
    wait(TOOLTIP_DELAY_MS - 1);
    expect(shown()).toEqual([]);
    wait(1);
    expect(shown()).toEqual(["Archive it"]);
  });

  it("stays shut for a pointer that only passes over its trigger", () => {
    render(<Row />);
    hover("Archive");
    wait(TOOLTIP_DELAY_MS / 2);
    leave("Archive");
    wait(TOOLTIP_DELAY_MS * 2);
    expect(shown()).toEqual([]);
  });

  it("opens the next trigger's at once while one is open", () => {
    render(<Row />);
    hover("Archive");
    wait(TOOLTIP_DELAY_MS);
    leave("Archive");
    hover("Delete");
    expect(shown()).toEqual(["Delete it"]);
  });

  it("opens the next at once for a while after one closes, then waits again", () => {
    render(<Row />);
    hover("Archive");
    wait(TOOLTIP_DELAY_MS);
    leave("Archive");
    expect(shown()).toEqual([]);
    wait(TOOLTIP_SKIP_DELAY_MS - 1);
    hover("Delete");
    expect(shown()).toEqual(["Delete it"]);

    leave("Delete");
    wait(TOOLTIP_SKIP_DELAY_MS);
    hover("Archive");
    expect(shown()).toEqual([]);
    wait(TOOLTIP_DELAY_MS);
    expect(shown()).toEqual(["Archive it"]);
  });

  it("opens at once on the keyboard's focus", () => {
    render(<Row />);
    act(() => button("Archive").focus());
    expect(shown()).toEqual(["Archive it"]);
  });

  it("shares a provider it is nested in, so the next skips the delay across them", () => {
    render(
      <Row>
        <TooltipProvider>
          <Tip name="Reply" />
        </TooltipProvider>
      </Row>,
    );
    hover("Archive");
    wait(TOOLTIP_DELAY_MS);
    leave("Archive");
    hover("Reply");
    expect(shown()).toEqual(["Reply it"]);
  });

  it("keeps a nested provider's own timing when it is given one", () => {
    render(
      <Row>
        <TooltipProvider delayDuration={TOOLTIP_DELAY_MS * 3}>
          <Tip name="Reply" />
        </TooltipProvider>
      </Row>,
    );
    hover("Archive");
    wait(TOOLTIP_DELAY_MS);
    leave("Archive");
    hover("Reply");
    wait(TOOLTIP_DELAY_MS * 3 - 1);
    expect(shown()).toEqual([]);
    wait(1);
    expect(shown()).toEqual(["Reply it"]);
  });
});

// Not `new URL(…, import.meta.url)`: under happy-dom `URL` is the window's class, which
// node:fs refuses as a file URL.
const STYLES = readFileSync(
  join(import.meta.dirname, "../src/css/tooltip.base.css"),
  "utf8",
)
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\s+/g, " ")
  .replace(/\( /g, "(")
  .replace(/ \)/g, ")");

const WRAPPER =
  "[data-radix-popper-content-wrapper]:has(> .orz-tooltip-content:not([data-hoverable]))";

describe("a tooltip's content and the pointer (UI-518)", () => {
  it("closes as the pointer leaves its trigger, and is not marked as one the pointer reaches", () => {
    render(<Row />);
    hover("Archive");
    wait(TOOLTIP_DELAY_MS);
    expect(content()?.hasAttribute("data-hoverable")).toBe(false);
    leave("Archive");
    expect(shown()).toEqual([]);
  });

  it("takes no pointer, nor does the wrapper Radix places it in", () => {
    render(<Row />);
    hover("Archive");
    wait(TOOLTIP_DELAY_MS);
    const wrapper = content()?.parentElement;
    expect(wrapper?.hasAttribute("data-radix-popper-content-wrapper")).toBe(
      true,
    );
    expect(wrapper?.matches(WRAPPER)).toBe(true);
    expect(STYLES).toContain(`${WRAPPER} { pointer-events: none; }`);
    // Inline, not in its look: no look may be !important, and only an inline
    // value outweighs the one Radix writes inline (below).
    expect(content()?.style.pointerEvents).toBe("none");
  });

  it("takes no pointer while a modal dialog holds the pointer off the page", () => {
    render(
      <Dialog open>
        <DialogContent showCloseButton={false} aria-describedby={undefined}>
          <DialogTitle>Labels</DialogTitle>
          <Row />
        </DialogContent>
      </Dialog>,
    );
    hover("Archive");
    wait(TOOLTIP_DELAY_MS);
    // Radix gives every layer above the modal one `pointer-events: auto`,
    // inline; the tooltip's own is laid over it.
    expect(document.body.style.pointerEvents).toBe("none");
    expect(shown()).toEqual(["Archive it"]);
    expect(content()?.style.pointerEvents).toBe("none");
  });

  it.each([
    ["the tooltip", { tooltip: false, provider: undefined }],
    ["its provider", { tooltip: undefined, provider: false }],
  ])(
    "takes the pointer, and waits for it on its way, when %s says the content is hoverable",
    (_, { tooltip, provider }) => {
      render(
        <TooltipProvider disableHoverableContent={provider}>
          <Tip name="Archive" disableHoverableContent={tooltip} />
        </TooltipProvider>,
      );
      hover("Archive");
      wait(TOOLTIP_DELAY_MS);
      expect(content()?.hasAttribute("data-hoverable")).toBe(true);
      expect(content()?.parentElement?.matches(WRAPPER)).toBe(false);
      expect(content()?.style.pointerEvents).toBe("");
      leave("Archive");
      // The grace area holds it open until the pointer moves outside it.
      expect(shown()).toEqual(["Archive it"]);
    },
  );
});
