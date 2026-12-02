import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SelectionAction,
  SelectionActionProvider,
  useSelectionRegion,
} from "../src/components/selection-action.tsx";
import { POINTER_FINE } from "../src/hooks/use-media-query.ts";

/** One timeline entry: a header outside the region, and the body inside it. */
function Entry({ id, body }: { id: string; body: string }) {
  const region = useSelectionRegion(id);
  return (
    <article data-testid={id}>
      <header>{id} wrote</header>
      <div ref={region}>
        <p>{body}</p>
      </div>
    </article>
  );
}

function mount() {
  const onQuote = vi.fn();
  const view = render(
    <SelectionActionProvider>
      <Entry id="first" body="Alpha beta gamma." />
      <Entry id="second" body="Zeta eta." />
      <SelectionAction<string>>
        {({ text, value, dismiss }) => (
          <button
            type="button"
            onClick={() => {
              onQuote(value, text);
              dismiss();
            }}
          >
            Quote reply
          </button>
        )}
      </SelectionAction>
    </SelectionActionProvider>,
  );
  return { view, onQuote };
}

function select(start: Node, from: number, end: Node, to: number): void {
  const range = document.createRange();
  range.setStart(start, from);
  range.setEnd(end, to);
  const selection = window.getSelection();
  if (!selection) throw new Error("no selection support");
  selection.removeAllRanges();
  selection.addRange(range);
}

/** Lets the frame-batched read run, so "still absent" means something. */
async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  });
}

function textOf(id: string, selector: string): Node {
  const node = screen.getByTestId(id).querySelector(selector)?.firstChild;
  if (!node) throw new Error(`no text under ${selector}`);
  return node;
}

const action = () => screen.queryByRole("button", { name: "Quote reply" });

afterEach(() => {
  window.getSelection()?.removeAllRanges();
  vi.unstubAllGlobals();
});

