import { act, fireEvent, render, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { RadioGroup, RadioGroupItem } from "../src/components/radio-group.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import { Tabs, TabsList, TabsTrigger } from "../src/components/tabs.tsx";
import {
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
} from "../src/components/toolbar.tsx";
import { readsDirections } from "./directions.ts";
import {
  closeWindows,
  openWindow,
  ownRealm,
  renderThere,
} from "./other-window.tsx";

afterEach(closeWindows);

const NAMES = ["One", "Two", "Three", "Four"];
const named = (doc: Document, name: string) =>
  [
    ...doc.querySelectorAll<HTMLElement>("button, [role=radio], [role=option]"),
  ].find(
    (el) => (el.getAttribute("aria-label") ?? el.textContent?.trim()) === name,
  ) as HTMLElement;
const settle = () => act(() => new Promise((done) => setTimeout(done, 10)));

/** What has the focus there: an item's name, or the role of what is no item. */
const focused = (doc: Document) => {
  const el = doc.activeElement;
  const name = el?.getAttribute("aria-label") ?? el?.textContent?.trim() ?? "";
  return NAMES.includes(name) ? name : `the ${el?.getAttribute("role")}`;
};

/** A key pressed on what has the focus there, and what that sets off. */
async function press(doc: Document, key: string) {
  fireEvent.keyDown(doc.activeElement as Element, { key });
  await settle();
  fireEvent.keyUp(doc.activeElement as Element, { key });
}

const tabs = (props: object = {}, list: object = {}) => (
  <Tabs defaultValue="Two" {...props}>
    <TabsList aria-label="Set" {...list}>
      {NAMES.map((name) => (
        <TabsTrigger key={name} value={name} disabled={name === "Three"}>
          {name}
        </TabsTrigger>
      ))}
    </TabsList>
  </Tabs>
);
const radios = (props: object = {}) => (
  <RadioGroup aria-label="Set" defaultValue="Two" {...props}>
    {NAMES.map((name) => (
      <RadioGroupItem
        key={name}
        value={name}
        aria-label={name}
        disabled={name === "Three"}
      />
    ))}
  </RadioGroup>
);
const buttons = (value: boolean) =>
  NAMES.map((name) => (
    <ToolbarButton
      key={name}
      aria-label={name}
      disabled={name === "Three"}
      {...(value ? { value: name } : {})}
    />
  ));

const asked = readsDirections();

/** The same act in this window, by Radix, and in another. */
const here = (ui: ReactElement) => {
  render(ui);
  return document;
};
const there = (ui: ReactElement) => {
  const other = openWindow();
  asked.in(other);
  renderThere(other, ui);
  return other;
};

describe.each([
  { of: "Tabs", ui: tabs(), group: true },
  {
    of: "Tabs changed by Enter",
    ui: tabs({ activationMode: "manual" }),
    group: true,
  },
  {
    of: "Tabs down a side",
    ui: tabs({ orientation: "vertical" }),
    group: true,
    keys: ["ArrowDown", "ArrowUp"],
  },
  {
    of: "Tabs that end",
    ui: tabs({}, { loop: false }),
    group: true,
  },
  { of: "Tabs right to left", ui: tabs({ dir: "rtl" }), group: true },
  { of: "a RadioGroup", ui: radios(), group: true },
  {
    of: "a ToolbarGroup of its own",
    ui: (
      <ToolbarGroup label="Set" selection="single" defaultValue="Two">
        {buttons(true)}
      </ToolbarGroup>
    ),
    group: true,
  },
  {
    of: "a Toolbar",
    ui: <Toolbar aria-label="Set">{buttons(false)}</Toolbar>,
    group: false,
  },
  {
    of: "a Toolbar that ends",
    ui: (
      <Toolbar aria-label="Set" loop={false}>
        {buttons(false)}
      </Toolbar>
    ),
    group: false,
  },
])("$of in another window (UI-623)", ({ ui, group, keys }) => {
  const [on = "ArrowRight", back = "ArrowLeft"] = keys ?? [];

  async function walk(doc: Document) {
    const seen: string[] = [];
    // Tab, to the group, which hands the focus on; a Toolbar is no stop itself.
    const set = doc.querySelector<HTMLElement>('[aria-label="Set"]');
    act(() => (group ? set : named(doc, "Two"))?.focus());
    seen.push(focused(doc));
    for (const key of [on, on, on, back, back, "End", "Home", back, "a"]) {
      await press(doc, key);
      seen.push(`${key}: ${focused(doc)}`);
    }
    const chosen = doc.querySelector(
      '[aria-selected="true"], [aria-checked="true"]',
    );
    seen.push(
      `chosen: ${chosen?.getAttribute("aria-label") ?? chosen?.textContent}`,
    );
    return seen;
  }

  it("is walked by the keys as in this one", async () => {
    const expected = await walk(here(ui));
    expect(expected[0]).toBe("Two");
    await closeWindows();
    expect(await walk(there(ui))).toEqual(expected);
  });
});

describe.each([{ realm: false }, { realm: true }])(
  "in another window, own realm: $realm (UI-623)",
  ({ realm }) => {
    if (realm) ownRealm();

    it("a strip of tabs changes once, to the tab the arrow goes to", async () => {
      const values: string[] = [];
      const other = there(
        tabs({ onValueChange: (value: string) => values.push(value) }),
      );
      act(() => named(other, "Two").focus());
      await press(other, "ArrowLeft");
      expect(values).toEqual(["One"]);
    });

    it("an arrow on a bar goes past a strip that stands on it", async () => {
      const other = there(
        <Toolbar aria-label="Bar">
          <ToolbarButton aria-label="One" />
          <Tabs defaultValue="Two">
            <TabsList>
              <TabsTrigger value="Two">Two</TabsTrigger>
              <TabsTrigger value="Three">Three</TabsTrigger>
            </TabsList>
          </Tabs>
          <ToolbarButton aria-label="Four" />
        </Toolbar>,
      );
      act(() => named(other, "One").focus());
      await press(other, "ArrowRight");
      expect(focused(other)).toBe("Four");
      act(() => named(other, "Two").focus());
      await press(other, "ArrowRight");
      expect(focused(other)).toBe("Three");
      await press(other, "ArrowRight");
      expect(focused(other)).toBe("Two");
    });

    it("a Select opened by a key starts at its picked option, and is walked from there", async () => {
      const other = there(
        <Select defaultValue="Two">
          <SelectTrigger aria-label="Pick">
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            {NAMES.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>,
      );
      const trigger = other.querySelector('[role="combobox"]') as HTMLElement;
      act(() => trigger.focus());
      fireEvent.keyDown(trigger, { key: "Enter" });
      await waitFor(() => expect(focused(other)).toBe("Two"));
      const seen: string[] = [];
      for (const key of ["ArrowDown", "End", "ArrowUp", "Home", "t", "t"]) {
        await press(other, key);
        seen.push(`${key}: ${focused(other)}`);
      }
      expect(seen).toEqual([
        "ArrowDown: Three",
        "End: Four",
        "ArrowUp: Three",
        "Home: One",
        "t: Two",
        "t: Three",
      ]);
      await press(other, "Enter");
      await waitFor(() => expect(trigger.textContent).toBe("Three"));
    });
  },
);
