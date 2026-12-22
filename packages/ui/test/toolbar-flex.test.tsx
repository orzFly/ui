import { act, render } from "@testing-library/react";
import type { CSSProperties, ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { measuredAs } from "../src/components/overflow/util.ts";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "../src/components/segmented-control.tsx";
import {
  SplitButton,
  SplitButtonAction,
  SplitButtonMenu,
} from "../src/components/split-button.tsx";
import {
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
  ToolbarItem,
  ToolbarSearch,
  ToolbarSpacer,
} from "../src/components/toolbar.tsx";
import { partCascaded } from "./part-css.ts";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

// A part a caller's class lets grow is drawn as wide as the room the others leave it. Counted at
// that, the parts left on a bar that ran short filled it, and what had gone into the ⋯ never came
// back (UI-547).

let layout: ReturnType<typeof stubToolbarLayout>;
let room = 0;
let restoreFlex = () => {};

/**
 * Over the stub's own widths: a part in the row grows into what is spare, or gives up what is
 * missing, as far as its inline style lets it.
 */
function stubFlex() {
  const own = Element.prototype.getBoundingClientRect;
  const widthOf = (el: Element) => own.call(el).width;
  const taken = (el: HTMLElement) =>
    el.style.position !== "absolute" && !el.hasAttribute("data-out-of-flow");
  // Assigned, as a spy on the stub's spy would be the same one, calling itself.
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const rect = own.call(this);
    const row = this.parentElement;
    const el = this as HTMLElement;
    if (row?.dataset.slot !== "toolbar-row" || !taken(el)) return rect;
    const line = [...(row.children as HTMLCollectionOf<HTMLElement>)].filter(
      taken,
    );
    const spare = room - line.reduce((sum, each) => sum + widthOf(each), 0);
    const flexing = line.filter((each) =>
      spare > 0
        ? Number(each.style.flexGrow) > 0
        : Number(each.style.flexShrink) > 0,
    );
    if (!flexing.includes(el)) return rect;
    return DOMRect.fromRect({
      width: Math.max(20, rect.width + spare / flexing.length),
      height: rect.height,
    });
  };
  restoreFlex = () => {
    Element.prototype.getBoundingClientRect = own;
  };
}

beforeEach(() => {
  room = 1000;
  layout = stubToolbarLayout(room);
  stubFlex();
});
afterEach(() => {
  restoreFlex();
  vi.restoreAllMocks();
  layout.restore();
});

async function resize(next: number) {
  room = next;
  // Until the bar has settled: a layout solved is drawn, and measured again.
  for (let i = 0; i < 3; i++) await layout.resize(next);
  await act(async () => {});
}

const GROWS: CSSProperties = { flexGrow: 1, flexShrink: 0 };
const KEEPS: CSSProperties = { flexGrow: 0, flexShrink: 0 };
const SHRINKS: CSSProperties = { flexGrow: 0, flexShrink: 1 };

/** Each part that takes a caller's class. A ToolbarMenu and a FilterMenu's place on the bar take none. */
const PARTS: Record<string, (style: CSSProperties, n: number) => ReactElement> =
  {
    ToolbarButton: (style, n) => (
      <ToolbarButton key={n} style={style}>
        Archive {n}
      </ToolbarButton>
    ),
    ToolbarGroup: (style, n) => (
      <ToolbarGroup key={n} label={`Marks ${n}`} style={style}>
        <ToolbarButton>Bold</ToolbarButton>
        <ToolbarButton>Italic</ToolbarButton>
      </ToolbarGroup>
    ),
    ToolbarItem: (style, n) => (
      <ToolbarItem key={n} style={style} overflow={<div>Zoom</div>}>
        <span>Zoom level {n}</span>
      </ToolbarItem>
    ),
    SegmentedControl: (style, n) => (
      <SegmentedControl
        key={n}
        aria-label={`View ${n}`}
        defaultValue="list"
        style={style}
      >
        <SegmentedControlItem value="list">List</SegmentedControlItem>
        <SegmentedControlItem value="board">Board</SegmentedControlItem>
      </SegmentedControl>
    ),
    SplitButton: (style, n) => (
      <SplitButton key={n} style={style}>
        <SplitButtonAction>Merge {n}</SplitButtonAction>
        <SplitButtonMenu triggerLabel="More ways to merge">
          <div>Squash</div>
        </SplitButtonMenu>
      </SplitButton>
    ),
  };

