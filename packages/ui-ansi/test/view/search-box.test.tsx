import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubToolbarLayout } from "../../../ui/test/stub-toolbar-layout.ts";
import { AnsiView } from "../../src/view/ansi-view.tsx";
import { LOG_SAMPLE } from "../parse/log-sample.ts";

const LOG = LOG_SAMPLE.map(([line]) => line).join("\n");
const settle = () => act(async () => {});

let layout: ReturnType<typeof stubToolbarLayout>;
beforeEach(() => {
  layout = stubToolbarLayout(1000);
});
afterEach(() => {
  layout.restore();
  vi.unstubAllGlobals();
});

/**
 * A screen at least `md` wide, so a menu opens floating rather than as a
 * sheet, which happy-dom lays out as nothing: this is a tablet, whose pane
 * is narrow while its window is not.
 */
function stubWideScreen() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("min-width"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

/** The log in a bar of the given width, under the given pointer. */
function renderLog(pointer: "fine" | "coarse", width = 1000) {
  layout.setWidth(width);
  return render(
    <div data-pointer={pointer}>
      <AnsiView chrome="file" filename="server.log" levels text={LOG} />
    </div>,
  );
}

const field = () =>
  screen.getByRole("searchbox", { name: "Search log" }) as HTMLInputElement;
const button = (name: string) => screen.queryByRole("button", { name });
const classesOf = (el: Element) => el.className.split(/\s+/);

function type(query: string) {
  fireEvent.change(field(), { target: { value: query } });
}

/** Opens the search from its glass, which on a narrow bar hands it the bar. */
async function open() {
  await settle();
  const glass = button("Search log");
  if (glass) fireEvent.click(glass);
  await settle();
  await settle();
}

describe("the log search's modes while it holds a phone's bar", () => {
  // 200 for the field, its buttons' hit room and the bar's other commands do
  // not fit 260: opened, the search takes the bar.
  const PHONE = 260;

  it("gather into one menu, the steps and the counter staying in the box", async () => {
    renderLog("coarse", PHONE);
    await open();
    expect(button("Back")).not.toBeNull();
    for (const mode of [
      "Match case",
      "Regular expression",
      "Only matching lines",
    ]) {
      expect(classesOf(screen.getByRole("button", { name: mode }))).toContain(
        "hidden",
      );
    }
    for (const kept of ["Previous match", "Next match", "Search options"]) {
      expect(button(kept)).not.toBeNull();
    }
  });

  it("the menu's rows set them, and its button counts those that are on", async () => {
    stubWideScreen();
    renderLog("coarse", PHONE);
    await open();
    // Radix opens a menu on the pointer going down, not on the click.
    fireEvent.pointerDown(
      screen.getByRole("button", { name: "Search options" }),
      { pointerId: 1, isPrimary: true, button: 0, pointerType: "mouse" },
    );
    await waitFor(() => expect(screen.getByRole("menu")).toBeTruthy());
    const item = screen.getByRole("menuitemcheckbox", {
      name: "Regular expression",
    });
    expect(item.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(item);
    await settle();
    expect(button("Search options (1 on)")).not.toBeNull();
  });

  it("stay in the box with a mouse, and on a tablet, where the box has its room", async () => {
    const { unmount } = renderLog("fine", PHONE);
    await open();
    expect(
      classesOf(screen.getByRole("button", { name: "Match case" })),
    ).not.toContain("hidden");
    expect(button("Search options")).toBeNull();
    unmount();

    renderLog("coarse", 1000);
    await settle();
    expect(
      classesOf(screen.getByRole("button", { name: "Match case" })),
    ).not.toContain("hidden");
    expect(button("Search options")).toBeNull();
  });
});
