import { Toaster } from "@orz/ui/components/sonner";
import { readPart } from "@orz/ui/names";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buttonCascaded, buttonPx, px } from "../../ui/test/button-css.ts";
import { keysTaken, MOVING_KEYS } from "../../ui/test/keys-taken.ts";
import { partCascaded, partDeclaration } from "../../ui/test/part-css.ts";

import type { HexEncoding } from "../src/encodings.ts";
import { HEX_BYTES_TYPE } from "../src/hex-paste.ts";
import { HexView, type HexViewHandle } from "../src/hex-view.tsx";
import { readPart as readHexPart } from "../src/names.ts";
import { type ByteSource, bytesSource } from "../src/source.ts";
import type { HexSelection } from "../src/types.ts";

const BYTES = Uint8Array.from({ length: 100 }, (_, i) => (i * 7 + 0x41) & 0xff);
BYTES[3] = 0;
const source = bytesSource(BYTES);

function setup(props: Partial<Parameters<typeof HexView>[0]> = {}) {
  const onSelectionChange = vi.fn();
  const utils = render(
    <HexView
      source={source}
      rows={4}
      onSelectionChange={onSelectionChange}
      {...props}
    />,
  );
  const root = utils.container.querySelector(".orz-hex") as HTMLElement;
  const cell = (offset: number, pane: "hex" | "text" = "hex") =>
    root.querySelector(
      `[data-pane="${pane}"][data-offset="${offset}"]`,
    ) as HTMLElement;
  return { ...utils, root, cell, onSelectionChange };
}

const last = (fn: ReturnType<typeof vi.fn>) => fn.mock.calls.at(-1)?.[0];

