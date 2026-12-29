import { render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { todouSchema } from "../../query/test/fixtures/todou-schema.ts";
import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
} from "../src/components/avatar.tsx";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbMenu,
  BreadcrumbMenuLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "../src/components/breadcrumb.tsx";
import { HighlightedInput } from "../src/components/highlighted-input.tsx";
import { Meter } from "../src/components/meter.tsx";
import { NavList, NavListLink } from "../src/components/nav-list.tsx";
import { QueryBox } from "../src/components/query-box.tsx";
import {
  SelectionAction,
  SelectionActionProvider,
  useSelectionRegion,
} from "../src/components/selection-action.tsx";
import { readsDirections } from "./directions.ts";
import { partCascaded } from "./part-css.ts";

// What a start and an end alone do not turn, on a page read from the right (UI-720):
// `mirrored-looks.test.ts` holds the looks to them.

readsDirections();

const page = document.documentElement;
afterEach(() => {
  page.removeAttribute("dir");
});

const slot = (name: string) => {
  const found = document.querySelector(`[data-slot="${name}"]`);
  if (!found) throw new Error(`no ${name}`);
  return found;
};

const drawnFrom = (dir: "ltr" | "rtl", ui: ReactElement) => {
  page.dir = dir;
  render(ui);
};

describe("a Breadcrumb", () => {
  const trail = (
    <Breadcrumb>
      <BreadcrumbItem>
        <BreadcrumbLink href="#a">Guidelines</BreadcrumbLink>
        <BreadcrumbMenu label="In Guidelines">
          <BreadcrumbMenuLink href="#b">Patterns</BreadcrumbMenuLink>
        </BreadcrumbMenu>
      </BreadcrumbItem>
      <BreadcrumbSeparator />
      <BreadcrumbItem>
        <BreadcrumbPage>Navigation</BreadcrumbPage>
      </BreadcrumbItem>
    </Breadcrumb>
  );

  it("points on from one level to the next", () => {
    drawnFrom("rtl", trail);
    expect(partCascaded(slot("breadcrumb-separator-icon"), "rotate")).toBe(
      "180deg",
    );
    expect(partCascaded(slot("breadcrumb-menu-icon"), "rotate")).toBe("180deg");
  });

  it("points down over the menu it opens, from either side", () => {
    drawnFrom("rtl", trail);
    slot("breadcrumb-menu-trigger").setAttribute("aria-expanded", "true");
    expect(partCascaded(slot("breadcrumb-menu-icon"), "rotate")).toBe("90deg");
  });

  it("is as it was from the left", () => {
    drawnFrom("ltr", trail);
    for (const icon of ["breadcrumb-separator-icon", "breadcrumb-menu-icon"])
      expect(partCascaded(slot(icon), "rotate"), icon).toBeUndefined();
  });
});

it("a NavList indents a nested place from where the row starts", () => {
  render(
    <NavList aria-label="Pages">
      <NavListLink href="#a" depth={2}>
        Nested
      </NavListLink>
    </NavList>,
  );
  const { style } = screen.getByRole("link", { name: "Nested" });
  expect(style.paddingInlineStart).toBe("calc(0.25rem * 11)");
  expect(style.paddingLeft).toBe("");
});

it("an Avatar's letters stay in the middle of what its neighbour leaves in sight", () => {
  const avatar = (
    <Avatar>
      <AvatarFallback>AL</AvatarFallback>
      <AvatarBadge />
    </Avatar>
  );
  drawnFrom("rtl", avatar);
  expect(partCascaded(slot("avatar-fallback-glyph"), "translate")).toBe(
    "50% -50%",
  );
  page.dir = "ltr";
  expect(partCascaded(slot("avatar-fallback-glyph"), "translate")).toBe(
    "-50% -50%",
  );
});

it("a Meter's cells are cut from the end it fills from", () => {
  drawnFrom("rtl", <Meter aria-label="Seats" value={14} max={20} />);
  expect(partCascaded(slot("meter-cells"), "--tw-scale-x")).toBe(
    "calc(100% * -1)",
  );
  page.dir = "ltr";
  expect(partCascaded(slot("meter-cells"), "--tw-scale-x")).toBeUndefined();
});

