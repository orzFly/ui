import {
  Toolbar,
  ToolbarButton,
  ToolbarItem,
} from "@orz/ui/components/toolbar";
import { readPart } from "@orz/ui/names";
import { partClass as documentClass } from "@orz/ui-markdown/names";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import {
  partCascaded,
  partDeclaration,
  partPx,
  readLooks,
} from "../../ui/test/part-css.ts";
import {
  EditorShortcutsHelp,
  type EditorShortcutsHelpProps,
} from "../src/components/editor-shortcuts-help.tsx";
import { MarkdownEditor } from "../src/components/markdown-editor.tsx";
import { cmGetValue, cmPressKey, cmView } from "./cm.ts";

readLooks(["@orz/ui-markdown"]);

afterEach(() => {
  vi.unstubAllGlobals();
});

function open(
  platform: string,
  uaDataPlatform?: string,
  props: EditorShortcutsHelpProps = {},
): HTMLElement {
  vi.stubGlobal("navigator", {
    ...navigator,
    platform,
    userAgent: "",
    ...(uaDataPlatform === undefined
      ? {}
      : { userAgentData: { platform: uaDataPlatform } }),
  });
  render(<EditorShortcutsHelp {...props} />);
  act(() => {
    screen.getByRole("button", { name: "Keyboard shortcuts" }).click();
  });
  const table = document.querySelector<HTMLElement>(
    '[data-slot="popover-content"] table',
  );
  if (table === null) throw new Error("shortcuts did not open");
  return table;
}

/** Each row as its keys, joined by spaces, and what they do. */
function rowsOf(table: HTMLElement): string[][] {
  return [...table.querySelectorAll("tr")].map((row) =>
    [...row.cells].map((cell) =>
      [...cell.querySelectorAll("kbd")].length > 0
        ? [...cell.querySelectorAll("kbd")].map((k) => k.textContent).join(" ")
        : (cell.textContent ?? ""),
    ),
  );
}

const SIX = [
  ["Ctrl V", "Paste — formatting becomes Markdown"],
  ["Ctrl Shift V", "Paste as plain text"],
  ["Ctrl Alt V", "Paste as quote"],
  ["Ctrl Alt Shift V", "Paste plain text as quote"],
  ["Ctrl .", "Paste options, right after pasting"],
  ["Ctrl Shift .", "Quote or unquote selected lines"],
];

