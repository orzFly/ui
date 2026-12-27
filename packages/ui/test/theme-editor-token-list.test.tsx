import {
  builtinThemes,
  type ColorScheme,
  type CustomTheme,
  TAG_COLORS,
  type TerminalTokenName,
  type TokenName,
  tagFill,
} from "@orz/themes";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  type TerminalTarget,
  useThemeDraft,
} from "../src/components/theme-editor/draft.ts";
import { TokenList } from "../src/components/theme-editor/token-list.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded, partPx } from "./part-css.ts";
import { tokenPx } from "./touch-lengths.ts";

const PRIMARY = "oklch(0.6 0.18 40)";

const based: CustomTheme = {
  id: "custom-sample",
  label: "Sample",
  light: { base: { theme: "solarized" }, tokens: { primary: PRIMARY } },
  dark: { base: { theme: "nord" } },
};

interface HarnessProps {
  initial: CustomTheme;
  kind?: "ui" | "terminal";
  scheme?: ColorScheme;
  target?: TerminalTarget;
  onPreview?: (name: string, value: string | null) => void;
  openGroups?: Record<string, boolean>;
  onOpenGroupsChange?: (open: Record<string, boolean>) => void;
}

let latest: CustomTheme;

/** The editor's wiring in miniature: the draft, its composition, the list. */
function Harness({
  initial,
  kind = "ui",
  scheme = "light",
  target = "light",
  onPreview,
  openGroups,
  onOpenGroupsChange,
}: HarnessProps) {
  const { draft, composed, dispatch } = useThemeDraft(
    { draft: initial, saved: initial },
    builtinThemes,
  );
  latest = draft;
  if (composed === null) return null;
  const palette =
    kind === "ui"
      ? composed[scheme]
      : composed[target === "both" ? "light" : target];
  if (palette === undefined) return null;
  return kind === "ui" ? (
    <TokenList
      kind="ui"
      draft={draft}
      dispatch={dispatch}
      scheme={scheme}
      values={palette.tokens}
      onPreview={onPreview as (name: TokenName, v: string | null) => void}
      openGroups={openGroups}
      onOpenGroupsChange={onOpenGroupsChange}
    />
  ) : (
    <TokenList
      kind="terminal"
      draft={draft}
      dispatch={dispatch}
      target={target}
      values={palette.terminal}
      onPreview={
        onPreview as (name: TerminalTokenName, v: string | null) => void
      }
    />
  );
}

const header = (label: string) =>
  new RegExp(`^${label}(\\s*\\d+ overridden)?$`);
const group = (label: string) =>
  screen.getByRole("button", { name: header(label) });
const queryGroup = (label: string) =>
  screen.queryByRole("button", { name: header(label) });
const swatch = (name: string) =>
  screen.getByRole("button", { name: new RegExp(`\\(${name}\\)$`) });
const querySwatch = (name: string) =>
  screen.queryByRole("button", { name: new RegExp(`\\(${name}\\)$`) });
const filter = (text: string) =>
  fireEvent.change(screen.getByRole("searchbox", { name: "Find a colour" }), {
    target: { value: text },
  });

function openPicker(name: string) {
  const trigger = swatch(name);
  fireEvent.pointerDown(trigger, { button: 0, pointerType: "mouse" });
  fireEvent.click(trigger);
  return screen.getByRole("textbox", { name: "Colour value" });
}

describe("TokenList groups", () => {
  it("opens Surfaces and groups holding an override, collapses the rest", () => {
    render(<Harness initial={based} />);
    expect(group("Surfaces").getAttribute("aria-expanded")).toBe("true");
    expect(group("Actions").getAttribute("aria-expanded")).toBe("true");
    expect(group("Charts").getAttribute("aria-expanded")).toBe("false");
    expect(querySwatch("chart-1")).toBeNull();
    expect(swatch("background")).toBeTruthy();
  });

  it("counts overrides in each group's header", () => {
    render(
      <Harness
        initial={{
          ...based,
          light: {
            base: { theme: "solarized" },
            tokens: { primary: PRIMARY, accent: PRIMARY, border: PRIMARY },
          },
        }}
      />,
    );
    expect(group("Actions").textContent).toContain("2 overridden");
    expect(group("Lines & focus").textContent).toContain("1 overridden");
    expect(group("Surfaces").textContent).not.toContain("overridden");
  });

  it("toggles a group and keeps it through the parent", () => {
    const onOpenGroupsChange = vi.fn();
    const { unmount } = render(
      <Harness initial={based} onOpenGroupsChange={onOpenGroupsChange} />,
    );
    fireEvent.click(group("Charts"));
    expect(onOpenGroupsChange).toHaveBeenLastCalledWith({ charts: true });
    unmount();
    render(<Harness initial={based} openGroups={{ charts: true }} />);
    expect(group("Charts").getAttribute("aria-expanded")).toBe("true");
    expect(swatch("chart-3")).toBeTruthy();
  });

  it("keeps its own toggles without a parent", () => {
    render(<Harness initial={based} />);
    fireEvent.click(group("Surfaces"));
    expect(group("Surfaces").getAttribute("aria-expanded")).toBe("false");
    expect(querySwatch("background")).toBeNull();
  });
});

