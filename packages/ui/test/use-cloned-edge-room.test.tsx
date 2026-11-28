import { cleanup, render } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useClonedEdgeRoom } from "../src/hooks/use-cloned-edge-room.ts";
import { stubInlineLayout } from "./stub-inline-layout.ts";

function Chip({
  enabled = true,
  ...props
}: ComponentProps<"span"> & { enabled?: boolean }) {
  return <span ref={useClonedEdgeRoom(enabled)} {...props} />;
}

// A 5px closing edge: 4px of padding and a 1px border.
const EDGE = { paddingInlineEnd: 4, borderInlineEndWidth: 1 };

/** A piece of a chip as `getClientRects` reports it. */
const piece = (left: number, width: number, top = 0) => [left, top, width, 20];

let layout: ReturnType<typeof stubInlineLayout>;
let host: HTMLDivElement;

beforeEach(() => {
  layout = stubInlineLayout();
  host = document.createElement("div");
  document.body.append(host);
});

afterEach(() => {
  cleanup();
  layout.restore();
  host.remove();
});

/** A block outside React, so it outlives the chips rendered into it. */
function block(rect: string, style = "") {
  host.setAttribute("data-test-rect", rect);
  host.setAttribute("style", style);
  return host;
}

const declaration = (el: HTMLElement, property: string) => [
  el.style.getPropertyValue(property),
  el.style.getPropertyPriority(property),
];

