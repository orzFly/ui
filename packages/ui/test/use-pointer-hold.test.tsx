import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  POINTER_HOLD_DISTANCE,
  usePointerHold,
} from "../src/hooks/use-pointer-hold.ts";
import { closeWindows, openWindow, ownRealm } from "./other-window.tsx";

/** A region 100×100 at (100, 100), laid out as happy-dom never does. */
function region() {
  const el = document.createElement("div");
  el.getBoundingClientRect = () =>
    DOMRect.fromRect({ x: 100, y: 100, width: 100, height: 100 });
  document.body.append(el);
  return el;
}

function Probe({
  regions,
  enabled = true,
  anchor,
}: {
  regions: () => readonly (Element | null)[];
  enabled?: boolean;
  anchor?: () => Element | null;
}) {
  const held = usePointerHold(regions, enabled, anchor);
  return <output>{held ? "held" : "free"}</output>;
}

const state = (container: HTMLElement) =>
  container.querySelector("output")?.textContent;

function pointer(type: "pointermove" | "pointerdown", x: number, y: number) {
  act(() => {
    window.dispatchEvent(
      new PointerEvent(type, { clientX: x, clientY: y, bubbles: true }),
    );
  });
}

/**
 * A menu a control in `from` has open, as a Radix trigger names it, drawn at
 * `rect`; it is put in `parent`, the body unless given.
 */
function menu(
  from: Element,
  id: string,
  rect: { x: number; y: number },
  parent: Element = document.body,
) {
  const control = document.createElement("button");
  control.setAttribute("aria-expanded", "true");
  control.setAttribute("aria-controls", id);
  from.append(control);
  const el = document.createElement("div");
  el.id = id;
  el.getBoundingClientRect = () =>
    DOMRect.fromRect({ ...rect, width: 100, height: 100 });
  parent.append(el);
  const close = () => control.setAttribute("aria-expanded", "false");
  return { el, close };
}

/** Lets what a timer of 0 waits for run: an event's handlers, and their commit. */
const handled = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve));
  });

describe("usePointerHold", () => {
  it("holds from the moment the pointer is on a region until it has gone the distance", () => {
    const el = region();
    const { container } = render(<Probe regions={() => [el]} />);
    pointer("pointermove", 20, 20);
    expect(state(container)).toBe("free");
    pointer("pointermove", 150, 150);
    expect(state(container)).toBe("held");
    // Off the region, but not far: overshooting an edge is no leave.
    pointer("pointermove", 200 + POINTER_HOLD_DISTANCE, 150);
    expect(state(container)).toBe("held");
    pointer("pointermove", 201 + POINTER_HOLD_DISTANCE, 150);
    expect(state(container)).toBe("free");
    // Coming near again is not enough: only the region takes it.
    pointer("pointermove", 210, 150);
    expect(state(container)).toBe("free");
    el.remove();
  });

  it("lets go at once on a key, a press or a wheel off the regions, but not on them", () => {
    const el = region();
    const { container } = render(<Probe regions={() => [el]} />);
    pointer("pointermove", 150, 150);
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
      window.dispatchEvent(new WheelEvent("wheel", { deltaY: 10 }));
    });
    pointer("pointerdown", 150, 150);
    expect(state(container)).toBe("held");

    pointer("pointermove", 210, 150);
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
    });
    expect(state(container)).toBe("free");

    pointer("pointermove", 150, 150);
    pointer("pointermove", 210, 150);
    act(() => {
      window.dispatchEvent(new WheelEvent("wheel", { deltaY: 10 }));
    });
    expect(state(container)).toBe("free");

    pointer("pointermove", 150, 150);
    pointer("pointerdown", 210, 150);
    expect(state(container)).toBe("free");
    el.remove();
  });

  it("lets go as a mouse leaves the window, and not as a finger lifts off a region", () => {
    const el = region();
    const { container } = render(<Probe regions={() => [el]} />);
    const out = (relatedTarget: EventTarget | null, pointerType: string) =>
      act(() => {
        el.dispatchEvent(
          new PointerEvent("pointerout", {
            relatedTarget,
            pointerType,
            bubbles: true,
          }),
        );
      });
    pointer("pointermove", 150, 150);
    // A finger lifting leaves for nowhere, still on the region.
    out(null, "touch");
    expect(state(container)).toBe("held");
    // Onto another element of the page, whose moves say where it is.
    out(document.body, "mouse");
    expect(state(container)).toBe("held");
    // Out of the window, where none of its events follow it.
    out(null, "mouse");
    expect(state(container)).toBe("free");
    el.remove();
  });

  it("counts every region it is given, read as the pointer moves", () => {
    const first = region();
    const second = document.createElement("div");
    second.getBoundingClientRect = () =>
      DOMRect.fromRect({ x: 400, y: 100, width: 100, height: 100 });
    let regions: Element[] = [first];
    const { container } = render(<Probe regions={() => regions} />);
    pointer("pointermove", 150, 150);
    regions = [first, second];
    // Straight from one to the other, past the distance from the first.
    pointer("pointermove", 450, 150);
    expect(state(container)).toBe("held");
    first.remove();
  });

  it("counts a menu a region has open, and a submenu that has open, until they close", () => {
    const el = region();
    // Both well past the distance from the region; the submenu inside its
    // menu in the DOM, as Radix puts it, but drawn beside it.
    const top = menu(el, "hold-menu", { x: 100, y: 300 });
    menu(top.el, "hold-submenu", { x: 300, y: 300 }, top.el);
    const { container } = render(<Probe regions={() => [el]} />);
    pointer("pointermove", 150, 150);
    pointer("pointermove", 150, 350);
    expect(state(container)).toBe("held");
    pointer("pointermove", 350, 350);
    expect(state(container)).toBe("held");
    pointer("pointermove", 350 + 50 + POINTER_HOLD_DISTANCE + 1, 350);
    expect(state(container)).toBe("free");

    pointer("pointermove", 150, 150);
    top.close();
    pointer("pointermove", 150, 350);
    expect(state(container)).toBe("free");
    el.remove();
    top.el.remove();
  });

  it("holds through a press, a key or a wheel in an open menu that leaves it open", async () => {
    const el = region();
    const open = menu(el, "hold-menu", { x: 100, y: 300 });
    const { container } = render(<Probe regions={() => [el]} />);
    pointer("pointermove", 150, 150);
    pointer("pointermove", 150, 350);
    // Letting go here would move the menu before the click lands.
    pointer("pointerdown", 150, 350);
    await handled();
    expect(state(container)).toBe("held");
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" }));
      window.dispatchEvent(new WheelEvent("wheel", { deltaY: 10 }));
      open.el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await handled();
    expect(state(container)).toBe("held");
    el.remove();
    open.el.remove();
  });

  it.each([
    [
      "a click",
      (el: Element) =>
        el.dispatchEvent(new MouseEvent("click", { bubbles: true })),
    ],
    [
      "a key",
      (el: Element) =>
        el.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
        ),
    ],
  ])("lets go once %s in an open menu has closed it", async (_, choose) => {
    const el = region();
    const open = menu(el, "hold-menu", { x: 100, y: 300 });
    const item = document.createElement("div");
    open.el.append(item);
    // The choice closes the menu as it is handled, after the hold has seen it.
    item.addEventListener("click", open.close);
    item.addEventListener("keydown", open.close);
    const { container } = render(<Probe regions={() => [el]} />);
    pointer("pointermove", 150, 150);
    pointer("pointermove", 150, 350);
    pointer("pointerdown", 150, 350);
    act(() => {
      choose(item);
    });
    await handled();
    expect(state(container)).toBe("free");
    el.remove();
    open.el.remove();
  });

  it("starts held when the pointer is already on a region, and is free while disabled", () => {
    const el = region();
    pointer("pointermove", 150, 150);
    const { container, rerender } = render(
      <Probe regions={() => [el]} enabled={false} />,
    );
    expect(state(container)).toBe("free");
    rerender(<Probe regions={() => [el]} />);
    expect(state(container)).toBe("held");
    rerender(<Probe regions={() => [el]} enabled={false} />);
    expect(state(container)).toBe("free");
    el.remove();
  });
});