describe("TokenList filter", () => {
  it("matches a label, marks it, and hides groups without a match", () => {
    render(<Harness initial={based} />);
    filter("card text");
    expect(swatch("card-foreground")).toBeTruthy();
    // The pair row keeps its surface beside the matched text.
    expect(swatch("card")).toBeTruthy();
    expect(querySwatch("background")).toBeNull();
    expect(queryGroup("Actions")).toBeNull();
    expect(screen.getByText("Card text", { selector: "mark" })).toBeTruthy();
  });

  it("matches a token name and opens its collapsed group", () => {
    render(<Harness initial={based} />);
    expect(group("Sidebar").getAttribute("aria-expanded")).toBe("false");
    filter("sidebar-ring");
    expect(group("Sidebar").getAttribute("aria-expanded")).toBe("true");
    expect(swatch("sidebar-ring")).toBeTruthy();
    expect(querySwatch("sidebar-border")).toBeNull();
    expect(queryGroup("Surfaces")).toBeNull();
  });

  it("restores the user's open groups once cleared", () => {
    render(<Harness initial={based} />);
    filter("chart");
    expect(swatch("chart-1")).toBeTruthy();
    filter("");
    expect(group("Charts").getAttribute("aria-expanded")).toBe("false");
  });

  it("says when nothing matches", () => {
    render(<Harness initial={based} />);
    filter("zzz");
    expect(screen.getByText("No colours match.")).toBeTruthy();
  });

  it("shows only overridden rows", () => {
    render(<Harness initial={based} />);
    fireEvent.click(screen.getByRole("switch", { name: "Only overridden" }));
    expect(swatch("primary")).toBeTruthy();
    expect(swatch("primary-foreground")).toBeTruthy();
    expect(querySwatch("secondary")).toBeNull();
    expect(queryGroup("Surfaces")).toBeNull();
  });
});

