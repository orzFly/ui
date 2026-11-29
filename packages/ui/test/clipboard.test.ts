import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  copyToClipboard,
  writeClipboard,
  writeClipboardQuietly,
} from "../src/lib/clipboard.ts";
import { fakeCopyCommand } from "./fake-copy-command.ts";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    dismiss: vi.fn(),
  }),
}));

const writeText = vi.fn<(text: string) => Promise<void>>();

beforeEach(() => {
  writeText.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, "execCommand");
  vi.mocked(toast).mockClear();
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
});

describe("writeClipboard", () => {
  it("copies without a word on success", async () => {
    expect(await writeClipboard("a")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("a");
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("leaves the copy command alone where the Clipboard API writes", async () => {
    const { execCommand } = fakeCopyCommand();
    expect(await writeClipboard("a")).toBe(true);
    expect(execCommand).not.toHaveBeenCalled();
  });

  it("toasts a failure", async () => {
    writeText.mockRejectedValue(new Error("denied"));
    expect(await writeClipboard("a")).toBe(false);
    expect(toast.error).toHaveBeenCalledOnce();
  });

  it("copies through the copy command where the Clipboard API refuses", async () => {
    writeText.mockRejectedValue(new Error("Document is not focused"));
    const { clipboard } = fakeCopyCommand();
    expect(await writeClipboard("a")).toBe(true);
    expect(clipboard).toEqual(["a"]);
    expect(toast.error).not.toHaveBeenCalled();
  });

  describe("on a page without the Clipboard API, as plain http from another machine is", () => {
    beforeEach(() => {
      vi.stubGlobal("navigator", {});
    });

    it("copies through the copy command", async () => {
      const { clipboard } = fakeCopyCommand();
      expect(await writeClipboard("line 1\nline 2")).toBe(true);
      expect(clipboard).toEqual(["line 1\nline 2"]);
      expect(toast.error).not.toHaveBeenCalled();
    });

    it("copies before anything is awaited, while the press still counts", () => {
      const { clipboard } = fakeCopyCommand();
      void writeClipboard("a");
      expect(clipboard).toEqual(["a"]);
    });

    it("keeps its text from the page's own copy handlers", async () => {
      const { clipboard } = fakeCopyCommand();
      const own = vi.fn((event: ClipboardEvent) => {
        event.clipboardData?.setData("text/plain", "the selection");
        event.preventDefault();
      });
      document.addEventListener("copy", own);
      try {
        expect(await writeClipboard("a")).toBe(true);
      } finally {
        document.removeEventListener("copy", own);
      }
      expect(own).not.toHaveBeenCalled();
      expect(clipboard).toEqual(["a"]);
    });

    it("offers the copy, not a failure, once the press is over", () => {
      const { clipboard } = fakeCopyCommand({ inPress: false });
      void writeClipboard("a");
      return vi.waitFor(() => {
        expect(toast).toHaveBeenCalledWith(
          "Ready to copy",
          expect.objectContaining({ action: expect.anything() }),
        );
        expect(clipboard).toEqual([]);
        expect(toast.error).not.toHaveBeenCalled();
      });
    });

    it("toasts where there is no copy command either", async () => {
      expect(await writeClipboard("a")).toBe(false);
      expect(toast.error).toHaveBeenCalledOnce();
    });
  });
});

/** A promise and the hand that settles it. */
function later<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

describe("writeClipboardQuietly", () => {
  it("copies without a word", async () => {
    expect(await writeClipboardQuietly("a")).toBe("copied");
    expect(writeText).toHaveBeenCalledWith("a");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("fails without a word", async () => {
    writeText.mockRejectedValue(new Error("denied"));
    expect(await writeClipboardQuietly("a")).toBe("unavailable");
    expect(toast.error).not.toHaveBeenCalled();
  });

  describe("without the Clipboard API", () => {
    beforeEach(() => {
      vi.stubGlobal("navigator", {});
    });

    it("copies through the copy command", async () => {
      const { clipboard } = fakeCopyCommand();
      expect(await writeClipboardQuietly("a")).toBe("copied");
      expect(clipboard).toEqual(["a"]);
    });

    it("needs a press of its own once the press is over", async () => {
      const { clipboard } = fakeCopyCommand({ inPress: false });
      expect(await writeClipboardQuietly("a")).toBe("needs-press");
      expect(clipboard).toEqual([]);
    });

    it("is unavailable where there is no copy command", async () => {
      expect(await writeClipboardQuietly("a")).toBe("unavailable");
    });

    it("copies text that arrives while the press still counts", async () => {
      const { clipboard } = fakeCopyCommand();
      const text = later<string>();
      const outcome = writeClipboardQuietly(text.promise);
      text.resolve("late");
      expect(await outcome).toBe("copied");
      expect(clipboard).toEqual(["late"]);
    });

    it("needs a press of its own for text that arrives after the press", async () => {
      const { clipboard, setInPress } = fakeCopyCommand();
      const text = later<string>();
      const outcome = writeClipboardQuietly(text.promise);
      setInPress(false);
      text.resolve("late");
      expect(await outcome).toBe("needs-press");
      expect(clipboard).toEqual([]);
    });

    it("rejects when the text does", async () => {
      const { execCommand } = fakeCopyCommand();
      const failed = new Error("read failed");
      await expect(writeClipboardQuietly(Promise.reject(failed))).rejects.toBe(
        failed,
      );
      expect(execCommand).not.toHaveBeenCalled();
    });
  });

  describe("with text still on its way, where the Clipboard API takes items", () => {
    const write = vi.fn<(items: ClipboardItem[]) => Promise<void>>();

    class Item {
      items: Record<string, Promise<Blob>>;
      constructor(items: Record<string, Promise<Blob>>) {
        this.items = items;
      }
    }

    beforeEach(() => {
      write.mockReset().mockResolvedValue(undefined);
      vi.stubGlobal("navigator", { clipboard: { writeText, write } });
      vi.stubGlobal("ClipboardItem", Item);
    });

    it("hands the item over inside the press, before the text arrives", async () => {
      const text = later<string>();
      const outcome = writeClipboardQuietly(text.promise);
      expect(write).toHaveBeenCalledOnce();
      text.resolve("late");
      expect(await outcome).toBe("copied");
      const [[[item]]] = write.mock.calls as unknown as [[[Item]]];
      const blob = await item.items["text/plain"];
      expect(await blob?.text()).toBe("late");
      expect(writeText).not.toHaveBeenCalled();
    });

    it("writes the text once it arrives where the item is refused", async () => {
      write.mockRejectedValue(new TypeError("promises are not supported"));
      const text = later<string>();
      const outcome = writeClipboardQuietly(text.promise);
      text.resolve("late");
      expect(await outcome).toBe("copied");
      expect(writeText).toHaveBeenCalledWith("late");
    });

    it("rejects when the text does", async () => {
      const failed = new Error("read failed");
      write.mockImplementation(async ([item]) => {
        await (item as unknown as Item).items["text/plain"];
      });
      await expect(writeClipboardQuietly(Promise.reject(failed))).rejects.toBe(
        failed,
      );
      expect(writeText).not.toHaveBeenCalled();
    });
  });
});

describe("copyToClipboard", () => {
  it("says what was copied", async () => {
    expect(await copyToClipboard("a", "Code copied")).toBe(true);
    expect(toast.success).toHaveBeenCalledWith("Code copied");
  });

  it("says what was copied through the copy command too", async () => {
    vi.stubGlobal("navigator", {});
    const { clipboard } = fakeCopyCommand();
    expect(await copyToClipboard("a", "Code copied")).toBe(true);
    expect(clipboard).toEqual(["a"]);
    expect(toast.success).toHaveBeenCalledWith("Code copied");
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("toasts a failure only", async () => {
    writeText.mockRejectedValue(new Error("denied"));
    expect(await copyToClipboard("a", "Code copied")).toBe(false);
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledOnce();
  });
});