describe.each([
  { realm: false, where: "" },
  { realm: true, where: ", of its own realm" },
])("usePointerHold in another window$where (UI-473)", ({ realm }) => {
  afterEach(closeWindows);
  if (realm) ownRealm();

  /** A region 100×100 at (100, 100) in `doc`. */
  function regionIn(doc: Document) {
    const el = doc.createElement("div");
    el.getBoundingClientRect = () =>
      DOMRect.fromRect({ x: 100, y: 100, width: 100, height: 100 });
    doc.body.append(el);
    return el;
  }

  function pointerIn(
    doc: Document,
    type: "pointermove" | "pointerdown",
    x: number,
    y: number,
  ) {
    act(() => {
      doc.body.dispatchEvent(
        new PointerEvent(type, { clientX: x, clientY: y, bubbles: true }),
      );
    });
  }

  it("holds while the pointer there is on the region, until it has gone the distance", () => {
    const other = openWindow();
    const el = regionIn(other);
    const { container } = render(<Probe regions={() => [el]} />);
    pointerIn(other, "pointermove", 150, 150);
    expect(state(container)).toBe("held");
    pointerIn(other, "pointermove", 201 + POINTER_HOLD_DISTANCE, 150);
    expect(state(container)).toBe("free");
  });

  it("hears that window from its anchor while the regions are still to mount", () => {
    const other = openWindow();
    const trigger = other.createElement("button");
    other.body.append(trigger);
    let mounted: Element | null = null;
    const { container } = render(
      <Probe regions={() => [mounted]} anchor={() => trigger} />,
    );
    // The surface comes a commit after the hold starts.
    mounted = regionIn(other);
    pointerIn(other, "pointermove", 150, 150);
    expect(state(container)).toBe("held");
  });

  it("takes no place the pointer had in this window for one in that window", () => {
    const other = openWindow();
    // Over where the region will stand, but in this window.
    pointer("pointermove", 150, 150);
    const el = regionIn(other);
    const { container } = render(<Probe regions={() => [el]} />);
    expect(state(container)).toBe("free");
    pointerIn(other, "pointermove", 150, 150);
    expect(state(container)).toBe("held");
  });

  it("lets go as a mouse leaves that window (UI-477)", () => {
    const other = openWindow();
    const el = regionIn(other);
    const { container } = render(<Probe regions={() => [el]} />);
    pointerIn(other, "pointermove", 150, 150);
    expect(state(container)).toBe("held");
    act(() => {
      el.dispatchEvent(
        new PointerEvent("pointerout", {
          relatedTarget: null,
          pointerType: "mouse",
          bubbles: true,
        }),
      );
    });
    expect(state(container)).toBe("free");
  });
});
