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

describe("the log search's clear button", () => {
  it("empties the query and keeps the focus in the field", async () => {
    renderLog("fine");
    await settle();
    type("error");
    expect(field().value).toBe("error");
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(field().value).toBe("");
    expect(document.activeElement).toBe(field());
  });

  it("stands only while there is a query", async () => {
    renderLog("fine");
    await settle();
    expect(button("Clear")).toBeNull();
    type("error");
    expect(button("Clear")).not.toBeNull();
  });

  // A browser draws its own for `type="search"`: Chromium a blue ✕ that no
  // style or theme reaches, Firefox none at all.
  it("replaces the browser's own, and is laid over the field, taking none of its room", async () => {
    renderLog("fine");
    await settle();
    expect(field().className).toContain(
      "[&::-webkit-search-cancel-button]:appearance-none",
    );
    type("error");
    expect(classesOf(screen.getByRole("button", { name: "Clear" }))).toContain(
      "absolute",
    );
  });

  it("is drawn inside the field's border, as the steps are", async () => {
    renderLog("fine");
    await settle();
    type("error");
    for (const name of ["Clear", "Previous match", "Next match"]) {
      const classes = classesOf(screen.getByRole("button", { name }));
      expect(classes).toContain("size-[calc(var(--spacing-control-xs)-2px)]");
      expect(classes).toContain("touch:size-control-xs");
    }
  });
});