describe("HexView", () => {
  // Painted again at every scroll, the cells in view were half of what one took (UI-676).
  it("keeps each row's painting to itself, but for a selection's, whose contour stands outside", () => {
    const { root } = setup({
      selection: { anchor: 18, focus: 40, pane: "hex" },
    });
    const rows = [...root.querySelectorAll(".orz-hex-row")].filter((row) =>
      row.querySelector("[data-pane=hex]"),
    );
    expect(rows.map((row) => partCascaded(row, "contain"))).toEqual([
      "paint",
      undefined,
      undefined,
      "paint",
      ...rows.slice(4).map(() => "paint"),
    ]);
    const labels = root.querySelector(".orz-hex-header") as HTMLElement;
    expect(partCascaded(labels, "contain")).toBeUndefined();
  });

  it("renders the column labels and the visible rows' addresses", () => {
    const { root } = setup();
    const header = root.querySelector(".orz-hex-header") as HTMLElement;
    const labels = [...header.querySelectorAll(".orz-hex-cell")].map(
      (el) => el.textContent,
    );
    expect(labels[0]).toBe("00");
    expect(labels[15]).toBe("0F");
    expect(labels).toHaveLength(16);
    expect(header.textContent).toContain("ASCII");
    const addresses = [
      ...root.querySelectorAll(".orz-hex-layer .orz-hex-addr"),
    ].map((el) => el.textContent);
    // Exactly the four rows asked for: no half row scrolls in below.
    expect(addresses).toEqual(["0000", "0010", "0020", "0030"]);
  });

  it("shifts displayed addresses by baseAddress", () => {
    const { root } = setup({ baseAddress: 0x1000 });
    const first = root.querySelector(".orz-hex-layer .orz-hex-addr");
    expect(first?.textContent).toBe("1000");
  });

  it("renders bytes, text glyphs and the faded zero byte", () => {
    const { cell } = setup();
    expect(cell(0).textContent).toBe("41");
    expect(cell(0, "text").textContent).toBe("A");
    expect(cell(3).hasAttribute("data-faded")).toBe(true);
    expect(cell(3, "text").textContent).toBe("NU");
    expect(cell(3, "text").getAttribute("data-kind")).toBe("control");
  });

  it("drag-selects in the hex pane", () => {
    const { cell, onSelectionChange } = setup();
    fireEvent.pointerDown(cell(5), { button: 0, pointerId: 1 });
    fireEvent.pointerMove(cell(20), { pointerId: 1 });
    fireEvent.pointerUp(cell(20), { pointerId: 1 });
    expect(last(onSelectionChange)).toEqual({
      anchor: 5,
      focus: 20,
      pane: "hex",
    });
  });

  it("extends from the anchor on shift+pointer down", () => {
    const { cell, onSelectionChange } = setup();
    fireEvent.pointerDown(cell(5), { button: 0 });
    fireEvent.pointerUp(cell(5));
    fireEvent.pointerDown(cell(30), { button: 0, shiftKey: true });
    fireEvent.pointerUp(cell(30));
    expect(last(onSelectionChange)).toEqual({
      anchor: 5,
      focus: 30,
      pane: "hex",
    });
  });

  it("lets a drag cross panes, ending in the pane released over", () => {
    const { root, cell, onSelectionChange } = setup();
    fireEvent.pointerDown(cell(5), { button: 0 });
    fireEvent.pointerMove(cell(37, "text"));
    fireEvent.pointerMove(
      root.querySelector(".orz-hex-pane-gap") as HTMLElement,
    );
    fireEvent.pointerUp(cell(37, "text"));
    expect(last(onSelectionChange)).toEqual({
      anchor: 5,
      focus: 37,
      pane: "text",
    });

    fireEvent.pointerDown(cell(40, "text"), { button: 0 });
    fireEvent.pointerMove(cell(9));
    fireEvent.pointerMove(
      root.querySelector(".orz-hex-pane-gap") as HTMLElement,
    );
    fireEvent.pointerUp(cell(9));
    expect(last(onSelectionChange)).toEqual({
      anchor: 40,
      focus: 9,
      pane: "hex",
    });
  });

  it("moves and extends with the keyboard, and clears with Escape", () => {
    const { root, cell, onSelectionChange } = setup();
    fireEvent.pointerDown(cell(5), { button: 0 });
    fireEvent.pointerUp(cell(5));
    fireEvent.keyDown(root, { key: "ArrowRight" });
    expect(last(onSelectionChange)).toEqual({
      anchor: 6,
      focus: 6,
      pane: "hex",
    });
    fireEvent.keyDown(root, { key: "ArrowDown", shiftKey: true });
    expect(last(onSelectionChange)).toEqual({
      anchor: 6,
      focus: 22,
      pane: "hex",
    });
    expect(root.querySelector(".orz-hex-live")?.textContent).toBe(
      "0x6–0x16, 17 bytes",
    );
    fireEvent.keyDown(root, { key: "Escape" });
    expect(last(onSelectionChange)).toBeNull();
  });

  it("leaves an arrow with Alt, Ctrl or ⌘ to the browser, and takes Ctrl with Home, End and A (UI-792)", () => {
    const { root, onSelectionChange } = setup({
      defaultSelection: { anchor: 20, focus: 20, pane: "hex" },
    });
    const own = ["Home", "End"];
    const others = MOVING_KEYS.filter((key) => !own.includes(key));
    const read = () => onSelectionChange.mock.calls.length;
    expect(keysTaken(root, read, others)).toEqual([]);
    for (const [key, focus] of [
      ["Home", 0],
      ["End", 99],
    ] as const) {
      expect(fireEvent.keyDown(root, { key, altKey: true })).toBe(true);
      expect(fireEvent.keyDown(root, { key, ctrlKey: true })).toBe(false);
      expect(last(onSelectionChange)).toEqual({
        anchor: focus,
        focus,
        pane: "hex",
      });
    }
    expect(fireEvent.keyDown(root, { key: "a", ctrlKey: true })).toBe(false);
    expect(last(onSelectionChange)).toEqual({
      anchor: 0,
      focus: 99,
      pane: "hex",
    });
  });

  it("goes to the source's ends by ⌘↑ and ⌘↓ on a Mac, and leaves it ⌘←, its browser's Back", () => {
    vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
    const { root, onSelectionChange } = setup({
      defaultSelection: { anchor: 20, focus: 20, pane: "hex" },
    });
    const meta = (key: string) =>
      fireEvent.keyDown(root, { key, metaKey: true });
    expect(meta("ArrowLeft")).toBe(true);
    expect(onSelectionChange).not.toHaveBeenCalled();
    expect(meta("ArrowDown")).toBe(false);
    expect(last(onSelectionChange)?.focus).toBe(99);
    expect(meta("ArrowUp")).toBe(false);
    expect(last(onSelectionChange)?.focus).toBe(0);
  });

  it("scrolls the caret into view", () => {
    const { root, onSelectionChange } = setup({
      defaultSelection: { anchor: 0, focus: 0, pane: "hex" },
    });
    fireEvent.keyDown(root, { key: "End", ctrlKey: true });
    expect(last(onSelectionChange)).toEqual({
      anchor: 99,
      focus: 99,
      pane: "hex",
    });
    const addresses = [
      ...root.querySelectorAll(".orz-hex-layer .orz-hex-addr"),
    ].map((el) => el.textContent);
    expect(addresses.at(-1)).toBe("0060");
    expect(addresses[0]).toBe("0030");
  });

  it("renders a controlled selection in both panes", () => {
    const selection: HexSelection = { anchor: 18, focus: 16, pane: "text" };
    const { root, cell } = setup({ selection });
    const selected = [...root.querySelectorAll("[data-sel]")].map(
      (el) =>
        `${el.getAttribute("data-pane")}${el.getAttribute("data-offset")}`,
    );
    expect(selected).toEqual([
      "hex16",
      "hex17",
      "hex18",
      "text16",
      "text17",
      "text18",
    ]);
    expect(root.getAttribute("data-active-pane")).toBe("text");
    expect(cell(16).hasAttribute("data-caret")).toBe(true);
    expect(root.querySelector(".orz-hex-status")?.textContent).toContain(
      "0x10–0x12 · 3 bytes",
    );
  });

  it("draws no edge of its own with frame={false}, and keeps it by default", () => {
    expect(setup({ frame: false }).root.getAttribute("data-frame")).toBe(
      "none",
    );
    expect(setup().root.hasAttribute("data-frame")).toBe(false);
  });

  it("hands what its status bar says to statusBar, and draws none", () => {
    const statusBar = vi.fn((_said: ReactNode) => null);
    const { root, cell } = setup({ statusBar });
    expect(root.querySelector(".orz-hex-status")).toBeNull();
    expect(statusBar).toHaveBeenLastCalledWith(null);
    fireEvent.pointerDown(cell(0x10), { button: 0, pointerId: 1 });
    fireEvent.pointerMove(cell(0x12), { buttons: 1, pointerId: 1 });
    fireEvent.pointerUp(cell(0x12), { pointerId: 1 });
    expect(statusBar).toHaveBeenLastCalledWith("0x10–0x12 · 3 bytes");
    // No size: the surface it reports to says that.
    expect(
      statusBar.mock.calls.some(([said]) => String(said).includes("100 B")),
    ).toBe(false);
  });

  it("hands over Loading… while a page is read", async () => {
    let resolve: (() => void) | undefined;
    const statusBar = vi.fn(() => null);
    setup({
      statusBar,
      source: {
        size: 100,
        read: (offset, length) =>
          new Promise((r) => {
            resolve = () => r(BYTES.subarray(offset, offset + length));
          }),
      },
    });
    expect(statusBar).toHaveBeenLastCalledWith("Loading…");
    await act(async () => resolve?.());
    await waitFor(() => expect(statusBar).toHaveBeenLastCalledWith(null));
  });

  it("copies hex or text on the sync path", () => {
    const onCopy = vi.fn();
    const { root, rerender } = setup({
      selection: { anchor: 0, focus: 3, pane: "hex" },
      onCopy,
    });
    root.focus();
    const setData = vi.fn();
    fireEvent.copy(root, { clipboardData: { setData } });
    expect(setData).toHaveBeenCalledWith("text/plain", "41 48 4F 00");
    expect(onCopy).toHaveBeenCalledWith({ ok: true, bytes: 4 });

    rerender(
      <HexView
        source={source}
        rows={4}
        selection={{ anchor: 0, focus: 3, pane: "text" }}
        onCopy={onCopy}
      />,
    );
    setData.mockClear();
    fireEvent.copy(root, { clipboardData: { setData } });
    expect(setData.mock.calls).toEqual([
      ["text/plain", "AHO."],
      [HEX_BYTES_TYPE, "41484f00"],
    ]);
  });

  it("writes no exact bytes beside the hex pane's text", () => {
    const { root } = setup({ selection: { anchor: 0, focus: 1, pane: "hex" } });
    root.focus();
    const setData = vi.fn();
    fireEvent.copy(root, { clipboardData: { setData } });
    expect(setData.mock.calls).toEqual([["text/plain", "41 48"]]);
  });

  it("shows loading cells for an async source, then the bytes", async () => {
    let resolve: (() => void) | undefined;
    const asyncSource: ByteSource = {
      size: 100,
      read: (offset, length) =>
        new Promise((r) => {
          resolve = () => r(BYTES.subarray(offset, offset + length));
        }),
    };
    const { cell, root } = setup({ source: asyncSource });
    expect(cell(0).getAttribute("data-state")).toBe("loading");
    expect(cell(0).textContent).toBe("··");
    expect(root.querySelector(".orz-hex-status")?.textContent).toContain(
      "Loading…",
    );
    await act(async () => resolve?.());
    await waitFor(() => expect(cell(0).textContent).toBe("41"));
    expect(cell(0).hasAttribute("data-state")).toBe(false);
  });

  describe("copying bytes not loaded yet", () => {
    afterEach(() => {
      vi.unstubAllGlobals();
      Reflect.deleteProperty(document, "execCommand");
    });

    /** A source whose reads all wait for `release`. */
    function heldSource() {
      const held: (() => void)[] = [];
      return {
        source: {
          size: 100,
          read: (offset, length) =>
            new Promise((resolve) => {
              held.push(() => resolve(BYTES.subarray(offset, offset + length)));
            }),
        } satisfies ByteSource,
        release: () => {
          for (const go of held.splice(0)) go();
        },
      };
    }

    /**
     * `document.execCommand("copy")`, which happy-dom lacks, as a browser runs it: in a press,
     * and with no copy event at all once `press.on` is false.
     */
    function copyCommand(press = { on: true }) {
      const clipboard: string[] = [];
      Object.defineProperty(document, "execCommand", {
        configurable: true,
        value: (command: string) => {
          if (!press.on) return false;
          const clipboardData = new DataTransfer();
          const event = new ClipboardEvent(command, {
            bubbles: true,
            cancelable: true,
            clipboardData,
          });
          (document.activeElement ?? document.body).dispatchEvent(event);
          if (event.defaultPrevented)
            clipboard.push(clipboardData.getData("text/plain"));
          return false;
        },
      });
      return clipboard;
    }

    it("writes the read bytes through the copy command on a page without the Clipboard API", async () => {
      vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
      const clipboard = copyCommand();
      const onCopy = vi.fn();
      const { source, release } = heldSource();
      const { root } = setup({
        source,
        selection: { anchor: 0, focus: 3, pane: "hex" },
        onCopy,
      });
      root.focus();
      fireEvent.copy(root, { clipboardData: { setData: vi.fn() } });
      expect(onCopy).not.toHaveBeenCalled();
      await act(async () => release());
      await waitFor(() =>
        expect(onCopy).toHaveBeenCalledWith({ ok: true, bytes: 4 }),
      );
      // The command's own copy event is not taken for a second copy by the view.
      expect(onCopy).toHaveBeenCalledOnce();
      expect(clipboard).toEqual(["41 48 4F 00"]);
    });

    it("reports the clipboard unavailable on a page without the Clipboard API or the copy command", async () => {
      vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
      const onCopy = vi.fn();
      const { source, release } = heldSource();
      const { root } = setup({
        source,
        selection: { anchor: 0, focus: 3, pane: "hex" },
        onCopy,
      });
      root.focus();
      fireEvent.copy(root, { clipboardData: { setData: vi.fn() } });
      await act(async () => release());
      await waitFor(() =>
        expect(onCopy).toHaveBeenCalledWith({
          ok: false,
          reason: "clipboard-unavailable",
        }),
      );
    });

    describe("once the read outlasts the press, on a page without the Clipboard API", () => {
      // Sonner takes a dismissed toast out a frame and a 200 ms timer later: waited for, so
      // no timer outlives the file's window and throws in React once it is gone (UI-342).
      afterEach(async () => {
        act(() => {
          toast.dismiss();
        });
        await waitFor(() =>
          expect(document.querySelector("[data-sonner-toast]")).toBeNull(),
        );
        await act(async () => {});
      });

      /** A copy whose bytes arrive after the press, with the offer's toaster mounted. */
      async function lapsed() {
        vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
        const press = { on: true };
        const clipboard = copyCommand(press);
        render(<Toaster />);
        const onCopy = vi.fn();
        const { source, release } = heldSource();
        const { root } = setup({
          source,
          selection: { anchor: 0, focus: 3, pane: "hex" },
          onCopy,
        });
        root.focus();
        fireEvent.copy(root, { clipboardData: { setData: vi.fn() } });
        press.on = false;
        await act(async () => release());
        const button = await screen.findByRole("button", { name: "Copy" });
        return { press, clipboard, onCopy, button };
      }

      it("offers the copy, and reports it once the offer is pressed", async () => {
        const { press, clipboard, onCopy, button } = await lapsed();
        expect(onCopy).not.toHaveBeenCalled();
        press.on = true;
        fireEvent.click(button);
        await waitFor(() =>
          expect(onCopy).toHaveBeenCalledWith({ ok: true, bytes: 4 }),
        );
        expect(onCopy).toHaveBeenCalledOnce();
        expect(clipboard).toEqual(["41 48 4F 00"]);
      });

      it("reports the clipboard unavailable when the offer's press is refused too", async () => {
        const { onCopy, button } = await lapsed();
        fireEvent.click(button);
        await waitFor(() =>
          expect(onCopy).toHaveBeenCalledWith({
            ok: false,
            reason: "clipboard-unavailable",
          }),
        );
      });

      it("is finished as well by a second Ctrl+C, now that the bytes are in hand", async () => {
        const { onCopy } = await lapsed();
        const root = screen.getByRole("application");
        const setData = vi.fn();
        fireEvent.copy(root, { clipboardData: { setData } });
        expect(setData).toHaveBeenCalledWith("text/plain", "41 48 4F 00");
        await waitFor(() =>
          expect(screen.queryByRole("button", { name: "Copy" })).toBeNull(),
        );
        expect(onCopy).toHaveBeenCalledOnce();
        expect(onCopy).toHaveBeenCalledWith({ ok: true, bytes: 4 });
      });

      it("reports nothing when the offer is waved away", async () => {
        const { onCopy } = await lapsed();
        act(() => {
          toast.dismiss();
        });
        await waitFor(() =>
          expect(screen.queryByRole("button", { name: "Copy" })).toBeNull(),
        );
        expect(onCopy).not.toHaveBeenCalled();
      });
    });

    describe("where the Clipboard API takes items", () => {
      class Item {
        items: Record<string, Promise<Blob>>;
        constructor(items: Record<string, Promise<Blob>>) {
          this.items = items;
        }
      }
      const write = vi.fn(async ([item]: Item[]) => {
        await item?.items["text/plain"];
      });

      beforeEach(() => {
        write.mockClear();
        vi.stubGlobal("navigator", { ...navigator, clipboard: { write } });
        vi.stubGlobal("ClipboardItem", Item);
      });

      it("hands the copy over inside the press, before the bytes are read", async () => {
        const onCopy = vi.fn();
        const { source, release } = heldSource();
        const { root } = setup({
          source,
          selection: { anchor: 0, focus: 3, pane: "hex" },
          onCopy,
        });
        root.focus();
        fireEvent.copy(root, { clipboardData: { setData: vi.fn() } });
        expect(write).toHaveBeenCalledOnce();
        await act(async () => release());
        await waitFor(() =>
          expect(onCopy).toHaveBeenCalledWith({ ok: true, bytes: 4 }),
        );
        const [[[item]]] = write.mock.calls as unknown as [[[Item]]];
        const blob = await item.items["text/plain"];
        expect(await blob?.text()).toBe("41 48 4F 00");
      });

      it("writes once for a second copy while the bytes are on their way", async () => {
        const onCopy = vi.fn();
        const { source, release } = heldSource();
        const { root } = setup({
          source,
          selection: { anchor: 0, focus: 3, pane: "hex" },
          onCopy,
        });
        root.focus();
        fireEvent.copy(root, { clipboardData: { setData: vi.fn() } });
        fireEvent.copy(root, { clipboardData: { setData: vi.fn() } });
        expect(write).toHaveBeenCalledOnce();
        await act(async () => release());
        await waitFor(() =>
          expect(onCopy).toHaveBeenCalledWith({ ok: true, bytes: 4 }),
        );
        expect(onCopy).toHaveBeenCalledOnce();
      });

      it("reports a read that failed", async () => {
        const onCopy = vi.fn();
        const failing: ByteSource = {
          size: 100,
          read: () => Promise.reject(new Error("gone")),
        };
        const { root } = setup({
          source: failing,
          selection: { anchor: 0, focus: 3, pane: "hex" },
          onCopy,
        });
        root.focus();
        fireEvent.copy(root, { clipboardData: { setData: vi.fn() } });
        await waitFor(() =>
          expect(onCopy).toHaveBeenCalledWith({
            ok: false,
            reason: "read-failed",
          }),
        );
        expect(onCopy).toHaveBeenCalledOnce();
      });
    });
  });

  it("reports a failed page and marks its cells", async () => {
    const onReadError = vi.fn();
    const error = new Error("nope");
    const failing: ByteSource = {
      size: 100,
      read: () => Promise.reject(error),
    };
    const { cell } = setup({ source: failing, onReadError });
    await waitFor(() =>
      expect(cell(0).getAttribute("data-state")).toBe("error"),
    );
    expect(cell(0).textContent).toBe("??");
    expect(onReadError).toHaveBeenCalledWith(error, 0);
  });

  it("scrolls through its handle", () => {
    let handle: HexViewHandle | null = null;
    const { root } = setup({
      ref: (h: HexViewHandle | null) => {
        handle = h;
      },
    });
    act(() => handle?.scrollToOffset(0x20, "start"));
    const first = root.querySelector(".orz-hex-layer .orz-hex-addr");
    expect(first?.textContent).toBe("0020");
  });

  it("centres on a whole row", () => {
    let handle: HexViewHandle | null = null;
    const { root } = setup({
      ref: (h: HexViewHandle | null) => {
        handle = h;
      },
    });
    act(() => handle?.scrollToOffset(0x40, "center"));
    const first = root.querySelector(".orz-hex-layer .orz-hex-addr");
    expect(first?.textContent).toBe("0030");
  });

  it("keeps rows aligned under a fractional rows prop", () => {
    const { root } = setup({
      rows: 4.5,
      defaultSelection: { anchor: 0, focus: 0, pane: "hex" },
    });
    fireEvent.keyDown(root, { key: "End", ctrlKey: true });
    const addresses = [
      ...root.querySelectorAll(".orz-hex-layer .orz-hex-addr"),
    ].map((el) => el.textContent);
    expect(addresses).toEqual(["0030", "0040", "0050", "0060"]);
  });

  it("shows whole rows from a scroll position between rows", () => {
    const { root } = setup();
    const scroller = root.querySelector(".orz-hex-scroller") as HTMLElement;
    // 1.4 rows at the fallback 22px row height.
    scroller.scrollTop = 31;
    fireEvent.scroll(scroller);
    const addresses = [
      ...root.querySelectorAll(".orz-hex-layer .orz-hex-addr"),
    ].map((el) => el.textContent);
    expect(addresses).toEqual(["0010", "0020", "0030", "0040"]);
  });

  it("keeps the top row's first byte on top when the columns change", () => {
    let handle: HexViewHandle | null = null;
    const ref = (h: HexViewHandle | null) => {
      handle = h;
    };
    const { root, rerender } = setup({ ref });
    act(() => handle?.scrollToOffset(0x30, "start"));
    rerender(<HexView source={source} rows={4} ref={ref} columns={8} />);
    const first = () =>
      root.querySelector(".orz-hex-layer .orz-hex-addr")?.textContent;
    expect(first()).toBe("0030");
    rerender(<HexView source={source} rows={4} ref={ref} columns={16} />);
    expect(first()).toBe("0030");
  });

  it("lays out maxColumns for columns=auto until it can measure", () => {
    const { root } = setup({ columns: "auto", maxColumns: 8 });
    expect(root.hasAttribute("data-columns-auto")).toBe(true);
    const header = root.querySelector(".orz-hex-header") as HTMLElement;
    expect(header.querySelectorAll(".orz-hex-cell")).toHaveLength(8);
    const addresses = [
      ...root.querySelectorAll(".orz-hex-layer .orz-hex-addr"),
    ].map((el) => el.textContent);
    expect(addresses).toEqual(["0000", "0008", "0010", "0018"]);
  });

  // Counted, the columns made an auto column of a grid as wide as themselves, and the view ran off a
  // phone's screen; left out of the view's own width too, it would have none (UI-630).
  it.each([16, "auto"] as const)(
    "is as wide as its columns and asks for none of it, with columns=%s",
    (columns) => {
      const { root } = setup({ columns });
      expect(partCascaded(root, "width")).toBe("fit-content");
      const scroller = root.querySelector(".orz-hex-scroller") as Element;
      expect(partCascaded(scroller, "display")).toBe("grid");
      expect(partCascaded(scroller, "grid-template-columns")).toBe(
        "minmax(0, auto)",
      );
      // In one cell, so the labels stick for all the rows and not for a row of the grid.
      const header = root.querySelector(".orz-hex-header") as Element;
      const spacer = root.querySelector(".orz-hex-spacer") as Element;
      for (const el of [header, spacer])
        expect(partCascaded(el, "grid-area")).toBe("1 / 1");
      expect(partCascaded(spacer, "margin-top")).toBe(
        "var(--orz-hex-header-height)",
      );
      const line = (property: string) =>
        partCascaded(root, property, { pseudo: "::after" });
      expect(line("grid-template-columns")).toBe(
        columns === "auto"
          ? "minmax(0, var(--orz-hex-auto-width, 0))"
          : undefined,
      );
    },
  );

  it("lets a vertical resize handle grow the rows past `rows`", () => {
    const { root } = setup({ resizable: true });
    expect(readHexPart(root, "hex")).toEqual({ resizable: "both" });
    const scroller = root.querySelector(".orz-hex-scroller") as HTMLElement;
    expect(scroller.style.flex).toContain("calc(");
    expect(scroller.style.height).toBe("");

    const fixed = setup({ resizable: "horizontal" });
    expect(readHexPart(fixed.root, "hex")).toEqual({
      resizable: "horizontal",
    });
    expect(partCascaded(fixed.root, "resize")).toBe("horizontal");
    const fixedScroller = fixed.root.querySelector(
      ".orz-hex-scroller",
    ) as HTMLElement;
    expect(fixedScroller.style.height).toContain("calc(");
  });

  it("sizes `rows` with the header's own height, which touch makes a hit area tall", () => {
    const { root } = setup();
    const scroller = root.querySelector(".orz-hex-scroller") as HTMLElement;
    expect(scroller.style.height).toContain("var(--orz-hex-header-height)");
    for (const part of [".orz-hex-header", ".orz-hex-header-probe"])
      expect(
        partCascaded(root.querySelector(part) as Element, "height"),
        part,
      ).toBe("var(--orz-hex-header-height)");
    const height = (touch: boolean) =>
      px("var(--orz-hex-header-height)", (name) =>
        partCascaded(root, name, { touch }),
      );
    expect(height(true)).toBe(px("var(--orz-spacing-touch)"));
    expect(height(false)).toBe(px("var(--orz-spacing-row-dense)"));
  });

  it("draws a selected cell's edge as an outline round the cell's own box", () => {
    // jsdom paints nothing. At 1.75x a layer 1px larger than the fill drew the
    // edge 2 device pixels wide on some sides and 1 on others; an outline's
    // width snaps as a border's does, round the box the fill covers.
    const { cell } = setup({
      selection: { anchor: 1, focus: 2, pane: "hex" },
    });
    const edge = (offset: number, property: string) =>
      partCascaded(cell(offset), property, { pseudo: "::before" });
    expect(edge(1, "inset")).toBe("0");
    expect(edge(1, "outline")).toBe("1px solid var(--orz-cell-edge)");
    for (const property of ["background", "background-color"])
      expect(edge(1, property), property).toBeUndefined();
    expect(edge(3, "outline")).toBeUndefined();
  });

  it("marks a range's own side in the first and last rows in view, not a side it runs on past", () => {
    const { root } = setup({
      selection: { anchor: 0x0b, focus: 0x55, pane: "hex" },
    });
    const edges = (pane: "hex" | "text") =>
      [...root.querySelectorAll(`[data-pane="${pane}"][data-edge]`)].map(
        (el) =>
          `${Number(el.getAttribute("data-offset")).toString(16)} ${el.getAttribute("data-edge")}`,
      );
    const side = (from: number, to: number, edge: string) =>
      Array.from(
        { length: to - from + 1 },
        (_, i) => `${(from + i).toString(16)} ${edge}`,
      );
    // Rows 0x00–0x30: the range starts in the first and runs on below the last.
    expect(edges("hex")).toEqual(side(0x0b, 0x0f, "top"));
    expect(edges("text")).toEqual(edges("hex"));
    const scroller = root.querySelector(".orz-hex-scroller") as HTMLElement;
    // One row at the fallback 22px row height: rows 0x10–0x40.
    scroller.scrollTop = 22;
    fireEvent.scroll(scroller);
    expect(edges("hex")).toEqual([
      ...side(0x10, 0x1a, "top"),
      ...side(0x46, 0x4f, "bottom"),
    ]);
    expect(edges("text")).toEqual(edges("hex"));
  });

  it("marks both sides of a range one row tall in a view one row tall", () => {
    const { root } = setup({
      rows: 1,
      selection: { anchor: 0x25, focus: 0x2c, pane: "text" },
    });
    const scroller = root.querySelector(".orz-hex-scroller") as HTMLElement;
    scroller.scrollTop = 44;
    fireEvent.scroll(scroller);
    const edges = [...root.querySelectorAll("[data-edge]")].map((el) =>
      el.getAttribute("data-edge"),
    );
    expect(edges).toEqual(Array(16).fill("top bottom"));
  });

  it("clips the outline past the rows and draws that side inside the cell", () => {
    // jsdom paints nothing. The column labels cover the outline above the
    // first row; below the last, space left under the rows would show it.
    // The range starts in the view's first row and runs on past its last.
    const { root, cell } = setup({
      selection: { anchor: 0, focus: 0x55, pane: "hex" },
    });
    const layer = root.querySelector(".orz-hex-layer") as Element;
    expect(partCascaded(layer, "overflow-y")).toBe("clip");
    const side = (offset: number, property: string) =>
      partCascaded(cell(offset), property, { pseudo: "::after" });
    expect(side(0, "inset")).toBe("0");
    expect(side(0, "border")).toBe("0 solid var(--orz-cell-edge)");
    expect(side(0, "border-top-width")).toBe("1px");
    expect(side(0, "border-bottom-width")).toBeUndefined();
    expect(side(0x10, "border")).toBeUndefined();
  });

  it("tints the byte under the pointer, and a selected one with both its colours", () => {
    const { cell } = setup({
      selection: { anchor: 5, focus: 6, pane: "hex" },
    });
    const ground = (offset: number) =>
      // A long value wraps inside its parentheses.
      partCascaded(cell(offset), "--orz-cell-bg")
        ?.replace(/\s+/g, " ")
        .replace(/\( | \)/g, (found) => found.trim());
    expect(ground(6)).toBe("var(--orz-cell-fill)");
    fireEvent.pointerMove(cell(5));
    expect(ground(5)).toBe(
      "color-mix(in oklch, var(--orz-cell-fill) 60%, var(--orz-hex-hover))",
    );
    // A faded 00 is in ink again under the pointer.
    fireEvent.pointerMove(cell(3));
    expect(ground(3)).toBe("var(--orz-hex-hover)");
    expect(partCascaded(cell(3), "color")).toBeUndefined();
  });

  it("gives way to a class of the caller's in every state", () => {
    const own = setup();
    own.root.focus();
    // In the groove, hard against the block.
    expect(partCascaded(own.root, "outline")).toBe(
      "var(--orz-focus-width) var(--orz-focus-style) var(--orz-ring)",
    );
    expect(partCascaded(own.root, "outline-offset")).toBe(
      "calc(-1 * var(--orz-spacing-lip))",
    );
    own.unmount();
    const { root } = setup({ className: "max-w-64 outline-destructive" });
    expect(partDeclaration(root, "max-width")?.layer).toBe("utilities");
    root.focus();
    expect(partDeclaration(root, "outline-color")).toMatchObject({
      value: "var(--orz-destructive)",
      layer: "utilities",
    });
  });

  // happy-dom lays nothing out: what a view needs with its look off is held to the base layer.
  it("fits a control code's two letters in a row by its base alone", () => {
    const { cell } = setup();
    const letters = cell(3, "text").querySelector(
      ".orz-hex-control",
    ) as Element;
    expect(letters.textContent).toBe("NU");
    for (const [property, value] of [
      ["display", "grid"],
      ["font-size", ".55em"],
      ["line-height", "1"],
    ] as const)
      expect(partDeclaration(letters, property), property).toMatchObject({
        value,
        layer: "orz.base",
      });
  });

  it("leaves the room a selection's outline takes to the look, whose padding it is taken from", () => {
    const { root } = setup();
    const spacer = root.querySelector(".orz-hex-spacer") as Element;
    expect(partDeclaration(spacer, "min-width")).toMatchObject({
      value: "100%",
      layer: "orz.base",
    });
    expect(partCascaded(spacer, "box-sizing")).toBe("content-box");
    const scroller = root.querySelector(".orz-hex-scroller") as Element;
    for (const [el, property] of [
      [spacer, "padding-left"],
      [spacer, "padding-right"],
      [spacer, "margin-left"],
      [spacer, "margin-right"],
      [scroller, "padding-left"],
      [scroller, "padding-right"],
    ] as const)
      expect(partDeclaration(el, property)?.layer, property).toBe(
        "orz.default",
      );
  });

  it("adds small wheel steps up to whole rows when scaled", () => {
    const huge: ByteSource = {
      size: 2 ** 32,
      read: (_offset, length) => new Uint8Array(length),
    };
    const { root } = setup({ source: huge });
    const scroller = root.querySelector(".orz-hex-scroller") as HTMLElement;
    const first = () =>
      root.querySelector(".orz-hex-layer .orz-hex-addr")?.textContent;
    fireEvent.wheel(scroller, { deltaY: 8 });
    fireEvent.wheel(scroller, { deltaY: 8 });
    expect(first()).toBe("00000000");
    fireEvent.wheel(scroller, { deltaY: 8 });
    expect(first()).toBe("00000010");
  });

  it("survives a source whose read throws synchronously", async () => {
    const onReadError = vi.fn();
    const error = new Error("boom");
    const throwing: ByteSource = {
      size: 100,
      read() {
        throw error;
      },
    };
    const { cell } = setup({ source: throwing, onReadError });
    await waitFor(() => expect(cell(0).textContent).toBe("??"));
    expect(onReadError).toHaveBeenCalledWith(error, 0);
    expect(onReadError.mock.calls.length).toBeLessThan(4);
  });

  it("re-renders a sync source changed in place", () => {
    const buf = new Uint8Array(64);
    let notify: (() => void) | undefined;
    const mutable: ByteSource = {
      size: 64,
      read: (offset, length) => buf.subarray(offset, offset + length),
      subscribe: (listener) => {
        notify = listener;
        return () => {
          notify = undefined;
        };
      },
    };
    const { cell } = setup({ source: mutable });
    expect(cell(0).textContent).toBe("00");
    act(() => {
      buf[0] = 0xab;
      notify?.();
    });
    expect(cell(0).textContent).toBe("AB");
  });

  it("clears the read error once the page reads again", async () => {
    let fail = true;
    let notify: (() => void) | undefined;
    const flaky: ByteSource = {
      size: 100,
      read: (offset, length) =>
        fail
          ? Promise.reject(new Error("offline"))
          : Promise.resolve(BYTES.subarray(offset, offset + length)),
      subscribe: (listener) => {
        notify = listener;
        return () => {
          notify = undefined;
        };
      },
    };
    const { root, cell } = setup({ source: flaky });
    const status = () => root.querySelector(".orz-hex-status")?.textContent;
    await waitFor(() => expect(status()).toContain("Read failed at 0x0"));
    fail = false;
    act(() => notify?.());
    await waitFor(() => expect(cell(0).textContent).toBe("41"));
    expect(status()).not.toContain("Read failed");
  });
});