describe("SelectionAction", () => {
  it("acts on text selected inside one region, with that region's value", async () => {
    const { onQuote } = mount();
    const alpha = textOf("first", "p");
    select(alpha, 0, alpha, 5);
    fireEvent.click(await screen.findByRole("button", { name: "Quote reply" }));
    expect(onQuote).toHaveBeenCalledWith("first", "Alpha");
    await waitFor(() => expect(action()).toBeNull());
  });

  it("stays away when the selection runs into the next region", async () => {
    mount();
    select(textOf("first", "p"), 0, textOf("second", "p"), 4);
    await settle();
    expect(action()).toBeNull();
  });

  it("stays away when the selection reaches out of its region", async () => {
    mount();
    select(textOf("first", "header"), 0, textOf("first", "p"), 4);
    await settle();
    expect(action()).toBeNull();
  });

  it("survives its own press collapsing the selection", async () => {
    const { onQuote } = mount();
    const zeta = textOf("second", "p");
    select(zeta, 0, zeta, 4);
    const button = await screen.findByRole("button", { name: "Quote reply" });
    fireEvent.pointerDown(button);
    window.getSelection()?.removeAllRanges();
    fireEvent.pointerUp(button);
    await settle();
    fireEvent.click(button);
    expect(onQuote).toHaveBeenCalledWith("second", "Zeta");
  });

  it("goes once the selection does", async () => {
    mount();
    const alpha = textOf("first", "p");
    select(alpha, 0, alpha, 5);
    await screen.findByRole("button", { name: "Quote reply" });
    window.getSelection()?.removeAllRanges();
    await waitFor(() => expect(action()).toBeNull());
  });

  it("waits for a drag to end before it shows", async () => {
    mount();
    fireEvent.pointerDown(screen.getByTestId("first"));
    const alpha = textOf("first", "p");
    select(alpha, 0, alpha, 5);
    await settle();
    expect(action()).toBeNull();
    fireEvent.pointerUp(screen.getByTestId("first"));
    expect(
      await screen.findByRole("button", { name: "Quote reply" }),
    ).toBeTruthy();
  });

  it("floats beside the selection for a mouse", async () => {
    mount();
    const alpha = textOf("first", "p");
    select(alpha, 0, alpha, 5);
    const button = await screen.findByRole("button", { name: "Quote reply" });
    expect(button.parentElement?.className).toContain("fixed");
    expect(button.parentElement?.className).toContain("-translate-x-full");
  });

  describe("in an 800 × 600 window", () => {
    const own = Object.getOwnPropertyDescriptors(document.documentElement);
    afterEach(() => {
      vi.restoreAllMocks();
      for (const key of ["clientWidth", "clientHeight"] as const) {
        const was = own[key];
        if (was) Object.defineProperty(document.documentElement, key, was);
        else Reflect.deleteProperty(document.documentElement, key);
      }
    });

    /** A selection and its region where the test says, the action 120 × 28. */
    function stage(
      selection: { top: number; bottom: number },
      region: { top: number; bottom: number; right: number },
    ) {
      Object.defineProperty(document.documentElement, "clientWidth", {
        configurable: true,
        value: 800,
      });
      Object.defineProperty(document.documentElement, "clientHeight", {
        configurable: true,
        value: 600,
      });
      const lines = DOMRect.fromRect({
        x: 0,
        y: selection.top,
        width: 40,
        height: selection.bottom - selection.top,
      });
      vi.spyOn(Range.prototype, "getBoundingClientRect").mockReturnValue(lines);
      vi.spyOn(Range.prototype, "getClientRects").mockReturnValue([
        lines,
      ] as unknown as DOMRectList);
      vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
        function (this: Element) {
          if (this.getAttribute("data-slot") === "selection-action")
            return DOMRect.fromRect({ x: 0, y: 0, width: 120, height: 28 });
          return DOMRect.fromRect({
            x: 0,
            y: region.top,
            width: region.right,
            height: region.bottom - region.top,
          });
        },
      );
    }

    const floating = async () =>
      (await screen.findByRole("button", { name: "Quote reply" }))
        .parentElement as HTMLElement;

    it("floats under the selection's last line where the window has room", async () => {
      stage({ top: 100, bottom: 120 }, { top: 0, bottom: 400, right: 800 });
      mount();
      const alpha = textOf("first", "p");
      select(alpha, 0, alpha, 5);
      const box = await floating();
      expect(box.style.top).toBe(`${120 + 6}px`);
      // The region reaches the window's edge; the action stops short of it.
      expect(box.style.left).toBe(`${800 - 8}px`);
    });

    it("floats over the selection's first line when the window ends below it", async () => {
      stage({ top: 560, bottom: 590 }, { top: 0, bottom: 595, right: 700 });
      mount();
      const alpha = textOf("first", "p");
      select(alpha, 0, alpha, 5);
      const box = await floating();
      expect(box.style.top).toBe(`${560 - 6 - 28}px`);
      expect(box.style.left).toBe("700px");
    });

    it("stays inside the window by its edge when neither fits", async () => {
      stage({ top: 10, bottom: 590 }, { top: 0, bottom: 600, right: 60 });
      mount();
      const alpha = textOf("first", "p");
      select(alpha, 0, alpha, 5);
      const box = await floating();
      expect(box.style.top).toBe(`${600 - 8 - 28}px`);
      // Its right edge as far right as its width and the gap need.
      expect(box.style.left).toBe(`${120 + 8}px`);
    });
  });

  it("is a bar along the window's foot for touch", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query !== POINTER_FINE,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    mount();
    const alpha = textOf("first", "p");
    select(alpha, 0, alpha, 5);
    const button = await screen.findByRole("button", { name: "Quote reply" });
    const bar = button.parentElement;
    expect(bar?.getAttribute("data-purpose")).toBe("toolbar");
    expect(bar?.className).toContain("bottom-0");
  });

  it.each([
    ["a mouse", true],
    ["touch", false],
  ])("draws nothing for %s when its children draw nothing", async (_, fine) => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: (query === POINTER_FINE) === fine,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const offered = vi.fn();
    render(
      <SelectionActionProvider>
        <Entry id="first" body="Alpha beta gamma." />
        <SelectionAction<string>>
          {({ text }) => {
            offered(text);
            return text === "Alpha" ? null : (
              <button type="button">Quote reply</button>
            );
          }}
        </SelectionAction>
      </SelectionActionProvider>,
    );
    const alpha = textOf("first", "p");
    select(alpha, 0, alpha, 5);
    await waitFor(() => expect(offered).toHaveBeenCalledWith("Alpha"));
    expect(document.querySelector("[data-slot=selection-action]")).toBeNull();
    select(alpha, 6, alpha, 10);
    expect(
      await screen.findByRole("button", { name: "Quote reply" }),
    ).toBeTruthy();
  });

  it("acts on nothing outside a provider", async () => {
    render(
      <>
        <Entry id="first" body="Alpha beta gamma." />
        <SelectionAction>
          {() => <button type="button">Quote reply</button>}
        </SelectionAction>
      </>,
    );
    const alpha = textOf("first", "p");
    select(alpha, 0, alpha, 5);
    await settle();
    expect(action()).toBeNull();
  });
});