/** The bar as drawn: each part's width, `-` for one in the ⋯. */
const drawn = () =>
  [...document.querySelectorAll<HTMLElement>("[data-slot=toolbar-row] > *")]
    .filter((el) => !el.hasAttribute("data-toolbar-internal"))
    .map((el) =>
      el.hasAttribute("data-out-of-flow")
        ? "-"
        : `${el.dataset.slot}:${Math.round(el.getBoundingClientRect().width)}`,
    );

const WIDTHS = [1000, 420, 330, 260, 210, 160, 110, 60];

describe.each(Object.keys(PARTS))("a Toolbar's %s", (name) => {
  it.each([
    ["that grows into the room left", GROWS],
    ["that shrinks as the bar runs short", SHRINKS],
    ["that keeps its width", KEEPS],
  ])(
    "%s is laid out by the bar's width alone, not the way there",
    async (_, style) => {
      const part = PARTS[name] as (typeof PARTS)[string];
      render(
        <Toolbar aria-label="Bar">
          {[1, 2, 3].map((n) => part(style, n))}
          <ToolbarSpacer />
          <ToolbarButton>Refresh</ToolbarButton>
        </Toolbar>,
      );
      await resize(1000);
      const rest = drawn();
      expect(rest).not.toContain("-");
      const down: string[][] = [];
      for (const width of WIDTHS) {
        await resize(width);
        down.push(drawn());
      }
      // It ran short on the way, or nothing was tried.
      expect(down.some((bar) => bar.includes("-"))).toBe(true);
      for (const width of [...WIDTHS].reverse()) {
        await resize(width);
        expect(drawn(), `at ${width}px`).toEqual(down[WIDTHS.indexOf(width)]);
      }
      expect(drawn()).toEqual(rest);
    },
  );
});

it("turns a run of segments that could be squeezed into its dropdown once it does not fit whole", async () => {
  render(
    <Toolbar aria-label="Bar">
      {PARTS.SegmentedControl?.(SHRINKS, 1)}
      <ToolbarButton style={KEEPS}>Refresh</ToolbarButton>
    </Toolbar>,
  );
  await resize(1000);
  const run = () =>
    document.querySelector<HTMLElement>("[data-slot=segmented-control]");
  const whole = run()?.getBoundingClientRect().width ?? 0;
  const beside = Number(drawn()[1]?.split(":")[1]);
  await resize(whole + beside);
  expect(run()?.hasAttribute("data-collapsed")).toBe(false);
  await resize(whole + beside - 1);
  expect(run()?.hasAttribute("data-collapsed")).toBe(true);
  // Its own look lets nothing squeeze it on a bar's row.
  expect(partCascaded(run() as HTMLElement, "flex-shrink")).toBe("0");
});

it("leaves the parts that take the room left by design to report their own widths", async () => {
  const written: string[] = [];
  const setProperty = CSSStyleDeclaration.prototype.setProperty;
  vi.spyOn(CSSStyleDeclaration.prototype, "setProperty").mockImplementation(
    function (this: CSSStyleDeclaration, name, value, priority) {
      // Over everything else, as a measure writes it; React writes a style plain.
      if (priority === "important") written.push(`${name}: ${value}`);
      setProperty.call(this, name, value, priority);
    },
  );
  render(
    <Toolbar aria-label="Bar">
      <ToolbarSearch aria-label="Find" value="" onValueChange={() => {}} />
      <ToolbarItem flex minWidth={80} style={GROWS}>
        Title
      </ToolbarItem>
      <ToolbarSpacer />
    </Toolbar>,
  );
  await resize(300);
  expect(written).toEqual([]);
});

describe("measuredAs", () => {
  it("puts every style back as it was, its importance too, whatever the read does", () => {
    const el = document.createElement("div");
    el.style.cssText =
      "width: 10px; flex-grow: 1 !important; transition-property: opacity;";
    const before = el.style.cssText;
    const during = measuredAs([[el, { width: "0", "flex-grow": "0" }]], () => [
      el.style.width,
      el.style.flexGrow,
      el.style.transitionProperty,
    ]);
    expect(during).toEqual(["0px", "0", "none"]);
    expect(el.style.cssText).toBe(before);
    expect(() =>
      measuredAs([[el, { width: "0" }]], () => {
        throw new Error("unreadable");
      }),
    ).toThrow("unreadable");
    expect(el.style.cssText).toBe(before);
  });
});
