import { builtinThemes } from "@orz/themes";
import { act, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "../src/components/sonner.tsx";
import { sel } from "../src/names/index.ts";
import { createThemeStore, ThemeProvider } from "../src/theme/index.ts";
import { drawn, partCascaded, partPx, px } from "./part-css.ts";
import { dismissToasts } from "./toasts.ts";

/** sonner mounts its list only once a toast exists, and not synchronously. */
async function toasterTheme() {
  act(() => {
    toast("Saved");
  });
  const list = await waitFor(() => {
    const found = document.querySelector("[data-sonner-toaster]");
    if (found === null) throw new Error("no toast list yet");
    return found;
  });
  return list.getAttribute("data-sonner-theme");
}

afterEach(async () => {
  await dismissToasts();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("Toaster", () => {
  it("takes the provider's color scheme, not the OS's", async () => {
    // The OS says light, so a toaster following the OS would come out light.
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }));
    const store = createThemeStore({
      storageKey: "app-theme",
      themes: builtinThemes,
    });
    store.setPref({ ui: { theme: "dracula", mode: "dark" } });
    render(
      <ThemeProvider store={store}>
        <Toaster />
      </ThemeProvider>,
    );
    expect(await toasterTheme()).toBe("dark");
    store.dispose();
  });

  it("renders light with no provider", async () => {
    render(<Toaster />);
    expect(await toasterTheme()).toBe("light");
  });
});

// What the sonner look draws, read from its CSS (part-css.ts) and held to the classes it was
// written in, and what the Toaster sets inline over sonner's own stylesheet, which no layer beats.
describe("a toast's look", () => {
  const kept = { duration: Number.POSITIVE_INFINITY } as const;

  /** The list item of the toast titled `title`, once sonner has drawn it. */
  async function toastTitled(title: string) {
    const item = (await screen.findByText(title)).closest<HTMLElement>(
      "[data-sonner-toast]",
    );
    if (item === null) throw new Error(`no toast "${title}"`);
    return item;
  }

  it("draws the overlay's shadow and the rule's edge over sonner's, a rich-coloured or inverted toast's too", async () => {
    render(<Toaster />);
    act(() => {
      toast("Saved", kept);
      toast.success("Backup complete", { ...kept, richColors: true });
      toast("Reconnected", { ...kept, invert: true });
    });
    for (const title of ["Saved", "Backup complete", "Reconnected"]) {
      const item = await toastTitled(title);
      // sonner's stylesheet is outside any layer: only an inline style draws over it.
      expect(item.style.getPropertyValue("box-shadow"), title).toMatch(
        /, var\(--orz-shadow-overlay\)$/,
      );
      expect(item.style.getPropertyValue("border-color"), title).toBe(
        "var(--orz-border)",
      );
    }
  });

  it("draws a toast sonner leaves unstyled in the overlay's corner and edge", async () => {
    render(<Toaster />);
    act(() => {
      toast("Plain", { ...kept, unstyled: true });
    });
    const item = await toastTitled("Plain");
    for (const [classes, property] of [
      ["rounded-overlay", "border-radius"],
      ["border", "border-width"],
      ["border", "border-style"],
    ] as const)
      expect(partCascaded(item, property), classes).toBe(
        drawn("sonner-toast", classes, property),
      );
  });

  it("sets the status icons at the side of sonner's icon box, and spins the loading one", async () => {
    render(<Toaster />);
    act(() => {
      toast.success("Published", kept);
      toast.loading("Uploading…", kept);
    });
    const icon = (await toastTitled("Published")).querySelector(
      sel("orz-sonner-icon"),
    );
    const spinner = (await toastTitled("Uploading…")).querySelector(
      sel("orz-sonner-loading-icon"),
    );
    if (icon === null || spinner === null) throw new Error("no icon");
    for (const property of ["width", "height"]) {
      expect(partCascaded(icon, property), property).toBe(
        drawn("sonner-icon", "size-4", property),
      );
      expect(partCascaded(spinner, property), property).toBe(
        drawn("sonner-loading-icon", "size-4", property),
      );
    }
    expect(partCascaded(spinner, "animation")).toBe(
      drawn("sonner-loading-icon", "animate-spin", "animation"),
    );
    expect(partCascaded(icon, "animation")).toBeUndefined();
  });

  it("gives the action the touch spacing as its hit area, on touch only", async () => {
    render(<Toaster />);
    act(() => {
      toast("Conversation archived", {
        ...kept,
        action: { label: "Undo", onClick: () => {} },
      });
    });
    const undo = await screen.findByRole("button", { name: "Undo" });
    const touch = { touch: true } as const;
    const after = { touch: true, pseudo: "::after" } as const;
    expect(partCascaded(undo, "position", touch)).toBe("relative");
    expect(partCascaded(undo, "contain", touch)).toBe("layout");
    expect(partCascaded(undo, "content", after)).toBe('""');
    expect(partCascaded(undo, "position", after)).toBe("absolute");
    expect(partCascaded(undo, "translate", after)).toBe("-50% -50%");
    for (const side of ["min-width", "min-height"])
      expect(partPx(undo, side, after), side).toBe(
        px("var(--orz-spacing-touch)"),
      );
    // On a fine pointer the button is sonner's alone.
    expect(partCascaded(undo, "position")).toBeUndefined();
    expect(partCascaded(undo, "contain")).toBeUndefined();
    expect(
      partCascaded(undo, "content", { pseudo: "::after" }),
    ).toBeUndefined();
  });
});