describe("a query", () => {
  const field = () => slot("highlighted-input-field") as HTMLInputElement;

  it("reads by what is typed, its coloured mirror with it, and as the page while empty", () => {
    const at = (value: string) => (
      <HighlightedInput
        aria-label="Query"
        value={value}
        onValueChange={() => {}}
        render={(text) => text}
      />
    );
    const { rerender } = render(at(""));
    expect(field().hasAttribute("dir")).toBe(false);
    rerender(at("status:"));
    expect(field().dir).toBe("auto");
    expect(slot("highlighted-input-mirror").getAttribute("dir")).toBe("auto");
  });

  it("leaves the room for a QueryBox's icon where the page starts, whichever way it reads", () => {
    drawnFrom(
      "rtl",
      <QueryBox
        schema={todouSchema}
        providers={{}}
        value="status:"
        onValueChange={() => {}}
        onSubmit={() => {}}
        inputProps={{ "aria-label": "Query" }}
        leading={<svg />}
      />,
    );
    for (const layer of [
      "highlighted-input-field",
      "highlighted-input-mirror",
    ]) {
      const room = (side: string) => partCascaded(slot(layer), side);
      expect(room("padding-right"), layer).toBe("29px");
      expect(room("padding-left"), layer).not.toBe("29px");
    }
    page.dir = "ltr";
    expect(partCascaded(field(), "padding-left")).toBe("29px");
    expect(partCascaded(field(), "padding-right")).not.toBe("29px");
  });
});

describe("a SelectionAction", () => {
  afterEach(() => {
    getSelection()?.removeAllRanges();
    vi.restoreAllMocks();
    Reflect.deleteProperty(page, "clientWidth");
  });

  function Region() {
    return <p ref={useSelectionRegion("one")}>Alpha beta</p>;
  }

  /** The action over a word of a region from 100 to 700 across, in a window 800 wide. */
  async function floating(dir: "ltr" | "rtl", ui: ReactElement) {
    Object.defineProperty(page, "clientWidth", {
      configurable: true,
      value: 800,
    });
    const rect = (x: number, y: number, width: number, height: number) =>
      DOMRect.fromRect({ x, y, width, height });
    vi.spyOn(Range.prototype, "getClientRects").mockReturnValue([
      rect(400, 100, 40, 20),
    ] as unknown as DOMRectList);
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        return this.getAttribute("data-slot") === "selection-action"
          ? rect(0, 0, 120, 28)
          : rect(100, 0, 600, 400);
      },
    );
    page.dir = dir;
    render(
      <SelectionActionProvider>
        {ui}
        <SelectionAction>
          {() => <button type="button">Quote</button>}
        </SelectionAction>
      </SelectionActionProvider>,
    );
    const text = screen.getByText("Alpha beta").firstChild as Text;
    const range = document.createRange();
    range.setStart(text, 0);
    range.setEnd(text, 5);
    getSelection()?.removeAllRanges();
    getSelection()?.addRange(range);
    await waitFor(() => slot("selection-action"));
    return slot("selection-action") as HTMLElement;
  }

  // What is picked ends 16px in from its end, at 416 from the right and at 424 from the left, and the
  // bar, 120 wide, begins 32px before that.
  it("runs on to the left of its point, read from the right", async () => {
    const box = await floating("rtl", <Region />);
    expect(box.style.left).toBe(`${416 + 32 - 120}px`);
    expect(box.hasAttribute("dir")).toBe(false);
  });

  it("does so over a part of a page read from the left", async () => {
    const box = await floating(
      "ltr",
      <div dir="rtl">
        <Region />
      </div>,
    );
    expect(box.getAttribute("dir")).toBe("rtl");
    expect(box.style.left).toBe(`${416 + 32 - 120}px`);
  });

  it("runs on to the right of it from the left", async () => {
    const box = await floating("ltr", <Region />);
    expect(box.style.left).toBe(`${424 - 32}px`);
  });
});