describe("TokenList rows", () => {
  it("says inherited or overridden on a based side", () => {
    render(<Harness initial={based} />);
    const primary = swatch("primary").parentElement as HTMLElement;
    expect(primary.textContent).toContain("overridden");
    const background = swatch("background").parentElement as HTMLElement;
    expect(background.textContent).toContain("inherited");
  });

  it("shows no state and no Only overridden on a fully custom side", () => {
    const resolved = builtinThemes.find((t) => t.id === "solarized");
    const light = resolved?.light;
    if (!light || !("tokens" in light)) throw new Error("no solarized light");
    render(
      <Harness
        initial={{
          id: "custom-detached",
          label: "Detached",
          light: { tokens: light.tokens, terminal: { tokens: light.terminal } },
        }}
      />,
    );
    expect(screen.queryByText("inherited")).toBeNull();
    expect(
      screen.queryByRole("switch", { name: "Only overridden" }),
    ).toBeNull();
  });

  it("commits a picked value as an override", () => {
    render(<Harness initial={based} />);
    const field = openPicker("background");
    fireEvent.change(field, { target: { value: "oklch(0.9 0.02 90)" } });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(latest.light).toEqual({
      base: { theme: "solarized" },
      tokens: { primary: PRIMARY, background: "oklch(0.9 0.02 90)" },
    });
    expect(group("Surfaces").textContent).toContain("1 overridden");
  });

  it("previews a change and clears the preview when the popover closes", () => {
    const onPreview = vi.fn();
    render(<Harness initial={based} onPreview={onPreview} />);
    const field = openPicker("background");
    fireEvent.change(field, { target: { value: "oklch(0.9 0.02 90)" } });
    expect(onPreview).toHaveBeenLastCalledWith(
      "background",
      "oklch(0.9 0.02 90)",
    );
    expect(latest.light).toEqual(based.light);
    fireEvent.keyDown(document.activeElement ?? field, { key: "Escape" });
    expect(onPreview).toHaveBeenLastCalledWith("background", null);
  });

  it("removes an override with ↺", () => {
    render(<Harness initial={based} />);
    const reset = screen.getByRole("button", { name: "Reset primary" });
    // A Button, so it takes the xs control size and a touch hit area.
    expect(readPart(reset, "button")?.size).toBe("icon-xs");
    fireEvent.click(reset);
    expect(latest.light).toEqual({ base: { theme: "solarized" } });
    expect(screen.queryByRole("button", { name: "Reset primary" })).toBeNull();
  });

  it("shows a pair's ratio, in warning below 4.5:1", () => {
    render(
      <Harness
        initial={{
          ...based,
          light: {
            base: { theme: "solarized" },
            tokens: {
              background: "#ffffff",
              foreground: "#000000",
              card: "#ffffff",
              "card-foreground": "#999999",
            },
          },
        }}
      />,
    );
    const [high, low] = document.querySelectorAll("[data-contrast]");
    if (!high || !low) throw new Error("no ratios");
    expect(high.textContent).toBe("21.00:1");
    expect(high.hasAttribute("data-low")).toBe(false);
    expect(partCascaded(high, "color")).toBe(
      drawn("theme-editor-pair-ratio", "text-muted-foreground", "color"),
    );
    expect(low.textContent).toBe("2.84:1");
    expect(low.hasAttribute("data-low")).toBe(true);
    expect(partCascaded(low, "color")).toBe(
      drawn("theme-editor-pair-ratio", "text-warning-ink", "color"),
    );
  });
});

describe("TokenList look", () => {
  const TOUCH = { touch: true } as const;
  const tagged: CustomTheme = {
    ...based,
    light: {
      base: { theme: "solarized" },
      tokens: { primary: PRIMARY, "tag-red": "#c03030" },
    },
  };

  // In a row as tall as the ↺ beside it, a field's height on touch; across a strip's cell, a
  // small control tall under any pointer.
  it("draws a swatch a small control's square, a field's on touch in a row, and across a strip's cell", () => {
    render(<Harness initial={tagged} />);
    const small = tokenPx("spacing-control-sm")[0];
    const row = swatch("primary");
    for (const side of ["width", "height"]) {
      expect(partPx(row, side), side).toBe(small);
      expect(partPx(row, side, TOUCH), side).toBe(
        tokenPx("spacing-field-touch")[0],
      );
    }
    // Open already: it holds an override.
    const cell = swatch("tag-red");
    for (const touch of [false, true]) {
      expect(partCascaded(cell, "width", { touch })).toBe("100%");
      expect(partPx(cell, "height", { touch })).toBe(small);
    }
  });

  it("keeps the browser's spelling check off the names it finds by (UI-642)", () => {
    render(<Harness initial={based} />);
    const field = screen.getByRole("searchbox", { name: "Find a colour" });
    expect(field.getAttribute("spellcheck")).toBe("false");
    expect(field.getAttribute("autocorrect")).toBe("off");
  });

  it("leaves the finder room for its clear button while it holds a query, the button laid over its end", () => {
    render(<Harness initial={based} />);
    const field = screen.getByRole("searchbox", { name: "Find a colour" });
    expect(field.hasAttribute("data-keeps-escape")).toBe(false);
    // Input's own inline padding.
    expect(partPx(field, "padding-right")).toBe(10);
    filter("prim");
    expect(field.hasAttribute("data-keeps-escape")).toBe(true);
    expect(partPx(field, "padding-right")).toBe(32);
    const clear = screen.getByRole("button", { name: "Clear" });
    for (const touch of [false, true]) {
      expect(partCascaded(clear, "position", { touch })).toBe("absolute");
      expect(partPx(clear, "inset-inline-end", { touch })).toBe(4);
    }
  });

  it("turns a group's chevron down while the group is open", () => {
    render(<Harness initial={based} />);
    const chevron = (label: string) =>
      group(label).querySelector(
        '[data-slot="theme-editor-group-chevron"]',
      ) as Element;
    expect(group("Surfaces").getAttribute("aria-expanded")).toBe("true");
    expect(partCascaded(chevron("Surfaces"), "rotate")).toBe("90deg");
    expect(group("Charts").getAttribute("aria-expanded")).toBe("false");
    expect(partCascaded(chevron("Charts"), "rotate")).toBeUndefined();
  });

  it("mutes a strip's label where its token is inherited", () => {
    render(<Harness initial={tagged} />);
    const label = (name: string) =>
      swatch(name).parentElement?.querySelector(
        '[data-slot="theme-editor-strip-label"]',
      ) as Element;
    expect(label("tag-red").hasAttribute("data-inherited")).toBe(false);
    expect(partCascaded(label("tag-red"), "color")).toBeUndefined();
    expect(label("tag-blue").hasAttribute("data-inherited")).toBe(true);
    expect(partCascaded(label("tag-blue"), "color")).toBe(
      drawn("theme-editor-strip-label", "text-muted-foreground", "color"),
    );
  });
});

