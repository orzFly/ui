import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "../src/components/sonner.tsx";
import {
  copyToClipboard,
  offerCopy,
  writeClipboard,
  writeClipboardQuietly,
} from "../src/lib/clipboard.ts";
import { fakeCopyCommand } from "./fake-copy-command.ts";
import { dismissToasts } from "./toasts.ts";

const READY = "Ready to copy";
const UNAVAILABLE = "Clipboard is unavailable in this browser";

/** The offer's Copy button, once sonner has mounted the toast. */
const copyButton = () => screen.findByRole("button", { name: "Copy" });

/** A text sonner shows, gone once its toast has left. */
const gone = (text: string) =>
  waitFor(() => expect(screen.queryByText(text)).toBeNull());

beforeEach(() => {
  // A page served over plain http from another machine.
  vi.stubGlobal("navigator", {});
  render(<Toaster />);
});

afterEach(async () => {
  await dismissToasts();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, "execCommand");
});

describe("offerCopy", () => {
  it("copies in its own press and says so", async () => {
    const { clipboard } = fakeCopyCommand();
    let offered!: ReturnType<typeof offerCopy>;
    act(() => {
      offered = offerCopy("the text", { copied: "Link copied" });
    });
    expect(await screen.findByText(READY)).toBeTruthy();
    fireEvent.click(await copyButton());
    expect(clipboard).toEqual(["the text"]);
    expect(await offered).toBe("copied");
    expect(await screen.findByText("Link copied")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Copy" })).toBeNull();
  });

  it("closes without a word when the caller reports the copy", async () => {
    const { clipboard } = fakeCopyCommand();
    let offered!: ReturnType<typeof offerCopy>;
    act(() => {
      offered = offerCopy("the text");
    });
    fireEvent.click(await copyButton());
    expect(await offered).toBe("copied");
    expect(clipboard).toEqual(["the text"]);
    await gone(READY);
  });

  it("says the failure when even its own press is refused", async () => {
    fakeCopyCommand({ inPress: false });
    let offered!: ReturnType<typeof offerCopy>;
    act(() => {
      offered = offerCopy("the text", { copied: "Link copied" });
    });
    fireEvent.click(await copyButton());
    expect(await offered).toBe("unavailable");
    expect(await screen.findByText(UNAVAILABLE)).toBeTruthy();
  });

  it("leaves a refusal to the caller when it reports the copy", async () => {
    fakeCopyCommand({ inPress: false });
    let offered!: ReturnType<typeof offerCopy>;
    act(() => {
      offered = offerCopy("the text");
    });
    fireEvent.click(await copyButton());
    expect(await offered).toBe("unavailable");
    await gone(READY);
    expect(screen.queryByText(UNAVAILABLE)).toBeNull();
  });

  it("is closed by a newer offer", async () => {
    let first!: ReturnType<typeof offerCopy>;
    act(() => {
      first = offerCopy("old");
    });
    await screen.findByText(READY);
    act(() => {
      void offerCopy("new");
    });
    expect(await first).toBe("dismissed");
    await waitFor(() => expect(screen.getAllByText(READY)).toHaveLength(1));
  });

  it("is closed by a copy made meanwhile, such as a selection's", async () => {
    let offered!: ReturnType<typeof offerCopy>;
    act(() => {
      offered = offerCopy("old");
    });
    await screen.findByText(READY);
    fireEvent.copy(document.body);
    expect(await offered).toBe("dismissed");
    await gone(READY);
  });

  it("is closed by a copy written meanwhile through the Clipboard API", async () => {
    const writeText = vi.fn(async () => {});
    let offered!: ReturnType<typeof offerCopy>;
    act(() => {
      offered = offerCopy("old");
    });
    await screen.findByText(READY);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    expect(await writeClipboardQuietly("newer")).toBe("copied");
    expect(await offered).toBe("dismissed");
  });

  it("is closed unpressed as dismissed", async () => {
    let offered!: ReturnType<typeof offerCopy>;
    act(() => {
      offered = offerCopy("the text");
    });
    await screen.findByText(READY);
    act(() => {
      toast.dismiss();
    });
    expect(await offered).toBe("dismissed");
  });
});

describe("a copy that outlasted its press", () => {
  it("is offered by writeClipboard, which resolves once the offer copies", async () => {
    const { clipboard, setInPress } = fakeCopyCommand({ inPress: false });
    let copied!: Promise<boolean>;
    act(() => {
      copied = writeClipboard("the text");
    });
    const button = await copyButton();
    expect(screen.queryByText(UNAVAILABLE)).toBeNull();
    setInPress(true);
    fireEvent.click(button);
    expect(await copied).toBe(true);
    expect(clipboard).toEqual(["the text"]);
    expect(await screen.findByText("Copied")).toBeTruthy();
  });

  it("is offered by copyToClipboard, which says its own words once copied", async () => {
    const { setInPress } = fakeCopyCommand({ inPress: false });
    let copied!: Promise<boolean>;
    act(() => {
      copied = copyToClipboard("the text", "Link copied");
    });
    const button = await copyButton();
    setInPress(true);
    fireEvent.click(button);
    expect(await copied).toBe(true);
    expect(await screen.findByText("Link copied")).toBeTruthy();
  });

  it("is offered once text that arrived after the press is in hand", async () => {
    const { clipboard, setInPress } = fakeCopyCommand();
    let arrive!: (text: string) => void;
    let copied!: Promise<boolean>;
    act(() => {
      copied = writeClipboard(new Promise((resolve) => (arrive = resolve)));
    });
    setInPress(false);
    await act(async () => arrive("late"));
    const button = await copyButton();
    setInPress(true);
    fireEvent.click(button);
    expect(await copied).toBe(true);
    expect(clipboard).toEqual(["late"]);
  });

  it("still toasts the failure where there is no copy command at all", async () => {
    let copied!: Promise<boolean>;
    act(() => {
      copied = writeClipboard("the text");
    });
    expect(await copied).toBe(false);
    expect(await screen.findByText(UNAVAILABLE)).toBeTruthy();
    expect(screen.queryByText(READY)).toBeNull();
  });
});