describe("EditorShortcutsHelp", () => {
  it("lists the six paste and quote keys, and only those, given nothing", () => {
    const table = open("Linux x86_64");
    expect(rowsOf(table)).toEqual(SIX);
  });

  it("names its list, and heads each row with its keys", () => {
    open("Linux x86_64");
    expect(
      screen.getByRole("dialog", { name: "Keyboard shortcuts" }),
    ).toBeDefined();
    expect(
      screen.getAllByRole("rowheader").map((cell) => cell.textContent),
    ).toEqual(SIX.map(([keys]) => keys?.replaceAll(" ", "")));
  });

  it("lies in a popover as wide as the list, within the window", () => {
    const table = open("Linux x86_64");
    const popover = table.closest("[data-slot=popover-content]") as Element;
    expect(partCascaded(popover, "width")).toBe("auto");
    expect(partCascaded(popover, "max-width")).toBe("calc(100vw - 1rem)");
    expect(partPx(popover, "padding-top")).toBe(8);
    const keys = table.querySelector("th") as Element;
    expect(partCascaded(keys, "white-space")).toBe("nowrap");
    expect(partPx(keys, "padding-right")).toBe(16);
  });

  // The popover opens inside the button's own subtree, so a document round the
  // button is round the list too, and draws a table's tags.
  it("is drawn in a markdown document as anywhere else, not as one of its tables", () => {
    const list = open("Linux x86_64");
    const root = list.closest("body > div") as Element;
    root.className = documentClass("markdown");
    root.append(document.createElement("div"));
    const plain = root.lastElementChild as Element;
    plain.innerHTML =
      "<table><tbody><tr><th></th><td></td></tr><tr><th></th><td></td></tr></tbody></table>";

    const says: Record<string, Record<string, string>> = {
      table: {
        display: "table",
        width: "auto",
        "max-width": "none",
        "overflow-x": "visible",
        "margin-bottom": "0",
      },
      "tr:nth-child(2)": { "background-color": "#0000" },
      th: {
        "border-width": "0",
        "background-color": "#0000",
        "padding-left": "0",
        "font-weight": "400",
      },
      td: { "border-width": "0", "padding-left": "0", "padding-right": "0" },
    };
    for (const [tag, values] of Object.entries(says)) {
      const cell = (at: Element) =>
        (at.matches(tag) ? at : at.querySelector(tag)) as Element;
      for (const [property, value] of Object.entries(values)) {
        const name = `${tag} ${property}`;
        // The document writes a cell's border as one declaration.
        const drawn = partDeclaration(
          cell(plain.firstElementChild as Element),
          property === "border-width" ? "border" : property,
        );
        expect(drawn?.selector, name).toContain("orz-markdown");
        expect(drawn?.value, name).not.toBe(value);
        expect(partCascaded(cell(list), property), name).toBe(value);
      }
    }
  });

  it("lists the editor's submit and cancel keys in the app's words, first", () => {
    const table = open("Linux x86_64", undefined, {
      submit: "Send",
      cancel: "Discard the draft",
    });
    expect(rowsOf(table)).toEqual([
      ["Ctrl Enter", "Send"],
      ["Alt Enter", "Blank line below"],
      ["Esc", "Discard the draft"],
      ...SIX,
    ]);
  });

  it("lists Alt-Enter only beside a submit key", () => {
    const table = open("Linux x86_64", undefined, { cancel: "Close" });
    expect(rowsOf(table)).toEqual([["Esc", "Close"], ...SIX]);
  });

  it("adds the app's own keys last, spelled as CodeMirror's keymaps spell them", () => {
    const shortcuts = [
      { key: "Mod-k", text: "Insert a link" },
      { key: "Ctrl-Alt-ArrowUp", text: "Move up" },
      { key: "Shift-Escape", text: "Leave" },
      { key: "Mod--", text: "Smaller" },
      { key: "F2", text: "Rename" },
    ];
    const linux = open("Linux x86_64", undefined, { shortcuts });
    expect(rowsOf(linux).slice(SIX.length)).toEqual([
      ["Ctrl K", "Insert a link"],
      ["Ctrl Alt ↑", "Move up"],
      ["Shift Esc", "Leave"],
      ["Ctrl -", "Smaller"],
      ["F2", "Rename"],
    ]);
    cleanup();
    const mac = open("MacIntel", undefined, { shortcuts });
    expect(rowsOf(mac).slice(SIX.length)).toEqual([
      ["⌘ K", "Insert a link"],
      ["⌃ ⌥ ↑", "Move up"],
      ["⇧ Esc", "Leave"],
      ["⌘ -", "Smaller"],
      ["F2", "Rename"],
    ]);
  });

  it("names the keys MarkdownEditor binds for submit, a blank line and cancel", () => {
    const rows = rowsOf(
      open("Linux x86_64", undefined, { submit: "Send", cancel: "Close" }),
    );
    // Closed first: an open list takes Escape for itself.
    cleanup();
    const onSubmit = vi.fn();
    const onCancel = vi.fn();
    const editor = render(
      <MarkdownEditor
        initialValue="text"
        onSubmit={onSubmit}
        onCancel={onCancel}
      />,
    );
    cmView(editor.container).dispatch({ selection: { anchor: 4 } });
    const press = (text: string) => {
      const keys = rows.find((row) => row[1] === text)?.[0]?.split(" ") ?? [];
      const key = keys.at(-1) === "Esc" ? "Escape" : (keys.at(-1) ?? "");
      cmPressKey(editor.container, key, {
        ctrlKey: keys.includes("Ctrl"),
        altKey: keys.includes("Alt"),
        shiftKey: keys.includes("Shift"),
      });
    };
    press("Blank line below");
    expect(cmGetValue(editor.container)).toBe("text\n");
    press("Send");
    expect(onSubmit).toHaveBeenCalledWith("text\n");
    press("Close");
    expect(onCancel).toHaveBeenCalledOnce();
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
      expect(readPart(pin, "button")?.size).toBe(icon);
      expect(readPart(help(), "button")?.size).toBe(icon);
    },
  );

  it("keeps its own small size outside a toolbar", () => {
    render(<EditorShortcutsHelp />);
    expect(readPart(help(), "button")?.size).toBe("icon-sm");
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
