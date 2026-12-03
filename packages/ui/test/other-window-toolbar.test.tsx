import { act, fireEvent } from "@testing-library/react";
import { createRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  Toolbar,
  ToolbarButton,
  ToolbarSearch,
  type ToolbarSearchHandle,
} from "../src/components/toolbar.tsx";
import { FakeResizeObserver } from "./fake-resize-observer.ts";
import {
  closeWindows,
  opener,
  openWindow,
  ownRealm,
  renderThere,
} from "./other-window.tsx";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

afterEach(closeWindows);

/**
 * `openWindow`, its ResizeObserver one the test fires (`layout.resize`), as
 * happy-dom's never calls back.
 */
function openThere(): Document {
  const other = openWindow();
  Object.assign(other.defaultView as object, {
    ResizeObserver: FakeResizeObserver,
  });
  return other;
}

const settle = () => act(async () => {});

const named = (other: Document, selector: string, name: string) =>
  [...other.querySelectorAll<HTMLElement>(selector)].find(
    (el) => (el.getAttribute("aria-label") ?? el.textContent?.trim()) === name,
  ) ?? null;

const collapsed = (other: Document) =>
  other
    .querySelector("[data-slot=toolbar-search]")
    ?.hasAttribute("data-collapsed");

function Search({
  handle,
  initial = "",
}: {
  handle?: React.Ref<ToolbarSearchHandle>;
  initial?: string;
}) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <Toolbar aria-label="Issues">
        <ToolbarSearch
          ref={handle}
          label="Search issues"
          value={value}
          onValueChange={setValue}
        />
        <ToolbarButton aria-label="Archive">
          <svg aria-hidden />
        </ToolbarButton>
      </Toolbar>
      <button type="button" onClick={() => setValue("")}>
        Reset
      </button>
    </>
  );
}

describe.each([
  { realm: false, where: "" },
  { realm: true, where: ", of its own realm" },
])("a ToolbarSearch in another window$where (UI-466)", ({ realm }) => {
  // Set up before the realm is swapped: it stubs this realm's prototypes.
  let layout: ReturnType<typeof stubToolbarLayout>;
  beforeEach(() => {
    layout = stubToolbarLayout(1000);
  });
  afterEach(() => layout.restore());
  if (realm) ownRealm();

  it("selects the field's text as its handle focuses it", async () => {
    const other = openThere();
    const handle = createRef<ToolbarSearchHandle>();
    renderThere(other, <Search handle={handle} initial="bug" />);
    await settle();

    act(() => handle.current?.focus());

    const input = other.querySelector("input") as HTMLInputElement;
    expect(other.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 3]);
    expect(document.activeElement).toBe(opener);
  });

  /** Too narrow for the field and the ⋯ at once: opened, it takes the bar. */
  async function openedFromIcon(other: Document) {
    renderThere(other, <Search />);
    await settle();
    await layout.resize(120);
    expect(collapsed(other)).toBe(true);
    fireEvent.click(named(other, "button", "Search issues") as HTMLElement);
    await settle();
    await settle();
    const input = other.querySelector("input") as HTMLInputElement;
    expect(other.activeElement).toBe(input);
    const back = named(other, "button", "Back") as HTMLElement;
    expect(back).not.toBeNull();
    return { input, back };
  }

  it("stays open, empty, as the focus moves from its field to its Back button", async () => {
    const other = openThere();
    const { back } = await openedFromIcon(other);

    act(() => back.focus());
    await settle();

    expect(collapsed(other)).toBe(false);
    expect(other.activeElement).toBe(back);
  });

  it("gives the focus to its icon as its Back button closes it, empty", async () => {
    const other = openThere();
    const { back } = await openedFromIcon(other);

    act(() => back.focus());
    fireEvent.click(back);
    await settle();
    await settle();

    expect(collapsed(other)).toBe(true);
    expect(other.activeElement).toBe(named(other, "button", "Search issues"));
  });

  it("gives the focus back to its field as the clear button it held goes", async () => {
    const other = openThere();
    renderThere(other, <Search initial="bug" />);
    await settle();
    act(() => named(other, "button", "Clear")?.focus());

    // Emptied from outside: the clear button goes with the query.
    fireEvent.click(named(other, "button", "Reset") as HTMLElement);
    await settle();

    expect(named(other, "button", "Clear")).toBeNull();
    expect(other.activeElement).toBe(other.querySelector("input"));
  });
});
