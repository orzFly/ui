import {
  Toolbar,
  ToolbarButton,
  ToolbarItem,
} from "@orz/ui/components/toolbar";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { EditorShortcutsHelp } from "../src/components/editor-shortcuts-help.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

function open(platform: string, uaDataPlatform?: string): HTMLElement {
  vi.stubGlobal("navigator", {
    ...navigator,
    platform,
    userAgent: "",
    ...(uaDataPlatform === undefined
      ? {}
      : { userAgentData: { platform: uaDataPlatform } }),
  });
  render(<EditorShortcutsHelp />);
  act(() => {
    screen.getByRole("button", { name: "Keyboard shortcuts" }).click();
  });
  const table = document.querySelector<HTMLElement>(
    '[data-slot="popover-content"] table',
  );
  if (table === null) throw new Error("shortcuts did not open");
  return table;
}

describe("EditorShortcutsHelp", () => {
  it("lists the six paste and quote keys", () => {
    const table = open("Linux x86_64");
    const rows = [...table.querySelectorAll("tr")].map((row) =>
      [...row.querySelectorAll("td")].map((cell) =>
        [...cell.querySelectorAll("kbd")].length > 0
          ? [...cell.querySelectorAll("kbd")]
              .map((k) => k.textContent)
              .join(" ")
          : cell.textContent,
      ),
    );
    expect(rows).toEqual([
      ["Ctrl V", "Paste — formatting becomes Markdown"],
      ["Ctrl Shift V", "Paste as plain text"],
      ["Ctrl Alt V", "Paste as quote"],
      ["Ctrl Alt Shift V", "Paste plain text as quote"],
      ["Ctrl .", "Paste options, right after pasting"],
      ["Ctrl Shift .", "Quote or unquote selected lines"],
    ]);
  });

  it("shows Apple's symbols on a Mac", () => {
    const table = open("MacIntel");
    expect(table.querySelector("tr")?.textContent).toContain("⌘");
    expect(table.textContent).not.toContain("Ctrl");
    expect(table.textContent).toContain("⌥");
    expect(table.textContent).toContain("⇧");
  });

  it("believes Chromium's userAgentData over navigator.platform", () => {
    const table = open("Linux x86_64", "macOS");
    expect(table.querySelector("tr")?.textContent).toContain("⌘");
  });
});

describe("EditorShortcutsHelp in a Toolbar", () => {
  const settle = () => act(async () => {});
  const help = () => screen.getByRole("button", { name: "Keyboard shortcuts" });
  /** What Tab stops on in the bar, by name. */
  const tabStops = (bar: HTMLElement) =>
    [...bar.querySelectorAll<HTMLElement>("button")]
      .filter((el) => el.tabIndex >= 0 && !el.closest("[inert]"))
      .map((el) => el.getAttribute("aria-label"));
  const press = async (key: string) => {
    fireEvent.keyDown(document.activeElement as HTMLElement, { key });
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    return document.activeElement?.getAttribute("aria-label");
  };

  function Bar({ size }: { size?: "xs" | "sm" | "default" }) {
    return (
      <Toolbar aria-label="Note" size={size}>
        <ToolbarButton aria-label="Pin">
          <svg aria-hidden />
        </ToolbarButton>
        <EditorShortcutsHelp />
        <ToolbarButton aria-label="Share">
          <svg aria-hidden />
        </ToolbarButton>
      </Toolbar>
    );
  }

  it.each([
    ["xs", "icon-xs"],
    ["sm", "icon-sm"],
    ["default", "icon"],
  ] as const)(
    "is as tall as the bar's commands at size %s",
    async (size, icon) => {
      render(<Bar size={size} />);
      await settle();
      const pin = screen.getByRole("button", { name: "Pin" });
      expect(pin.dataset.size).toBe(icon);
      expect(help().dataset.size).toBe(icon);
    },
  );

  it("keeps its own small size outside a toolbar", () => {
    render(<EditorShortcutsHelp />);
    expect(help().dataset.size).toBe("icon-sm");
    expect(help().tabIndex).toBe(0);
  });

  it("shares the bar's one Tab stop and its arrow-key order", async () => {
    render(<Bar />);
    await settle();
    const bar = screen.getByRole("toolbar", { name: "Note" });
    expect(tabStops(bar)).toEqual(["Pin"]);
    act(() => screen.getByRole("button", { name: "Pin" }).focus());
    expect(await press("ArrowRight")).toBe("Keyboard shortcuts");
    expect(await press("ArrowRight")).toBe("Share");
    expect(await press("ArrowLeft")).toBe("Keyboard shortcuts");
    expect(tabStops(bar)).toEqual(["Keyboard shortcuts"]);
  });

  it("stands on the bar as a part of its own, or in the caller's item", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    onTestFinished(() => warn.mockRestore());
    render(
      <>
        <Bar />
        <Toolbar aria-label="Caller's">
          <ToolbarItem data-testid="caller">
            <EditorShortcutsHelp />
          </ToolbarItem>
        </Toolbar>
      </>,
    );
    await settle();
    // Held by an item, it stays on the bar as it should: nothing to warn of.
    expect(warn).not.toHaveBeenCalled();
    const [own, caller] = screen.getAllByRole("button", {
      name: "Keyboard shortcuts",
    });
    expect(own?.closest("[data-slot=toolbar-item]")).not.toBeNull();
    expect(caller?.closest("[data-slot=toolbar-item]")).toBe(
      screen.getByTestId("caller"),
    );
  });

  it("hands the focus back to its button when its list closes", async () => {
    render(<Bar />);
    await settle();
    act(() => help().focus());
    act(() => help().click());
    await settle();
    expect(
      document.querySelector('[data-slot="popover-content"] table'),
    ).not.toBeNull();
    fireEvent.keyDown(document.activeElement as HTMLElement, {
      key: "Escape",
    });
    await settle();
    expect(document.querySelector('[data-slot="popover-content"]')).toBeNull();
    expect(document.activeElement).toBe(help());
    expect(tabStops(screen.getByRole("toolbar", { name: "Note" }))).toEqual([
      "Keyboard shortcuts",
    ]);
  });
});