describe("useClonedEdgeRoom", () => {
  it("gives the block the closing edge when a piece passes its padding edge", () => {
    const el = block("0,0,200,60", "padding-inline-end: 3px");
    render(
      <Chip
        style={EDGE}
        // 150 + 50.06 ends 0.06px past the padding edge at 200.
        data-test-rects={JSON.stringify([piece(150, 50.06), piece(0, 80, 20)])}
      />,
      { container: el },
    );
    layout.flush();
    expect(declaration(el, "padding-inline-end")).toEqual(["8px", "important"]);
  });

  it("writes nothing while every piece is inside the padding edge", () => {
    const el = block("0,0,200,60", "padding-inline-end: 4px");
    render(
      <Chip
        style={EDGE}
        // Into the padding, which still is the block's, and 0.04px past it.
        data-test-rects={JSON.stringify([piece(150, 50.04), piece(0, 80, 20)])}
      />,
      { container: el },
    );
    layout.flush();
    expect(el.getAttribute("style")).toBe("padding-inline-end: 4px");
  });

  it("gives the widest closing edge of the block's chips, out or not", () => {
    const el = block("0,0,200,60");
    render(
      <>
        <Chip
          style={{ paddingInlineEnd: 2, borderInlineEndWidth: 1 }}
          data-test-rects={JSON.stringify([piece(150, 52)])}
        />
        <Chip
          style={{ paddingInlineEnd: 6, borderInlineEndWidth: 1 }}
          data-test-rects={JSON.stringify([piece(0, 40, 20)])}
        />
      </>,
      { container: el },
    );
    layout.flush();
    expect(declaration(el, "padding-inline-end")).toEqual(["7px", "important"]);
  });

  it("puts back what the block had once its last chip goes", () => {
    const el = block("0,0,200,60");
    el.style.setProperty("padding-inline-end", "3px", "important");
    el.style.setProperty("min-width", "10px");
    const tree = (shown: boolean) =>
      shown && (
        <Chip style={EDGE} data-test-rects={JSON.stringify([piece(150, 60)])} />
      );
    const { rerender } = render(tree(true), { container: el });
    layout.flush();
    expect(declaration(el, "padding-inline-end")).toEqual(["8px", "important"]);
    rerender(tree(false));
    expect(declaration(el, "padding-inline-end")).toEqual(["3px", "important"]);
    expect(declaration(el, "min-width")).toEqual(["10px", ""]);
    expect(layout.pending).toBe(0);

    const bare = document.createElement("div");
    bare.setAttribute("data-test-rect", "0,0,200,60");
    host.after(bare);
    const again = render(tree(true), { container: bare });
    layout.flush();
    expect(bare.style.getPropertyValue("padding-inline-end")).toBe("5px");
    again.unmount();
    expect(bare.getAttribute("style") ?? "").toBe("");
    bare.remove();
  });

  it("takes a value the caller set between passes as the block's own", () => {
    const el = block("0,0,200,60", "padding-inline-end: 3px");
    const { rerender } = render(
      <Chip style={EDGE} data-test-rects={JSON.stringify([piece(150, 60)])} />,
      { container: el },
    );
    layout.flush();
    expect(el.style.getPropertyValue("padding-inline-end")).toBe("8px");
    el.style.setProperty("padding-inline-end", "10px");
    rerender(
      <Chip
        style={EDGE}
        title="again"
        data-test-rects={JSON.stringify([piece(150, 60)])}
      />,
    );
    layout.flush();
    expect(declaration(el, "padding-inline-end")).toEqual([
      "15px",
      "important",
    ]);
  });

  it("holds a block in a flex row at the width it was given", () => {
    const row = document.createElement("div");
    row.style.setProperty("display", "flex");
    host.before(row);
    row.append(host);
    const el = block("0,0,200,60", "box-sizing: border-box");
    const { rerender } = render(
      <Chip style={EDGE} data-test-rects={JSON.stringify([piece(150, 60)])} />,
      { container: el },
    );
    layout.flush();
    expect(declaration(el, "flex-grow")).toEqual(["0", "important"]);
    expect(declaration(el, "flex-shrink")).toEqual(["0", "important"]);
    expect(declaration(el, "flex-basis")).toEqual(["200px", "important"]);
    expect(declaration(el, "min-width")).toEqual(["0", "important"]);

    // Content-box: the basis leaves out the padding, now with the room in it.
    el.style.setProperty("box-sizing", "content-box");
    el.style.setProperty("padding-left", "6px");
    rerender(
      <Chip
        style={EDGE}
        title="again"
        data-test-rects={JSON.stringify([piece(150, 60)])}
      />,
    );
    layout.flush();
    expect(el.style.getPropertyValue("flex-basis")).toBe("189px");

    row.style.setProperty("flex-direction", "column");
    rerender(
      <Chip style={EDGE} data-test-rects={JSON.stringify([piece(150, 60)])} />,
    );
    layout.flush();
    for (const property of ["flex-grow", "flex-shrink", "flex-basis"])
      expect(el.style.getPropertyValue(property)).toBe("");
    expect(el.style.getPropertyValue("padding-inline-end")).toBe("5px");
    row.before(host);
    row.remove();
  });

  it("puts back a length the style rounds as it reads it", () => {
    const row = document.createElement("div");
    row.style.setProperty("display", "flex");
    host.before(row);
    row.append(host);
    const el = block(
      "0,0,200.671875,60",
      "box-sizing: border-box; flex-basis: 0%",
    );
    const tree = (shown: boolean) =>
      shown && (
        <Chip style={EDGE} data-test-rects={JSON.stringify([piece(150, 60)])} />
      );
    const { rerender } = render(tree(true), { container: el });
    layout.flush();
    expect(declaration(el, "flex-basis")).toEqual(["200.672px", "important"]);
    rerender(tree(false));
    expect(declaration(el, "flex-basis")).toEqual(["0%", ""]);
    expect(declaration(el, "flex-grow")).toEqual(["", ""]);
    row.before(host);
    row.remove();
  });

  it("reads the left edge of a right-to-left block", () => {
    const el = block("0,0,200,60", "direction: rtl");
    const { rerender } = render(
      <Chip style={EDGE} data-test-rects={JSON.stringify([piece(150, 50)])} />,
      { container: el },
    );
    layout.flush();
    expect(el.style.getPropertyValue("padding-inline-end")).toBe("");
    rerender(
      <Chip style={EDGE} data-test-rects={JSON.stringify([piece(-1, 50)])} />,
    );
    layout.flush();
    expect(el.style.getPropertyValue("padding-inline-end")).toBe("5px");
  });

  it("gives an ancestor its room before the blocks inside it", () => {
    const outer = block("0,0,300,100");
    const written: Node[] = [];
    const watch = new MutationObserver(() => {});
    watch.observe(outer, {
      attributes: true,
      attributeFilter: ["style"],
      subtree: true,
    });
    // Rendered inner first, so neither registration nor DOM order puts the
    // ancestor ahead.
    render(
      <>
        <div data-test-rect="0,40,200,60">
          <Chip
            style={EDGE}
            data-test-rects={JSON.stringify([piece(150, 60, 40)])}
          />
        </div>
        <Chip style={EDGE} data-test-rects={JSON.stringify([piece(250, 60)])} />
      </>,
      { container: outer },
    );
    watch.takeRecords();
    layout.flush();
    for (const record of watch.takeRecords()) written.push(record.target);
    watch.disconnect();
    const inner = outer.firstElementChild;
    expect(written).toEqual([outer, inner]);
  });

  it("leaves a chip that lays out as a block alone", () => {
    const el = block("0,0,200,60");
    render(
      <Chip
        style={{ ...EDGE, display: "block" }}
        data-test-rects={JSON.stringify([piece(150, 60)])}
      />,
      { container: el },
    );
    layout.flush();
    expect(el.getAttribute("style")).toBe("");
  });

  it("does nothing while not enabled", () => {
    const el = block("0,0,200,60");
    render(
      <Chip
        enabled={false}
        style={EDGE}
        data-test-rects={JSON.stringify([piece(150, 60)])}
      />,
      { container: el },
    );
    expect(layout.pending).toBe(0);
    layout.flush();
    expect(el.getAttribute("style")).toBe("");
  });

  it("runs again when a block resizes, not when it reports its own size", () => {
    const el = block("0,0,200,60");
    render(
      <Chip style={EDGE} data-test-rects={JSON.stringify([piece(150, 60)])} />,
      { container: el },
    );
    layout.flush();
    layout.resize(el);
    expect(layout.pending).toBe(0);
    el.setAttribute("data-test-rect", "0,0,240,60");
    layout.resize(el);
    expect(layout.pending).toBe(1);
  });
});
