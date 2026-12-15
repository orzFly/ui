import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../src/components/tabs.tsx";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

let layout: ReturnType<typeof stubToolbarLayout>;
beforeEach(() => {
  layout = stubToolbarLayout(1000, "tabs-strip");
});
afterEach(() => layout.restore());

const settle = () => act(async () => {});

const VIEWS = ["List", "Board", "Insights", "Settings"];

/** List 28, Board 35, Insights 56, Settings 56: 175 in all; the ⋯ 16. */
function Views({
  value,
  disabled,
  variant,
}: {
  value?: string;
  disabled?: string;
  variant?: "pane";
}) {
  return (
    <Tabs variant={variant} defaultValue={value ?? "board"}>
      <TabsList aria-label="Views">
        {VIEWS.map((name) => (
          <TabsTrigger
            key={name}
            value={name.toLowerCase()}
            disabled={name === disabled}
          >
            {name}
          </TabsTrigger>
        ))}
      </TabsList>
      {VIEWS.map((name) => (
        <TabsContent key={name} value={name.toLowerCase()}>
          The {name.toLowerCase()} panel.
        </TabsContent>
      ))}
    </Tabs>
  );
}

// A folded tab is aria-hidden, which leaves it no accessible name to find it by.
const tab = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("[data-slot=tabs-trigger]")].find(
    (el) => el.textContent === name,
  ) as HTMLElement;
const folded = (name: string) => tab(name).hasAttribute("data-overflowed");
const cutShort = (name: string) =>
  tab(name)
    .querySelector("[data-slot=tabs-trigger-text]")
    ?.classList.contains("truncate") ?? false;
const more = () =>
  document.querySelector<HTMLElement>(
    "[data-slot=tabs-overflow-trigger]",
  ) as HTMLElement;

async function openMore() {
  fireEvent.keyDown(more(), { key: "Enter" });
  await settle();
  return [
    ...document.querySelectorAll<HTMLElement>(
      "[role=menu] [role=menuitemradio]",
    ),
  ];
}

describe("TabsList short of room", () => {
  it("folds the tabs that do not fit into the ⋯, from the end, and brings them back", async () => {
    render(<Views />);
    await settle();
    expect(more()).toHaveProperty("inert", true);
    // Settings out leaves 119 and 16; Insights too, 63 and 16.
    await layout.resize(120);
    expect(VIEWS.map(folded)).toEqual([false, false, true, true]);
    expect(tab("Settings")).toHaveProperty("inert", true);
    expect(tab("Settings").getAttribute("aria-hidden")).toBe("true");
    expect(more()).toHaveProperty("inert", false);
    expect(more().getAttribute("aria-label")).toBe("More tabs");
    await layout.resize(1000);
    expect(VIEWS.map(folded)).toEqual([false, false, false, false]);
    expect(more()).toHaveProperty("inert", true);
  });

  it("keeps every tab reachable: the folded ones are choices in the ⋯", async () => {
    render(<Views />);
    await settle();
    await layout.resize(120);
    const items = await openMore();
    expect(items.map((item) => item.textContent)).toEqual([
      "Insights",
      "Settings",
    ]);
    expect(items.map((item) => item.getAttribute("aria-checked"))).toEqual([
      "false",
      "false",
    ]);
  });

  it("makes a tab picked in the ⋯ current, its panel shown, and brings it back to the strip", async () => {
    render(<Views />);
    await settle();
    await layout.resize(120);
    const [, settings] = await openMore();
    fireEvent.click(settings as HTMLElement);
    await settle();
    expect(screen.getByText("The settings panel.")).toBeTruthy();
    expect(tab("Settings").getAttribute("aria-selected")).toBe("true");
    // The current one stays: Board then Insights fold instead.
    expect(VIEWS.map(folded)).toEqual([false, true, true, false]);
  });

  it("hands the focus the ⋯ held to the current tab once nothing is folded, choosing none", async () => {
    render(<Views />);
    await settle();
    await layout.resize(120);
    act(() => more().focus());
    await layout.resize(1000);
    expect(document.activeElement).toBe(tab("Board"));
    expect(screen.getByText("The board panel.")).toBeTruthy();
  });

  it("cuts the current tab's words short before it folds, and then the ⋯ wears the current mark", async () => {
    render(<Views value="settings" />);
    await settle();
    // Settings cut to two letters and an ellipsis, beside the ⋯, fits.
    await layout.resize(50);
    expect(VIEWS.map(folded)).toEqual([true, true, true, false]);
    expect(cutShort("Settings")).toBe(true);
    expect(more().hasAttribute("data-current")).toBe(false);
    await layout.resize(16);
    expect(folded("Settings")).toBe(true);
    expect(more().hasAttribute("data-current")).toBe(true);
    expect(more().getAttribute("aria-label")).toBe(
      "More tabs (current: Settings)",
    );
    const items = await openMore();
    expect(
      items.find((item) => item.textContent === "Settings")?.dataset.state,
    ).toBe("checked");
  });

  it("keeps a disabled tab disabled in the ⋯", async () => {
    render(<Views disabled="Settings" />);
    await settle();
    await layout.resize(120);
    const items = await openMore();
    expect(
      items.map((item) => [
        item.textContent,
        item.hasAttribute("data-disabled"),
      ]),
    ).toEqual([
      ["Insights", false],
      ["Settings", true],
    ]);
  });

  it("leaves the tab list holding its tabs alone, the ⋯ beside it", async () => {
    render(<Views />);
    await settle();
    await layout.resize(120);
    const list = screen.getByRole("tablist", { name: "Views" });
    expect(within(list).queryAllByRole("button")).toEqual([]);
    expect(list.contains(more())).toBe(false);
    // The folded tabs are out of the tab list a screen reader reads.
    expect(
      within(list)
        .getAllByRole("tab")
        .map((each) => each.textContent),
    ).toEqual(["List", "Board"]);
  });
});

