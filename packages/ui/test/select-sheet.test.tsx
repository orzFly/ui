import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Label } from "../src/components/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import { MD_UP, POINTER_FINE } from "../src/hooks/use-media-query.ts";
import { readPart } from "../src/names/index.ts";
import { partCascaded } from "./part-css.ts";

const device = { fine: false, wide: false };

beforeEach(() => {
  device.fine = false;
  device.wide = false;
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches:
      query === POINTER_FINE
        ? device.fine
        : query === MD_UP
          ? device.wide
          : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const ZONES = ["Honolulu", "Berlin", "Tokyo"];

function TimeZone({ container }: { container?: HTMLElement }) {
  const [zone, setZone] = useState("berlin");
  return (
    <div data-pointer="coarse">
      <Label htmlFor="zone">Time zone</Label>
      <Select value={zone} onValueChange={setZone}>
        <SelectTrigger id="zone">
          <SelectValue />
        </SelectTrigger>
        <SelectContent container={container}>
          {ZONES.map((name) => (
            <SelectItem key={name} value={name.toLowerCase()}>
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

// By id: the open sheet hides the page, the field with it, from the accessibility tree.
const trigger = () => document.getElementById("zone") as HTMLElement;

function open() {
  fireEvent.keyDown(trigger(), { key: "Enter" });
  return screen.getByRole("dialog");
}

describe("Select on a phone", () => {
  it("opens as a sheet named by the field's label, around the list", () => {
    render(<TimeZone />);
    const sheet = open();
    expect(sheet.getAttribute("data-form")).toBe("sheet");
    expect(sheet.getAttribute("aria-modal")).toBe("true");
    expect(screen.getByRole("dialog", { name: "Time zone" })).toBe(sheet);
    // Named by the sheet alone, or a screen reader would say the name twice in a row (UI-688).
    const list = screen.getByRole("listbox");
    expect(sheet.contains(list)).toBe(true);
    expect(list.hasAttribute("aria-label")).toBe(false);
    expect(list.hasAttribute("aria-labelledby")).toBe(false);
    // What a list without a name has to be: a combobox's.
    expect(trigger().getAttribute("role")).toBe("combobox");
    expect(trigger().getAttribute("aria-controls")).toBe(list.id);
    expect(list.textContent).toBe(ZONES.join(""));
    expect(trigger().getAttribute("aria-haspopup")).toBe("dialog");
    // A finger scrolls the list itself.
    expect(
      document.querySelector('[data-slot="select-scroll-up-button"]'),
    ).toBeNull();
    expect(
      document.querySelector('[data-slot="select-scroll-down-button"]'),
    ).toBeNull();
  });

  it("is placed as a popper, which the sheet's layout takes over", () => {
    render(<TimeZone />);
    const sheet = open();
    expect(readPart(sheet, "select-content")?.position).toBe("popper");
    expect(
      sheet.parentElement?.hasAttribute("data-radix-popper-content-wrapper"),
    ).toBe(true);
    // None of the floating list's placing: the sheet stands on the bottom edge, its list as
    // tall as the sheet lets it be, and scrolls.
    sheet.setAttribute("data-side", "bottom");
    expect(partCascaded(sheet, "translate")).toBeUndefined();
    const viewport = sheet.querySelector("[data-slot=select-viewport]");
    if (!viewport) throw new Error("no viewport");
    expect(readPart(viewport, "select-viewport")?.position).toBe("popper");
    expect(partCascaded(viewport, "height")).toBeUndefined();
    expect(partCascaded(viewport, "overflow-y")).toBe("auto");
    expect(partCascaded(viewport, "overscroll-behavior")).toBe("contain");
  });

  it("picks, closes, and hands the focus back to the field", async () => {
    render(<TimeZone />);
    open();
    fireEvent.click(screen.getByRole("option", { name: "Tokyo" }));
    // Radix hands the focus back a task after the list has gone.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(trigger().textContent).toBe("Tokyo");
    expect(document.activeElement).toBe(trigger());
  });

  it("closes from its close button", async () => {
    render(<TimeZone />);
    open();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await act(async () => {});
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(trigger().textContent).toBe("Berlin");
  });

  it("stays in a given container", () => {
    const host = document.createElement("div");
    document.body.append(host);
    try {
      render(<TimeZone container={host} />);
      open();
      expect(host.querySelector('[data-form="sheet"]')).not.toBeNull();
    } finally {
      host.remove();
    }
  });

  it("stays a list aligned to the field with a fine pointer", () => {
    device.fine = true;
    render(
      <div data-pointer="fine">
        <Select defaultValue="b">
          <SelectTrigger aria-label="Pick">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="b">B</SelectItem>
          </SelectContent>
        </Select>
      </div>,
    );
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Pick" }), {
      key: "Enter",
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    const list = screen.getByRole("listbox");
    expect(list.getAttribute("data-slot")).toBe("select-content");
    expect(readPart(list, "select-content")?.position).toBe("item-aligned");
    // Over the field, with no motion out of a side.
    expect(partCascaded(list, "animation")).toBe("none");
  });
});
