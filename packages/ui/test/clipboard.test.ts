import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  copyToClipboard,
  writeClipboard,
  writeClipboardQuietly,
} from "../src/lib/clipboard.ts";
import { fakeCopyCommand } from "./fake-copy-command.ts";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const writeText = vi.fn<(text: string) => Promise<void>>();

beforeEach(() => {
  writeText.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, "execCommand");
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

    it("toasts once the press is over and the command is refused", async () => {
      const { clipboard } = fakeCopyCommand({ inPress: false });
      expect(await writeClipboard("a")).toBe(false);
      expect(clipboard).toEqual([]);
      expect(toast.error).toHaveBeenCalledOnce();
    });

    it("toasts where there is no copy command either", async () => {
      expect(await writeClipboard("a")).toBe(false);
      expect(toast.error).toHaveBeenCalledOnce();
    });
  });
});

describe("writeClipboardQuietly", () => {
  it("copies without a word", async () => {
    expect(await writeClipboardQuietly("a")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("a");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("fails without a word", async () => {
    writeText.mockRejectedValue(new Error("denied"));
    expect(await writeClipboardQuietly("a")).toBe(false);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("copies through the copy command without the Clipboard API", async () => {
    vi.stubGlobal("navigator", {});
    const { clipboard } = fakeCopyCommand();
    expect(await writeClipboardQuietly("a")).toBe(true);
    expect(clipboard).toEqual(["a"]);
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
