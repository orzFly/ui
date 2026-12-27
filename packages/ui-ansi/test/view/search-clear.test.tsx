import { readPart } from "@orz/ui/names";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { partCascaded, partPx } from "../../../ui/test/part-css.ts";
import { stubToolbarLayout } from "../../../ui/test/stub-toolbar-layout.ts";
import { AnsiView } from "../../src/view/ansi-view.tsx";
import { LOG_SAMPLE } from "../parse/log-sample.ts";

const LOG = LOG_SAMPLE.map(([line]) => line).join("\n");
const settle = () => act(async () => {});

let layout: ReturnType<typeof stubToolbarLayout>;
beforeEach(() => {
  layout = stubToolbarLayout(1000);
});
afterEach(() => layout.restore());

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

function type(query: string) {
  fireEvent.change(field(), { target: { value: query } });
}

describe("the log search's field", () => {
  it("keeps the browser's spelling check off a log's words (UI-642)", async () => {
    renderLog("fine");
    await settle();
    expect(field().getAttribute("spellcheck")).toBe("false");
    expect(field().getAttribute("autocorrect")).toBe("off");
  });
});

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
  // style or theme reaches, WebKit its GTK or platform icon, Firefox none at
  // all. Why `display: none` and not `appearance`, engine by engine:
  // `packages/ui/test/search-cancel-button.test.tsx`.
  it("replaces the browser's own, and is laid over the field, taking none of its room", async () => {
    renderLog("fine");
    await settle();
    expect(
      partCascaded(field(), "display", {
        pseudo: "::-webkit-search-cancel-button",
      }),
    ).toBe("none");
    type("error");
    const clear = screen.getByRole("button", { name: "Clear" });
    expect(partCascaded(clear, "position")).toBe("absolute");
    expect(partCascaded(clear, "margin-left", { touch: true })).toBe("0");
  });

  it("is drawn inside the field's border, as the steps are", async () => {
    renderLog("fine");
    await settle();
    type("error");
    for (const name of ["Clear", "Previous match", "Next match"]) {
      const button = screen.getByRole("button", { name });
      expect(readPart(button, "field-button")).not.toBeNull();
      expect(partPx(button, "height")).toBe(20);
      expect(partPx(button, "height", { touch: true })).toBe(22);
    }
  });
});
