// @vitest-environment happy-dom
// What a key, a check or a drag draws again in the demos. Each of these drew the whole page, 700 to
// 2,600 components a time, of which a handful changed anything (UI-666).

import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { EditorView } from "@codemirror/view";
import { act, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, onTestFinished, vi } from "vitest";
import { BinaryInspector } from "../src/demos/binary-inspector/binary-inspector.tsx";
import { Gallery } from "../src/demos/gallery/gallery.tsx";
import { Notes } from "../src/demos/notes/notes.tsx";
import { Releases } from "../src/demos/releases/releases.tsx";
import { Repository } from "../src/demos/repository/repository.tsx";
import { Tasks } from "../src/demos/tasks/tasks.tsx";

// Ahead of every import, as react-dom looks for the hook once, when it loads.
const { rendersOf } = await vi.hoisted(() => import("./renders.ts"));

// It needs canvas and WASM, which happy-dom has neither of.
vi.mock("../../../packages/ui-asciinema/src/load-player.ts", () => ({
  loadPlayer: () => new Promise(() => {}),
}));

// No server answers a fixture's asset URL here; the file is read from disk instead.
const realFetch = globalThis.fetch;
vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (!url.includes("/attachment/")) return realFetch(input, init);
  const name = basename(new URL(url, "http://localhost/").pathname);
  const file = join(import.meta.dirname, "../../fixtures/src/attachment", name);
  return Promise.resolve(new Response(readFileSync(file)));
});

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

async function draw(Demo: ComponentType) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => root.render(<Demo />));
  onTestFinished(() => {
    act(() => root.unmount());
    container.remove();
  });
  return container;
}

/** Types `text` over what a field holds, as React hears it. */
const type = (field: HTMLInputElement | null, text: string) =>
  act(async () => {
    if (field === null) throw new Error("no such field");
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });

it("Releases: a key in the open release's title leaves the list alone", async () => {
  const page = await draw(Releases);
  const title = [...page.querySelectorAll("label")].find(
    (label) => label.textContent === "Title",
  );
  const field = document.getElementById(title?.htmlFor ?? "");
  const { by } = await rendersOf(() =>
    type(field as HTMLInputElement, "Another title"),
  );
  expect(by.get("Releases")).toBeGreaterThan(0);
  for (const part of ["ReleaseTable", "ReleaseRow", "Sidebar", "TopBar"])
    expect([part, by.get(part) ?? 0]).toEqual([part, 0]);
});

it("Releases and Tasks: a checked row draws no other row's contents", async () => {
  for (const [Demo, row, menu] of [
    [Releases, "ReleaseRow", "RowMenu"],
    [Tasks, "TaskRow", "RowMenu"],
  ] as const) {
    const page = await draw(Demo);
    const box = page.querySelector<HTMLElement>("tbody [role=checkbox]");
    const { by } = await rendersOf(() => act(async () => box?.click()));
    expect(box?.getAttribute("aria-checked")).toBe("true");
    expect(by.get(row) ?? 0).toBe(0);
    expect(by.get(menu) ?? 0).toBe(0);
  }
});

it("Tasks: a key in the search leaves the rows that stay alone", async () => {
  const page = await draw(Tasks);
  const rows = () => page.querySelectorAll("tbody tr[data-task]").length;
  const before = rows();
  const { by } = await rendersOf(() =>
    type(page.querySelector("input[aria-label='Search tasks']"), "e"),
  );
  expect(rows()).toBeGreaterThan(5);
  expect(before).toBeGreaterThan(5);
  expect(by.get("Tasks")).toBeGreaterThan(0);
  for (const part of ["TaskRow", "RowMenu"])
    expect([part, by.get(part) ?? 0]).toEqual([part, 0]);
});

it("Repository: a key in the filter leaves the open folder alone", async () => {
  const page = await draw(Repository);
  const { by } = await rendersOf(() =>
    type(page.querySelector("input[aria-label='Filter files']"), "fetch"),
  );
  expect(by.get("FileTree")).toBeGreaterThan(0);
  expect(by.get("Place") ?? 0).toBe(0);
  expect(by.get("Listing") ?? 0).toBe(0);
});

it("Binary inspector: a move of the caret leaves the file's Select alone", async () => {
  const page = await draw(BinaryInspector);
  const chunk = await vi.waitFor(() => {
    const found = page.querySelectorAll<HTMLElement>("nav [role=treeitem]")[1];
    if (found === undefined) throw new Error("no structure yet");
    return found;
  }, 10_000);
  const { by } = await rendersOf(() => act(async () => chunk.click()));
  expect(by.get("BinaryInspector")).toBeGreaterThan(0);
  expect(by.get("StructureList")).toBeGreaterThan(0);
  expect(by.get("FilePicker") ?? 0).toBe(0);
});

it("Gallery: a key in the filter draws no tile's demo again", async () => {
  const page = await draw(Gallery);
  const { by } = await rendersOf(() =>
    type(page.querySelector("input[aria-label='Filter components']"), "di"),
  );
  expect(by.get("TileFrame")).toBeGreaterThan(5);
  // Each tile's own component is named for what it shows.
  expect([...by.keys()].filter((name) => /^\w+Body$/.test(name))).toEqual([]);
});

it("Notes: a key in the editor draws the note's own row, and no file or code block", async () => {
  const page = await draw(Notes);
  const content = page.querySelector<HTMLElement>(".cm-content");
  if (content === null) throw new Error("no editor");
  const view = EditorView.findFromDOM(content);
  const { by } = await rendersOf(() =>
    act(async () => view?.dispatch({ changes: { from: 0, insert: "x" } })),
  );
  expect(by.get("Notes")).toBeGreaterThan(0);
  expect(by.get("NoteRow") ?? 0).toBeLessThanOrEqual(1);
  // The document is parsed anew, and asks for each of them again.
  expect(by.get("RegistryFence")).toBeGreaterThan(0);
  expect(by.get("Content") ?? 0).toBe(0);
});