const classes = (el: Element | null) =>
  (el?.getAttribute("class") ?? "").split(/\s+/);
const stripOf = (list: Element) => list.closest("[data-slot=tabs-strip]");

describe("Tabs filling a pane", () => {
  it("fills the rest of its column, its strip a line across the whole row with its panel flush under it", async () => {
    render(
      <Tabs variant="pane" defaultValue="a" data-testid="tabs">
        <TabsList aria-label="Views">
          <TabsTrigger value="a">A</TabsTrigger>
          <TabsTrigger value="b">B</TabsTrigger>
        </TabsList>
        <TabsContent value="a">panel</TabsContent>
      </Tabs>,
    );
    await settle();
    const set = screen.getByTestId("tabs");
    expect(set.dataset.variant).toBe("pane");
    expect(classes(set)).toEqual(
      expect.arrayContaining(["min-h-0", "flex-1", "gap-0"]),
    );
    const list = screen.getByRole("tablist");
    expect(list.dataset.variant).toBe("line");
    const strip = classes(stripOf(list));
    expect(strip).toEqual(
      expect.arrayContaining(["w-full", "border-b", "shrink-0"]),
    );
    // Its rule is the only one there: it lays it on no bar's, and is not
    // sized to its tabs.
    expect(strip).not.toContain("-mb-px");
    expect(strip).not.toContain("w-(--tabs-full)");
    expect(classes(screen.getByRole("tab", { name: "A" }))).toEqual(
      expect.arrayContaining([
        "data-current:tab-line-cue",
        // Under its words on a masthead, which has no rule to press on (UI-522).
        "data-current:tab-word-cue",
      ]),
    );
  });

  it("scrolls the current panel on its own, its ring drawn inside the pane's edges", () => {
    render(
      <Tabs variant="pane" defaultValue="a">
        <TabsList aria-label="Views">
          <TabsTrigger value="a">A</TabsTrigger>
        </TabsList>
        <TabsContent value="a">panel</TabsContent>
      </Tabs>,
    );
    const panel = classes(screen.getByRole("tabpanel"));
    expect(panel).toEqual(
      expect.arrayContaining([
        "min-h-0",
        "flex-1",
        "overflow-y-auto",
        "focus-visible:focus-ring-inset",
      ]),
    );
    expect(panel).not.toContain("rounded-item");
    expect(panel).not.toContain("focus-visible:focus-ring");
  });

  it("folds its tabs against the pane's row as any strip does", async () => {
    render(<Views variant="pane" />);
    await settle();
    await layout.resize(120);
    expect(VIEWS.map(folded)).toEqual([false, false, true, true]);
    await layout.resize(1000);
    expect(VIEWS.map(folded)).toEqual([false, false, false, false]);
  });

  it("leaves a set nested in its panel a set of its own", () => {
    render(
      <Tabs variant="pane" defaultValue="a">
        <TabsList aria-label="Outer">
          <TabsTrigger value="a">A</TabsTrigger>
        </TabsList>
        <TabsContent value="a">
          <Tabs defaultValue="x">
            <TabsList aria-label="Inner">
              <TabsTrigger value="x">X</TabsTrigger>
            </TabsList>
            <TabsContent value="x">inner panel</TabsContent>
          </Tabs>
        </TabsContent>
      </Tabs>,
    );
    const inner = screen.getByRole("tablist", { name: "Inner" });
    expect(classes(stripOf(inner))).not.toContain("w-full");
    expect(classes(stripOf(inner))).toContain("-mb-px");
    const panel = screen.getByText("inner panel");
    expect(classes(panel)).not.toContain("overflow-y-auto");
    expect(classes(panel)).toContain("rounded-item");
  });
});
