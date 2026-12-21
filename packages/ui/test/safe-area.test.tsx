import { act, render, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it } from "vitest";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "../src/components/sheet.tsx";
import { Toaster } from "../src/components/sonner.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded, partDeclaration } from "./part-css.ts";
import { dismissToasts } from "./toasts.ts";

type Side = "top" | "right" | "bottom" | "left";

/** The edges a sheet on each side touches: its own and the two beside it. */
const TOUCHES: Record<Side, Side[]> = {
  top: ["top", "right", "left"],
  right: ["top", "right", "bottom"],
  bottom: ["right", "bottom", "left"],
  left: ["top", "bottom", "left"],
};

function sheetContent(side: Side, className?: string) {
  render(
    <Sheet open>
      <SheetContent side={side} className={className}>
        <SheetTitle>Title</SheetTitle>
        <SheetDescription>Description</SheetDescription>
      </SheetContent>
    </Sheet>,
  );
  const content = document.querySelector('[data-slot="sheet-content"]');
  if (content === null) throw new Error("no sheet content");
  return content;
}

afterEach(dismissToasts);

describe("SheetContent safe area", () => {
  for (const side of Object.keys(TOUCHES) as Side[]) {
    it(`insets a ${side} sheet on the edges it touches, under a className's padding`, () => {
      const content = sheetContent(side, "p-2 pb-8");
      expect(readPart(content, "sheet-content")).toEqual({ side });
      for (const edge of ["top", "right", "bottom", "left"] as Side[]) {
        const inset = `env(safe-area-inset-${edge})`;
        const width = partDeclaration(content, `border-${edge}-width`);
        if (TOUCHES[side].includes(edge)) {
          expect(width?.value, edge).toBe(inset);
          // Kept with the look off, as what keeps the content clear of a notch.
          expect(width?.layer, edge).toBe("orz.base");
        } else expect(width?.value, edge).not.toBe(inset);
      }
      expect(partCascaded(content, "padding-left")).toBe(
        drawn("sheet-content", "p-2", "padding-left"),
      );
      expect(partCascaded(content, "padding-bottom")).toBe(
        drawn("sheet-content", "pb-8", "padding-bottom"),
      );
    });
  }
});

describe("Toaster safe area", () => {
  async function toasterStyle() {
    act(() => {
      toast("Saved");
    });
    return await waitFor(() => {
      const list = document.querySelector<HTMLElement>("[data-sonner-toaster]");
      if (list === null) throw new Error("no toast list yet");
      return list.style;
    });
  }

  it("adds the insets to sonner's own offsets", async () => {
    render(<Toaster />);
    const style = await toasterStyle();
    expect(style.getPropertyValue("--offset-bottom")).toBe(
      "calc(24px + env(safe-area-inset-bottom))",
    );
    expect(style.getPropertyValue("--mobile-offset-left")).toBe(
      "calc(16px + env(safe-area-inset-left))",
    );
  });

  it("takes an app's own offset over its own", async () => {
    render(<Toaster offset={40} />);
    const style = await toasterStyle();
    expect(style.getPropertyValue("--offset-bottom")).toBe("40px");
  });
});