describe("TokenList tags", () => {
  it("lists the nine tag colours in one strip after Charts", () => {
    render(<Harness initial={based} />);
    const order = Array.from(
      document.querySelectorAll("section > button[aria-expanded]"),
      (b) => b.textContent,
    );
    expect(order.indexOf("Tags")).toBe(order.indexOf("Charts") + 1);
    fireEvent.click(group("Tags"));
    for (const color of TAG_COLORS) expect(swatch(`tag-${color}`)).toBeTruthy();
    const strip = swatch("tag-red").closest("li");
    expect(strip?.style.gridTemplateColumns).toBe("repeat(9, minmax(0, 1fr))");
  });

  it("measures a tag colour against its own fill", () => {
    const light = {
      base: { theme: "solarized" },
      tokens: { card: "#ffffff", "tag-red": "#c03030" },
    };
    render(<Harness initial={{ ...based, light }} />);
    // Open already: it holds an override.
    openPicker("tag-red");
    const chip = screen.getByText(/vs its fill/);
    const fill = tagFill("#c03030", "#ffffff", "light");
    expect(chip.getAttribute("title")).toBe(`WCAG 2 contrast against ${fill}`);
  });
});

describe("TokenList terminal", () => {
  const shared: CustomTheme = {
    ...based,
    light: {
      base: { theme: "solarized" },
      terminal: {
        base: { theme: "nord", scheme: "dark" },
        tokens: { "ansi-red": "#ff0000" },
      },
    },
    dark: {
      base: { theme: "nord" },
      terminal: {
        base: { theme: "nord", scheme: "dark" },
        tokens: { "ansi-red": "#ff0000" },
      },
    },
  };

  it("lays out the pair, a 2 × 8 ANSI grid, then cursor and selection", () => {
    render(<Harness initial={shared} kind="terminal" target="both" />);
    expect(group("Background & text").getAttribute("aria-expanded")).toBe(
      "true",
    );
    expect(group("ANSI colours").textContent).toContain("1 overridden");
    const ansi = group("ANSI colours").nextElementSibling as HTMLElement;
    const rows = within(ansi).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(within(rows[0] as HTMLElement).getAllByRole("button")).toHaveLength(
      9, // eight swatches and ansi-red's ↺
    );
    expect(swatch("ansi-bright-white")).toBeTruthy();
    fireEvent.click(group("Cursor & selection"));
    expect(swatch("terminal-selection")).toBeTruthy();
  });

  it("writes both sides from the shared control", () => {
    render(<Harness initial={shared} kind="terminal" target="both" />);
    const field = openPicker("ansi-green");
    fireEvent.change(field, { target: { value: "#00ff00" } });
    fireEvent.keyDown(field, { key: "Enter" });
    for (const scheme of ["light", "dark"] as const) {
      expect(latest[scheme]?.terminal).toEqual({
        base: { theme: "nord", scheme: "dark" },
        tokens: { "ansi-red": "#ff0000", "ansi-green": "#00ff00" },
      });
    }
    fireEvent.click(screen.getByRole("button", { name: "Reset ansi-red" }));
    expect(latest.dark?.terminal).toEqual({
      base: { theme: "nord", scheme: "dark" },
      tokens: { "ansi-green": "#00ff00" },
    });
  });

  it("says inherited on a terminal that follows its base", () => {
    render(<Harness initial={based} kind="terminal" target="dark" />);
    expect(screen.getAllByText("inherited").length).toBeGreaterThan(0);
  });
});