const utf8Bytes = (...parts: Array<string | number[]>) =>
  Uint8Array.from(
    parts.flatMap((part) =>
      typeof part === "string" ? [...new TextEncoder().encode(part)] : part,
    ),
  );

const hovered = (root: HTMLElement) =>
  [...root.querySelectorAll("[data-hover]")].map(
    (el) => `${el.getAttribute("data-pane")}${el.getAttribute("data-offset")}`,
  );

describe("HexView encodings", () => {
  it("draws a multi-byte glyph in its first cell, over continuation cells", () => {
    const { cell } = setup({
      source: bytesSource(Uint8Array.of(0xe4, 0xb8, 0x96, 0xe7, 0x95, 0x8c)),
      encoding: "utf-8",
    });
    for (const [lead, glyph] of [
      [0, "世"],
      [3, "界"],
    ] as const) {
      const first = cell(lead, "text");
      expect(first.getAttribute("data-kind")).toBe("char");
      const box = first.querySelector(".orz-hex-glyph") as HTMLElement;
      expect(box.textContent).toBe(glyph);
      expect(box.style.getPropertyValue("--orz-hex-glyph-span")).toBe("3");
      expect(box.style.getPropertyValue("--orz-hex-glyph-squeeze")).toBe("1");
      for (const offset of [lead + 1, lead + 2]) {
        expect(cell(offset, "text").getAttribute("data-kind")).toBe(
          "continuation",
        );
        expect(cell(offset, "text").textContent).toBe("");
      }
      for (const offset of [lead, lead + 1, lead + 2]) {
        for (const pane of ["hex", "text"] as const) {
          expect(cell(offset, pane).getAttribute("data-glyph")).toBe(
            String(lead),
          );
          expect(cell(offset, pane).getAttribute("data-glyph-length")).toBe(
            "3",
          );
        }
      }
    }
  });

  it("draws a glyph crossing the row end on its starting row, squeezed", () => {
    const { cell } = setup({
      source: bytesSource(utf8Bytes("A".repeat(15), "世B")),
      encoding: "utf-8",
    });
    const box = cell(15, "text").querySelector(".orz-hex-glyph") as HTMLElement;
    expect(box.textContent).toBe("世");
    expect(box.style.getPropertyValue("--orz-hex-glyph-span")).toBe("1");
    expect(
      Number(box.style.getPropertyValue("--orz-hex-glyph-squeeze")),
    ).toBeLessThan(1);
    for (const offset of [16, 17]) {
      expect(cell(offset, "text").getAttribute("data-kind")).toBe(
        "continuation",
      );
      expect(cell(offset, "text").querySelector(".orz-hex-glyph")).toBeNull();
      expect(cell(offset, "hex").getAttribute("data-glyph")).toBe("15");
      expect(cell(offset, "hex").getAttribute("data-glyph-length")).toBe("3");
    }
    expect(cell(18, "text").textContent).toBe("B");
  });

  it("hovers a glyph's bytes in both panes, across the row boundary", () => {
    const { root, cell } = setup({
      source: bytesSource(utf8Bytes("A".repeat(15), "世B")),
      encoding: "utf-8",
    });
    fireEvent.pointerMove(cell(16, "text"));
    expect(hovered(root)).toEqual([
      "hex15",
      "text15",
      "hex16",
      "hex17",
      "text16",
      "text17",
    ]);
    fireEvent.pointerMove(cell(18));
    expect(hovered(root)).toEqual(["hex18", "text18"]);
  });

  it("hovers a glyph whole when it spans three rows", () => {
    const { root, cell } = setup({
      source: bytesSource(utf8Bytes("A", "😀", "B")),
      encoding: "utf-8",
      columns: 2,
      groupSize: 0,
    });
    fireEvent.pointerMove(cell(2, "text"));
    expect(hovered(root).filter((id) => id.startsWith("hex"))).toEqual([
      "hex1",
      "hex2",
      "hex3",
      "hex4",
    ]);
  });

  it("hovers by the new encoding's glyphs after a switch", () => {
    const glyphs = bytesSource(utf8Bytes("世界"));
    const { root, cell, rerender } = setup({
      source: glyphs,
      encoding: "utf-8",
    });
    fireEvent.pointerMove(cell(1, "text"));
    expect(hovered(root)).toHaveLength(6);
    rerender(<HexView source={glyphs} rows={4} encoding="ascii" />);
    expect(hovered(root)).toEqual(["hex1", "text1"]);
  });

  it("copies the text pane as displayed, from mid-glyph to mid-glyph", () => {
    const setData = vi.fn();
    const { root } = setup({
      source: bytesSource(utf8Bytes("A世B界C")),
      encoding: "utf-8",
      // 世 is 1–3, B is 4 and 界 5–7: the selection starts and ends inside a glyph.
      selection: { anchor: 2, focus: 6, pane: "text" },
    });
    root.focus();
    fireEvent.copy(root, { clipboardData: { setData } });
    expect(setData).toHaveBeenCalledWith("text/plain", "B界");
  });

  it("announces the glyph a continuation byte belongs to", () => {
    const { root } = setup({
      source: bytesSource(utf8Bytes("A".repeat(15), "世B")),
      encoding: "utf-8",
      defaultSelection: { anchor: 0, focus: 0, pane: "text" },
    });
    fireEvent.keyDown(root, { key: "ArrowDown" });
    expect(root.querySelector(".orz-hex-live")?.textContent).toBe(
      "0x10: B8 (世)",
    );
  });

  it("switches the encoding without touching the selection or the scroll", () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    const selection: HexSelection = { anchor: 0xc1, focus: 0xc1, pane: "text" };
    let handle: HexViewHandle | null = null;
    const { cell, root, rerender, onSelectionChange } = setup({
      source: bytesSource(bytes),
      selection,
      ref: (h: HexViewHandle | null) => {
        handle = h;
      },
    });
    act(() => handle?.scrollToOffset(0xc0, "start"));
    expect(cell(0xc0, "text").getAttribute("data-kind")).toBe("dot");
    rerender(
      <HexView
        source={bytesSource(bytes)}
        rows={4}
        selection={selection}
        encoding="windows-1251"
        onSelectionChange={onSelectionChange}
      />,
    );
    expect(cell(0xc0, "text").textContent).toBe("А");
    expect(cell(0xc1, "text").hasAttribute("data-sel")).toBe(true);
    expect(
      root.querySelector(".orz-hex-layer .orz-hex-addr")?.textContent,
    ).toBe("00C0");
    expect(onSelectionChange).not.toHaveBeenCalled();
  });

  it("keeps a row loading until its lookahead's page arrives", async () => {
    const PAGE = 65536;
    const pending = new Map<number, () => void>();
    const big: ByteSource = {
      size: PAGE + 64,
      read: (offset, length) =>
        new Promise((resolve) => {
          pending.set(offset, () => resolve(new Uint8Array(length).fill(0x41)));
        }),
    };
    const view = (encoding: HexEncoding) => (
      <HexView source={big} rows={1} encoding={encoding} />
    );
    let handle: HexViewHandle | null = null;
    const { container, rerender } = render(
      <HexView
        source={big}
        rows={1}
        encoding="utf-8"
        ref={(h: HexViewHandle | null) => {
          handle = h;
        }}
      />,
    );
    act(() => handle?.scrollToOffset(PAGE - 16, "start"));
    const cell = (pane: string, offset: number) =>
      container.querySelector(
        `[data-pane="${pane}"][data-offset="${offset}"]`,
      ) as HTMLElement;
    await waitFor(() => expect(pending.has(0)).toBe(true));
    await act(async () => pending.get(0)?.());
    // The hex pane shows the row's own bytes; only the text pane waits.
    expect(cell("hex", PAGE - 1).textContent).toBe("41");
    expect(cell("text", PAGE - 1).getAttribute("data-state")).toBe("loading");
    rerender(view("ascii"));
    expect(cell("text", PAGE - 1).textContent).toBe("A");
    rerender(view("utf-8"));
    expect(cell("text", PAGE - 1).getAttribute("data-state")).toBe("loading");
    await waitFor(() => expect(pending.has(PAGE)).toBe(true));
    await act(async () => pending.get(PAGE)?.());
    await waitFor(() => expect(cell("text", PAGE - 1).textContent).toBe("A"));
  });

  it("shows a row's bytes when only its lookbehind page failed", async () => {
    const PAGE = 65536;
    const failing: ByteSource = {
      size: PAGE * 2,
      read: async (offset, length) => {
        if (offset < PAGE) throw new Error("unreadable");
        return new Uint8Array(length).fill(0x41);
      },
    };
    let handle: HexViewHandle | null = null;
    const { container } = render(
      <HexView
        source={failing}
        rows={1}
        encoding="shift_jis"
        onReadError={() => {}}
        ref={(h: HexViewHandle | null) => {
          handle = h;
        }}
      />,
    );
    act(() => handle?.scrollToOffset(PAGE, "start"));
    const cell = (pane: string) =>
      container.querySelector(
        `[data-pane="${pane}"][data-offset="${PAGE}"]`,
      ) as HTMLElement;
    await waitFor(() =>
      expect(cell("text").getAttribute("data-state")).toBe("error"),
    );
    expect(cell("hex").textContent).toBe("41");
    expect(cell("hex").getAttribute("data-state")).toBeNull();
  });

  it("leaves a copy from the header native", () => {
    const onCopy = vi.fn();
    const { root } = setup({
      selection: { anchor: 0, focus: 3, pane: "hex" },
      onCopy,
    });
    const trigger = root.querySelector(".orz-hex-encoding") as HTMLElement;
    // A ghost button as tall as the dense row; a touch pointer gets the
    // touch spacing to hit.
    expect(readPart(trigger, "button")?.variant).toBe("ghost");
    expect(readPart(trigger, "button")?.size).toBe("xs");
    // Placed for its hit area, which on touch is its layout contained and a
    // ::after of at least the touch spacing each way.
    for (const touch of [false, true])
      expect(buttonCascaded(trigger, "position", { touch })).toBe("relative");
    expect(buttonCascaded(trigger, "contain", { touch: true })).toBe("layout");
    expect(
      buttonCascaded(trigger, "content", { touch: true, after: true }),
    ).toBe('""');
    for (const side of ["min-width", "min-height"])
      expect(buttonPx(trigger, side, { touch: true, after: true }), side).toBe(
        px("var(--orz-spacing-touch)"),
      );
    const setData = vi.fn();
    fireEvent.copy(trigger, { clipboardData: { setData } });
    expect(setData).not.toHaveBeenCalled();
    expect(onCopy).not.toHaveBeenCalled();
  });

  it("renders the plain label when the picker is hidden", () => {
    const { root } = setup({
      encoding: "windows-1252",
      showEncodingPicker: false,
    });
    const header = root.querySelector(".orz-hex-header") as HTMLElement;
    expect(header.querySelector(".orz-hex-encoding")).toBeNull();
    expect(header.querySelector(".orz-hex-text-label")?.textContent).toBe(
      "Windows-1252 (Western)",
    );
  });

  it("labels an encoding this runtime lacks as the ASCII it renders", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { root } = setup({
      encoding: "not-an-encoding" as HexEncoding,
      showEncodingPicker: false,
    });
    expect(root.querySelector(".orz-hex-text-label")?.textContent).toBe(
      "ASCII",
    );
    warn.mockRestore();
  });

  it("starts the picker's word where the column's text does, and its menu at a width of its own", () => {
    const { root } = setup();
    const trigger = root.querySelector(".orz-hex-encoding") as HTMLElement;
    expect(partCascaded(trigger, "margin-left")).toBe("-.5rem");
    expect(partCascaded(trigger, "max-width")).toBe("100%");
    const icon = trigger.querySelector("svg") as Element;
    expect(partCascaded(icon, "color")).toBe("var(--orz-muted-foreground)");
    fireEvent.click(trigger);
    // FilterMenu's own width, in the same layer, weighs less, whichever file loads first.
    const menu = document.querySelector(".orz-hex-encoding-menu") as Element;
    expect(partDeclaration(menu, "width")).toMatchObject({
      value: "20rem",
      layer: "orz.context",
      selector: ".orz-hex-encoding-menu",
    });
  });

  it("switches through the header picker, and keeps its keys from the grid", async () => {
    const onEncodingChange = vi.fn();
    const { root, cell, onSelectionChange } = setup({
      defaultSelection: { anchor: 5, focus: 5, pane: "hex" },
      onEncodingChange,
    });
    const trigger = root.querySelector(".orz-hex-encoding") as HTMLElement;
    // Named by what it is and what it shows.
    expect(screen.getByRole("button", { name: "Text encoding: ASCII" })).toBe(
      trigger,
    );
    expect(trigger.textContent).toBe("ASCII");
    expect(cell(19, "text").getAttribute("data-kind")).toBe("dot");

    fireEvent.keyDown(trigger, { key: "ArrowRight" });
    fireEvent.click(trigger);
    const box = screen.getByRole("combobox", { name: "Filter encodings" });
    await waitFor(() => expect(document.activeElement).toBe(box));
    const listbox = screen.getByRole("listbox", { name: "Text encodings" });
    const groups = () =>
      within(listbox)
        .queryAllByRole("group")
        .map(
          (el) =>
            document.getElementById(el.getAttribute("aria-labelledby") ?? "")
              ?.textContent,
        );
    expect(groups()).toEqual(["Western", "Unicode", "East Asian", "Other"]);

    const options = () =>
      within(listbox)
        .queryAllByRole("option")
        .map((el) => el.textContent);
    fireEvent.change(box, { target: { value: "cyril" } });
    expect(options()).toEqual([
      "Windows-1251 (Cyrillic)",
      "ISO-8859-5 (Cyrillic)",
      "IBM866 (Cyrillic DOS)",
    ]);
    expect(groups()).toEqual(["Other"]);
    fireEvent.keyDown(box, { key: "ArrowDown" });
    fireEvent.keyDown(box, { key: "ArrowUp" });
    fireEvent.keyDown(box, { key: "ArrowRight" });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onSelectionChange).not.toHaveBeenCalled();
    expect(onEncodingChange).toHaveBeenCalledWith("windows-1251");
    expect(onEncodingChange).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(
      (root.querySelector(".orz-hex-encoding") as HTMLElement).textContent,
    ).toBe("Windows-1251 (Cyrillic)");
    expect(
      screen.getByRole("button", {
        name: "Text encoding: Windows-1251 (Cyrillic)",
      }),
    ).toBe(root.querySelector(".orz-hex-encoding"));
    expect(cell(19, "text").textContent).toBe("Ж");
    expect(onSelectionChange).not.toHaveBeenCalled();
  });

  it("filters the picker by aliases and ids, and says when nothing matches", () => {
    const { root } = setup({ encoding: "utf-8" });
    fireEvent.click(root.querySelector(".orz-hex-encoding") as HTMLElement);
    const box = screen.getByRole("combobox", { name: "Filter encodings" });
    const options = () =>
      screen
        .queryAllByRole("option")
        .map((el) => el.querySelector(".orz-hex-encoding-label")?.textContent);
    const aliases = () =>
      screen
        .queryAllByRole("option")
        .map((el) => el.querySelector(".orz-hex-encoding-alias")?.textContent);
    const checked = () =>
      screen
        .queryAllByRole("option")
        .filter((el) => el.hasAttribute("data-selected"))
        .map((el) => el.textContent);
    expect(checked()).toEqual(["UTF-8"]);
    fireEvent.change(box, { target: { value: "sjis" } });
    expect(options()).toEqual(["Shift_JIS"]);
    // The name it matched by, since the label does not show it.
    expect(aliases()).toEqual(["sjis"]);
    fireEvent.change(box, { target: { value: "utf8" } });
    expect(options()).toEqual(["UTF-8"]);
    expect(aliases()).toEqual([undefined]);
    fireEvent.change(box, { target: { value: "cp1252" } });
    expect(options()).toEqual(["Windows-1252 (Western)"]);
    fireEvent.change(box, { target: { value: "8859 15" } });
    expect(options()).toEqual(["ISO-8859-15 (Western)"]);
    fireEvent.change(box, { target: { value: "gbk" } });
    expect(options()).toEqual(["GB18030 (GBK)"]);
    expect(screen.getByRole("listbox").querySelector("mark")?.textContent).toBe(
      "GBK",
    );
    fireEvent.change(box, { target: { value: "asian" } });
    expect(options()).toEqual([
      "Shift_JIS",
      "EUC-JP",
      "GB18030 (GBK)",
      "Big5",
      "EUC-KR",
    ]);
    fireEvent.change(box, { target: { value: "klingon" } });
    expect(options()).toEqual([]);
    expect(screen.getByText('No encodings match "klingon"')).toBeTruthy();
  });
});
