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
function Views({ value, disabled }: { value?: string; disabled?: string }) {
  return (
    <Tabs defaultValue={value ?? "board"}>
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
