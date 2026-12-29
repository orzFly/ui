import { builtinThemes, inksOf } from "@orz/themes";
import { act, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { surfacesOf } from "../../themes/src/surfaces.ts";
import { resolvedPalettes as PALETTES } from "../../themes/test/palettes.ts";
import { Toaster } from "../src/components/sonner.tsx";
import { sel } from "../src/names/index.ts";
import { createThemeStore, ThemeProvider } from "../src/theme/index.ts";
import {
  drawn,
  partCascaded,
  partDeclaration,
  partPx,
  putAway,
  px,
} from "./part-css.ts";
import { contrast, mix, oklab } from "./theme-colour.ts";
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

  it("draws the overlay's shadow for its edge over sonner's, a rich-coloured or inverted toast's too", async () => {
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
        "transparent",
      );
    }
  });

  /** What `name` comes to on the toast, its own look's variables read in. */
  const value = (el: Element, name: string, dark: boolean): string => {
    const read = (at: string): string =>
      (partCascaded(el, at, { dark }) ?? `var(${at})`)
        .replace(/\s+/g, " ")
        .replace(/var\((--orz-sonner-[\w-]+)\)/g, (_, inner) => read(inner));
    return read(name);
  };

  // Off its paper on light, as a tooltip is; on dark a float, or it would be the brightest thing there.
  it("is the page's ink turned round on light and a float on dark, and the other way when inverted", async () => {
    render(<Toaster />);
    act(() => {
      toast("Saved", kept);
      toast("Reconnected", { ...kept, invert: true });
    });
    const ink = ["var(--orz-foreground)", "var(--orz-ground)"];
    const float = ["var(--orz-popover)", "var(--orz-popover-foreground)"];
    const drawnAs = async (title: string, dark: boolean) => {
      const item = await toastTitled(title);
      return ["--normal-bg", "--normal-text"].map((name) =>
        value(item, name, dark),
      );
    };
    expect(await drawnAs("Saved", false)).toEqual(ink);
    expect(await drawnAs("Saved", true)).toEqual(float);
    expect(await drawnAs("Reconnected", false)).toEqual(float);
    expect(await drawnAs("Reconnected", true)).toEqual(ink);
    // sonner sets an inverted toast's colours on the toast itself.
    expect(
      partDeclaration(await toastTitled("Reconnected"), "--normal-bg")
        ?.important,
    ).toBe(true);
  });

  it("draws a toast in a status's colour as its badge, in its ink", async () => {
    render(<Toaster richColors />);
    act(() => {
      toast.success("Published", kept);
      toast.warning("Unsaved draft", kept);
      toast.error("Upload failed", kept);
      toast.info("Synced", kept);
    });
    for (const [title, name, fill, ink] of [
      ["Published", "success", "success", "success-ink"],
      ["Unsaved draft", "warning", "warning", "warning-ink"],
      ["Upload failed", "error", "destructive", "destructive-ink"],
      ["Synced", "info", "tag-blue", "tag-blue"],
    ] as const) {
      const item = await toastTitled(title);
      for (const [dark, mixed] of [
        [false, "12%, var(--orz-card)"],
        [true, "18%, var(--orz-color-groove)"],
      ] as const) {
        expect(value(item, `--${name}-bg`, dark).replace(/ \)$/, ")")).toBe(
          `color-mix(in oklab, var(--orz-${fill}) ${mixed})`,
        );
        expect(value(item, `--${name}-text`, dark)).toBe(`var(--orz-${ink})`);
      }
    }
  });

  // Held to 4.5:1 as every word is: a toast's own words, a quiet description, and its buttons'.
  it("clears AA in every palette, whatever it is drawn as", async () => {
    render(<Toaster />);
    act(() => {
      toast("Saved", kept);
    });
    const item = await toastTitled("Saved");
    const share = (name: string) =>
      Number(
        /^color-mix\( ?in oklab, var\(--orz-ground\) (\d+)%, var\(--orz-foreground\) ?\)$/.exec(
          value(item, name, false),
        )?.[1],
      ) / 100;
    const [chip, held, quiet] = [
      share("--orz-sonner-chip"),
      share("--orz-sonner-chip-held"),
      share("--orz-muted-foreground"),
    ];
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) => {
      const fg = oklab(tokens.foreground);
      const paper = oklab(tokens.background);
      const at = surfacesOf(tokens, scheme);
      const dark = scheme === "dark";
      const inks = inksOf(tokens, scheme);
      return [
        // Turned round: as it is on light, and inverted on dark.
        { on: "turned round", ratio: contrast(paper, fg) },
        { on: "chip", ratio: contrast(paper, mix(paper, fg, chip)) },
        { on: "chip held", ratio: contrast(paper, mix(paper, fg, held)) },
        { on: "description", ratio: contrast(mix(paper, fg, quiet), fg) },
        ...(
          [
            ["success", inks["success-ink"]],
            ["warning", inks["warning-ink"]],
            ["destructive", inks["destructive-ink"]],
            ["tag-blue", tokens["tag-blue"]],
          ] as const
        ).flatMap(([status, ink]) => [
          {
            on: status,
            ratio: contrast(
              oklab(ink),
              mix(
                oklab(tokens[status]),
                dark ? at.groove : at.block,
                dark ? 0.18 : 0.12,
              ),
            ),
          },
          { on: `${status} chip`, ratio: contrast(oklab(ink), at.block) },
        ]),
      ].map(({ on, ratio }) => ({ on: `${name} ${on}`, ratio }));
    });
    expect(rows.length).toBeGreaterThan(1000);
    expect(rows.filter(({ ratio }) => !(ratio >= 4.5))).toEqual([]);
  });

  it("gives a line of words 40px, with an icon before it or a button after it", async () => {
    render(<Toaster />);
    act(() => {
      toast.success("Conversation archived", {
        ...kept,
        action: { label: "Undo", onClick: () => {} },
        cancel: { label: "Dismiss", onClick: () => {} },
      });
    });
    const item = await toastTitled("Conversation archived");
    // sonner's 1px border and 16px round everything it holds: a 16px icon, a 20px line, 24px buttons.
    const tall = (el: Element | null, height: number) => {
      if (el === null) throw new Error("no part");
      return (
        34 + height + partPx(el, "margin-top") + partPx(el, "margin-bottom")
      );
    };
    expect(tall(item.querySelector("[data-content]"), 20)).toBe(40);
    expect(tall(item.querySelector("[data-icon]"), 16)).toBe(40);
    const undo = screen.getByRole("button", { name: "Undo" });
    expect(tall(undo, 24)).toBe(40);
    // 8px from the toast's end, as from its top; the button before it keeps sonner's place.
    expect(partCascaded(undo, "--toast-button-margin-end")).toBe("-9px");
    expect(
      partCascaded(
        screen.getByRole("button", { name: "Dismiss" }),
        "--toast-button-margin-end",
      ),
    ).toBeUndefined();
  });

  it("is put away on paper, where it was on every sheet (UI-714)", async () => {
    render(<Toaster />);
    act(() => {
      toast("Conversation archived", kept);
      toast.custom(() => <p>Ada is typing</p>, kept);
    });
    for (const title of ["Conversation archived", "Ada is typing"]) {
      const item = await toastTitled(title);
      expect(putAway(item), title).toBe(false);
      expect(putAway(item, { print: true }), title).toBe(true);
    }
  });

  it("leaves a toast an app draws whole its corner and its ground alone", async () => {
    render(<Toaster />);
    act(() => {
      toast.custom(() => <p>Ada is typing</p>, kept);
    });
    const item = await toastTitled("Ada is typing");
    expect(item.getAttribute("data-styled")).toBe("false");
    for (const property of ["--normal-bg", "--success-bg", "padding-top"])
      expect(partCascaded(item, property), property).toBeUndefined();
    const content = item.querySelector("[data-content]");
    if (content === null) throw new Error("no content");
    expect(partCascaded(content, "margin-top")).toBeUndefined();
  });

  it("draws a toast sonner leaves unstyled in the overlay's corner and edge", async () => {
    render(<Toaster />);
    act(() => {
      toast("Plain", { ...kept, unstyled: true });
    });
    const item = await toastTitled("Plain");
    for (const [classes, property] of [
      ["rounded-[min(var(--orz-radius-overlay),10px)]", "border-radius"],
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

  it("gives each of its buttons the touch spacing as its hit area, on touch only", async () => {
    render(<Toaster />);
    act(() => {
      toast("Conversation archived", {
        ...kept,
        closeButton: true,
        action: { label: "Undo", onClick: () => {} },
        cancel: { label: "Dismiss", onClick: () => {} },
      });
    });
    const undo = await screen.findByRole("button", { name: "Undo" });
    for (const name of ["Dismiss", "Close toast"])
      for (const side of ["min-width", "min-height"])
        expect(
          partPx(screen.getByRole("button", { name }), side, {
            touch: true,
            pseudo: "::after",
          }),
          `${name} ${side}`,
        ).toBe(px("var(--orz-spacing-touch)"));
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

  // Safari on a phone colours its bar by what it finds within 4px of the window's edge, and a toast
  // stands 16 from it. sonner's own sheet has each of these cross it.
  describe("keeps off the window's edge on touch, in every state sonner moves it in (UI-748)", () => {
    const touch = { touch: true } as const;
    const state = (el: Element, states: Record<string, string>) => {
      for (const [name, value] of Object.entries(states))
        el.setAttribute(`data-${name}`, value);
    };
    async function toasted() {
      render(<Toaster />);
      act(() => void toast("Saved"));
      const el = (await screen.findByText("Saved")).closest("li") as Element;
      state(el, { mounted: "true", removed: "false", "swipe-out": "false" });
      return el;
    }
    const gone = { removed: "true", "swipe-out": "false" };
    const TO_EDGE = "translateY(calc(var(--lift, -1) * -8px))";

    it.each<[string, Record<string, string>, string]>([
      ["coming in", { mounted: "false" }, TO_EDGE],
      ["leaving from the front", { ...gone, front: "true" }, TO_EDGE],
      [
        "leaving from behind",
        { ...gone, front: "false", expanded: "false" },
        "translateY(calc(var(--lift-amount, 0px) * var(--toasts-before, 0))) scale(calc(-1 * var(--scale, 1)))",
      ],
      [
        "leaving from a stack that is spread",
        { ...gone, front: "false", expanded: "true" },
        "translateY(calc(var(--lift, -1) * var(--offset, 0px) + var(--lift, -1) * -8px))",
      ],
    ])("%s", async (_, states, y) => {
      const el = await toasted();
      expect(partCascaded(el, "--y", touch)).toBeUndefined();
      state(el, states);
      expect(
        partCascaded(el, "--y", touch)
          ?.replace(/\s+/g, " ")
          .replace(/\( | \)/g, (at) => at.trim()),
      ).toBe(y);
      // A mouse's toast slides as sonner has it.
      expect(partCascaded(el, "--y")).toBeUndefined();
    });

    it("under a finger that pulls it there, and let go of", async () => {
      const el = await toasted();
      const pull = () => partCascaded(el, "--orz-sonner-pull", touch);
      state(el, { "y-position": "bottom", swiping: "true" });
      expect(pull()).toBe("min(var(--swipe-amount-y, 0px), 8px)");
      expect(partCascaded(el, "transform", touch)).toContain(
        "translateY(var(--orz-sonner-pull))",
      );
      state(el, { "y-position": "top" });
      expect(pull()).toBe("max(var(--swipe-amount-y, 0px), -8px)");
      state(el, { "swipe-out": "true", "swipe-direction": "up" });
      expect(partCascaded(el, "animation-name", touch)).toBe(
        "toast-pulled-out",
      );
      // To a side it goes as sonner has it, no nearer the edge.
      state(el, { "swipe-direction": "right" });
      expect(partCascaded(el, "animation-name", touch)).toBeUndefined();
    });

    it("nor with what holds a mouse's hover around it", async () => {
      const el = await toasted();
      const drawn = (pseudo: "::before" | "::after", looks = {}) =>
        partCascaded(el, "content", { ...looks, pseudo });
      // At rest a skin may draw there.
      expect(drawn("::before", touch)).toBeUndefined();
      expect(drawn("::after", touch)).toBeUndefined();
      state(el, { swiping: "true", expanded: "true" });
      expect(drawn("::before", touch)).toBe("none");
      expect(drawn("::after", touch)).toBe("none");
      state(el, { swiping: "false", removed: "true" });
      expect(drawn("::before", touch)).toBe("none");
      expect([drawn("::before"), drawn("::after")]).toEqual([
        undefined,
        undefined,
      ]);
    });
  });
});
