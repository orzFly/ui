// @vitest-environment happy-dom
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { EditorView } from "@codemirror/view";
import { PROFILE } from "@orz/fixtures/account.ts";
import { TASKS } from "@orz/fixtures/tasks.ts";
import {
  countByRole,
  NOW,
  PEOPLE,
  WORKSPACES,
  withoutTwoStep,
} from "@orz/fixtures/workspace.ts";
import { Toaster } from "@orz/ui/components/sonner";
import { formatTimestamp } from "@orz/ui/components/timestamp";
import type { Window as HappyWindow } from "happy-dom";
import { act, type ComponentType, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { toast } from "sonner";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import { Admin } from "../src/demos/admin/admin.tsx";
import { toCsv } from "../src/demos/admin/csv.ts";
import { LATENCY_MS as ADMIN_LATENCY_MS } from "../src/demos/admin/state.ts";
import { BinaryInspector } from "../src/demos/binary-inspector/binary-inspector.tsx";
import { ConfigEditor } from "../src/demos/config-editor/config-editor.tsx";
import { setLookParam } from "../src/demos/demo-page-state.ts";
import { Gallery } from "../src/demos/gallery/gallery.tsx";
import { Mail } from "../src/demos/mail/mail.tsx";
import { LATENCY_MS, PAGE_SIZE } from "../src/demos/mail/mailbox.ts";
import { tagsOf, titleOf } from "../src/demos/notes/notebook.ts";
import { Notes } from "../src/demos/notes/notes.tsx";
import { PullRequest } from "../src/demos/pull-request/pull-request.tsx";
import { COMMITS } from "../src/demos/pull-request/run.ts";
import {
  FIRST_OPEN,
  logOf,
  matchesQuery,
  patchOf,
  previousOf,
  RELEASES,
  STATUS_LABEL,
  type Status,
} from "../src/demos/releases/data.ts";
import type { Tab } from "../src/demos/releases/details.tsx";
import { KEYS } from "../src/demos/releases/keys.tsx";
import { Releases } from "../src/demos/releases/releases.tsx";
import { Repository } from "../src/demos/repository/repository.tsx";
import { Settings } from "../src/demos/settings/settings.tsx";
import { SignIn } from "../src/demos/sign-in/sign-in.tsx";
import { LATENCY_MS as TASKS_LATENCY_MS } from "../src/demos/tasks/board.ts";
import { Tasks } from "../src/demos/tasks/tasks.tsx";
import { hrefOf } from "../src/routes.ts";
import { setShortcutsEnabled } from "../src/shortcuts.ts";
import { until } from "./until.ts";

// The asciinema player needs canvas and WASM, which happy-dom has neither of;
// left loading, the recording draws its frame and nothing more.
vi.mock("../../../packages/ui-asciinema/src/load-player.ts", () => ({
  loadPlayer: () => new Promise(() => {}),
}));

/** Every page under content/demos/, by its file name, and the component it shows. */
const DEMOS: Record<string, ComponentType> = {
  admin: Admin,
  "binary-inspector": BinaryInspector,
  "config-editor": ConfigEditor,
  gallery: Gallery,
  mail: Mail,
  notes: Notes,
  "pull-request": PullRequest,
  releases: Releases,
  repository: Repository,
  settings: Settings,
  "sign-in": SignIn,
  tasks: Tasks,
};

const WIDTHS = { desktop: 1280, phone: 390 };

// No server answers a fixture's asset URL here; the file is read from disk instead.
const realFetch = globalThis.fetch;
vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (!url.includes("/attachment/")) return realFetch(input, init);
  const name = basename(new URL(url, "http://localhost/").pathname);
  return Promise.resolve(
    new Response(
      readFileSync(
        join(import.meta.dirname, "../../fixtures/src/attachment", name),
      ),
    ),
  );
});

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let unmount = () => {};
afterEach(() => unmount());

async function draw(Demo: ComponentType, width: number) {
  (window as unknown as HappyWindow).happyDOM.setViewport({
    width,
    height: 900,
  });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => root.render(<Demo />));
  unmount = () => {
    act(() => root.unmount());
    container.remove();
  };
  return container;
}

/** A toolbar filter's button, by its name (`Status`), its value after it. */
function filterButton(root: ParentNode, name: string) {
  return [
    ...root.querySelectorAll<HTMLElement>("button[data-slot=toolbar-menu]"),
  ].find(
    (each) =>
      each.querySelector("[data-slot=toolbar-label]")?.textContent === name,
  );
}

/** What `aria-labelledby` names an element: the texts of the elements it lists. */
function spokenName(element: Element | undefined) {
  return element
    ?.getAttribute("aria-labelledby")
    ?.split(" ")
    .map((id) => document.getElementById(id)?.textContent)
    .join(" ");
}

/**
 * The site mounts one Toaster for every page; a describe whose demo toasts mounts one here too,
 * afresh for each test. A Toaster takes in every toast not yet dismissed when it mounts, so the
 * toasts of earlier tests are dismissed first, and each test starts with none.
 */
function mountToaster() {
  let host: HTMLElement;
  let toaster: Root;
  beforeEach(async () => {
    toast.dismiss();
    host = document.createElement("div");
    document.body.append(host);
    toaster = createRoot(host);
    await act(async () => toaster.render(<Toaster />));
  });
  // A toast dismissed in the test, by its action or its close, is taken out a frame and a
  // 200 ms timer later; waited for, so no timer outlives the file's window and throws in React
  // once it is gone (UI-342).
  afterEach(async () => {
    vi.useRealTimers();
    await until(
      () =>
        host.querySelector("[data-sonner-toast][data-removed=true]") === null,
      "the toasts dismissed on their way out",
    );
    act(() => toaster.unmount());
    host.remove();
  });
}

/**
 * Waits for the toasts raised so far to be drawn. Sonner's Toaster takes a new toast in a
 * zero-delay timer, while an awaited `act` returns after one `setImmediate`, which Node runs
 * first unless its millisecond clock has ticked since the toast. Node runs timers of one delay
 * in the order they were set, so a zero-delay timer set now runs after sonner's.
 */
const toastsDrawn = () =>
  act(() => new Promise((resolve) => setTimeout(resolve)));

/**
 * Stops the clock a demo's replies and its long press wait on, for the rest of the test
 * (`mountToaster` starts it again), so the test says when each is due. On the real one a machine
 * can take longer over a click than the reply's 600 ms, and the reply is there before the test
 * has looked for "Loading…" (UI-554).
 */
const stopClock = () =>
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

/** Moves the stopped clock on, and draws what was due by then. */
const elapse = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

/** Opens a Radix menu from its trigger, as Enter does: a click alone does not. */
const openMenu = (trigger: Element | null | undefined) =>
  act(async () => {
    trigger?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
  });

/**
 * Shows each tab in turn, the way a reader would, and waits out what it loads. A disabled tab
 * takes no click, so it is passed over.
 */
async function visitTabs(container: HTMLElement) {
  const tabs = [
    ...container.querySelectorAll<HTMLElement>("[role=tab]"),
  ].filter((tab) => !tab.matches(":disabled, [aria-disabled=true]"));
  for (const tab of tabs) {
    await act(async () => {
      tab.dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true, button: 0 }),
      );
      tab.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      tab.click();
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(tab.getAttribute("aria-selected"), tab.textContent ?? "").toBe(
      "true",
    );
  }
  return tabs.length;
}

describe("demos", () => {
  it("has a component under test for every demo page", () => {
    const pages = readdirSync(join(import.meta.dirname, "../src/content/demos"))
      .filter((file) => file.endsWith(".mdx") && file !== "index.mdx")
      .map((file) => file.replace(/\.mdx$/, ""));
    expect(Object.keys(DEMOS).sort()).toEqual(pages.sort());
  });

  for (const [name, Demo] of Object.entries(DEMOS)) {
    for (const [label, width] of Object.entries(WIDTHS)) {
      it(`${name} renders every tab at a ${label} width`, async () => {
        const container = await draw(Demo, width);
        expect(container.textContent).not.toBe("");
        await visitTabs(container);
        // A demo sits inside the bare page's own <main>, and a main never nests.
        expect(container.querySelector("main, [role=main]")).toBeNull();
      });
    }
  }
});

describe("pull-request", () => {
  const click = (element: HTMLElement | null | undefined) =>
    act(async () => element?.click());
  const wait = () =>
    act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  const link = (root: ParentNode, name: string) =>
    [...root.querySelectorAll<HTMLElement>("a")].find(
      (each) => each.textContent === name,
    );
  const currentPage = (container: HTMLElement) =>
    container.querySelector(
      "nav[aria-label='Pull request'] [aria-current=page]",
    )?.textContent;
  afterEach(() => history.replaceState(null, "", "/demos/pull-request/"));

  it("opens on the conversation, and a check's Details opens its log", async () => {
    const container = await draw(PullRequest, WIDTHS.desktop);
    expect(currentPage(container)).toContain("Conversation");
    expect(container.textContent).toContain("Some checks were not successful");
    const details = container.querySelector<HTMLElement>(
      "[aria-label='Details for Build']",
    );
    expect(details?.getAttribute("href")).toBe("#pulls/checks/build");
    await click(details);
    await wait();
    expect(location.hash).toBe("#pulls/checks/build");
    expect(currentPage(container)).toContain("Checks");
    expect(
      container.querySelector("ul[aria-label=Jobs] [aria-current]")
        ?.textContent,
    ).toContain("Build");
    // The log's viewer, and its name with it, draws once its renderer has loaded.
    await until(
      () => container.textContent?.includes("build.log") ?? false,
      "the build job's log",
    );
  });

  // A job and a commit are places on a code host too: an address that names one, opened in a new
  // tab, opens on it, and picking another moves in place without an entry for Back to walk through.
  it("keeps the job and the commit picked in the address", async () => {
    history.replaceState(null, "", "/demos/pull-request/#pulls/checks/lint");
    const container = await draw(PullRequest, WIDTHS.desktop);
    const picked = (list: string) =>
      container.querySelector(`[aria-label=${list}] [aria-current]`)
        ?.textContent;
    expect(picked("Jobs")).toContain("Lint");
    const build = [
      ...container.querySelectorAll<HTMLElement>("ul[aria-label=Jobs] a"),
    ].find((each) => each.textContent?.startsWith("Build"));
    expect(build?.getAttribute("href")).toBe("#pulls/checks/build");
    const entries = history.length;
    await click(build);
    expect(location.hash).toBe("#pulls/checks/build");
    expect(picked("Jobs")).toContain("Build");
    expect(history.length).toBe(entries);

    unmount();
    const second = COMMITS[1]?.hash;
    history.replaceState(
      null,
      "",
      `/demos/pull-request/#pulls/commits/${second}`,
    );
    const commits = await draw(PullRequest, WIDTHS.desktop);
    expect(
      commits
        .querySelector("[aria-label=Commits] [aria-current]")
        ?.getAttribute("href"),
    ).toBe(`#pulls/commits/${second}`);
  });

  it("adds a posted comment to the timeline", async () => {
    const container = await draw(PullRequest, WIDTHS.desktop);
    const comments = () =>
      container.querySelectorAll("ol[aria-label=Timeline] [role=article]")
        .length;
    const before = comments();
    const form = container.querySelector<HTMLFormElement>(
      "form[aria-label=Comment]",
    );
    const editor = form?.querySelector<HTMLElement>(".cm-content");
    if (!form || !editor) throw new Error("no comment box");
    await act(async () => {
      editor.textContent = "Looks good once the test is green.";
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    await act(async () => form.requestSubmit());
    expect(comments()).toBe(before + 1);
    expect(container.textContent).toContain(
      "Looks good once the test is green.",
    );
  });

  it("quotes text selected in a comment into the reply", async () => {
    const container = await draw(PullRequest, WIDTHS.desktop);
    const body = container.querySelector(
      "ol[aria-label=Timeline] [role=article] p",
    )?.firstChild;
    if (!body?.textContent) throw new Error("no comment text");
    const words = body.textContent.slice(0, 12);
    await act(async () => {
      const range = document.createRange();
      range.setStart(body, 0);
      range.setEnd(body, 12);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    const quote = [...document.querySelectorAll<HTMLElement>("button")].find(
      (each) => each.textContent === "Quote reply",
    );
    await click(quote);
    expect(
      container.querySelector("form[aria-label=Comment] .cm-content")
        ?.textContent,
    ).toContain(`> ${words.trim()}`);
  });

  it("says which repository tabs are not in the demo, and leads back", async () => {
    const container = await draw(PullRequest, WIDTHS.phone);
    expect(link(container, "Issues4")?.getAttribute("href")).toBe("#issues");
    await click(link(container, "Issues4"));
    await wait();
    expect(location.hash).toBe("#issues");
    expect(container.textContent).toContain("Issues is not part of this demo");
    await click(link(container, "Open pull request #12"));
    await wait();
    expect(currentPage(container)).toContain("Conversation");
  });

  // Each is a page of the pull request, as on a code host: a link to a place of its own, which
  // a reader can open in a new tab or send to someone, and Back leaves.
  it("goes to each of its pages by a link to its own place", async () => {
    const container = await draw(PullRequest, WIDTHS.desktop);
    const nav = container.querySelector("nav[aria-label='Pull request']");
    if (!nav) throw new Error("no pull request nav");
    expect(container.querySelector("[role=tablist]")).toBeNull();
    const pages = [...nav.querySelectorAll<HTMLAnchorElement>("a[href]")];
    expect(pages.map((each) => each.getAttribute("href"))).toEqual([
      "#pulls",
      "#pulls/commits",
      "#pulls/checks",
      "#pulls/files",
    ]);
    for (const page of [...pages].reverse()) {
      await click(page);
      await wait();
      expect(location.hash).toBe(page.getAttribute("href"));
      expect(currentPage(container)).toBe(page.textContent);
    }
    expect(container.textContent).toContain("Some checks were not successful");
  });
});

describe("repository", () => {
  const wait = () =>
    act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  const row = (container: HTMLElement, name: string) =>
    [...container.querySelectorAll<HTMLElement>("[role=treeitem]")].find(
      (each) =>
        each.querySelector("[data-slot=tree-label]")?.textContent === name,
    );
  const rows = (container: HTMLElement) =>
    [
      ...container.querySelectorAll("[role=treeitem] [data-slot=tree-label]"),
    ].map((each) => each.textContent);
  const type = (input: HTMLInputElement | null, value: string) =>
    act(async () => {
      if (!input) throw new Error("no field");
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set?.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  afterEach(() => history.replaceState(null, "", "/demos/repository/"));

  it("opens a file from the tree at its own address", async () => {
    const container = await draw(Repository, WIDTHS.desktop);
    const readme = row(container, "README.md");
    expect(readme?.getAttribute("href")).toBe("#README.md");
    await act(async () => readme?.click());
    await wait();
    expect(location.hash).toBe("#README.md");
    expect(row(container, "README.md")?.getAttribute("aria-current")).toBe(
      "page",
    );
    expect(
      container.querySelector("nav[aria-label=Path] [aria-current]")
        ?.textContent,
    ).toBe("README.md");
    expect(container.textContent).toContain("A network error is retried once");
  });

  it("lists a folder, each entry a link", async () => {
    history.replaceState(null, "", "/demos/repository/#docs/");
    const container = await draw(Repository, WIDTHS.desktop);
    const listing = container.querySelector("ul[aria-label=docs]");
    const links = [...(listing?.querySelectorAll("a") ?? [])].map((a) =>
      a.getAttribute("href"),
    );
    expect(links).toContain("#docs/assets/");
    expect(links).toContain("#docs/old-guide.md");
  });

  it("filters the files and counts the matches", async () => {
    const container = await draw(Repository, WIDTHS.desktop);
    await type(
      container.querySelector("input[aria-label='Filter files']"),
      "retry",
    );
    expect(rows(container)).toEqual(["src", "retry.ts"]);
    expect(container.textContent).toContain("1 file matches");
    await type(
      container.querySelector("input[aria-label='Filter files']"),
      "zzz",
    );
    expect(container.textContent).toContain("No files match");
  });

  it("shows a changed file's diff under Changes", async () => {
    history.replaceState(null, "", "/demos/repository/#src/retry.ts");
    const container = await draw(Repository, WIDTHS.desktop);
    await wait();
    expect(container.textContent).toContain("Added");
    const changes = [
      ...container.querySelectorAll<HTMLElement>("button[aria-pressed]"),
    ].find((each) => each.textContent === "Changes");
    await act(async () => changes?.click());
    await wait();
    expect(changes?.getAttribute("aria-pressed")).toBe("true");
    expect(
      container.querySelector("[data-slot=pane] .lucide-file-diff"),
    ).not.toBeNull();
  });
});

describe("settings", () => {
  mountToaster();
  const section = (container: HTMLElement, name: string) =>
    [
      ...container.querySelectorAll<HTMLElement>("nav[aria-label=Settings] a"),
    ].find((link) => link.textContent === name);
  const click = (element: HTMLElement | null | undefined) =>
    act(async () => element?.click());
  const dialog = () => document.querySelector<HTMLElement>("[role=dialog]");
  const button = (root: ParentNode, name: string) =>
    [...root.querySelectorAll<HTMLElement>("button")].find(
      (each) => each.textContent === name,
    );
  afterEach(() => history.replaceState(null, "", "/demos/settings/"));
  const type = (input: HTMLInputElement, value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set?.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });

  it("visits every section at a desktop and a phone width", async () => {
    for (const width of Object.values(WIDTHS)) {
      const container = await draw(Settings, width);
      const names = [
        ...container.querySelectorAll("nav[aria-label=Settings] a"),
      ].map((each) => each.textContent ?? "");
      expect(names).toHaveLength(5);
      for (const name of names) {
        await click(section(container, name));
        expect(
          container.querySelector("#settings-section-title")?.textContent,
        ).toBe(name);
      }
      unmount();
      history.replaceState(null, "", "/demos/settings/");
    }
  });

  it("asks before leaving the profile with unsaved edits", async () => {
    const container = await draw(Settings, WIDTHS.desktop);
    await click(section(container, "Profile"));
    const name = container.querySelector<HTMLInputElement>("#settings-name");
    if (!name) throw new Error("no name field");
    await type(name, "alice2");

    await click(section(container, "Editor"));
    expect(dialog()?.textContent).toContain("Leave with unsaved changes?");
    await click(button(dialog() ?? document, "Keep editing"));
    expect(dialog()).toBeNull();
    expect(
      container.querySelector<HTMLInputElement>("#settings-name")?.value,
    ).toBe("alice2");

    await click(section(container, "Editor"));
    await click(button(dialog() ?? document, "Discard and leave"));
    expect(
      container.querySelector("#settings-section-title")?.textContent,
    ).toBe("Editor");
    await click(section(container, "Profile"));
    expect(
      container.querySelector<HTMLInputElement>("#settings-name")?.value,
    ).toBe("alice");
  });

  it("keeps the section in the hash, and the phone's Back pops it", async () => {
    const container = await draw(Settings, WIDTHS.phone);
    const profile = section(container, "Profile");
    expect(profile?.getAttribute("href")).toBe("#profile");
    await click(profile);
    expect(location.hash).toBe("#profile");
    await click(section(container, "Access tokens"));
    expect(location.hash).toBe("#tokens");
    const back = [...container.querySelectorAll<HTMLElement>("a")].find(
      (each) => each.textContent === "Settings",
    );
    await act(async () => {
      back?.click();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(location.hash).toBe("");
  });

  it("marks the section on screen, and none on a phone's list", async () => {
    const marked = (container: HTMLElement) =>
      container.querySelector("nav[aria-label=Settings] [aria-current]");
    let container = await draw(Settings, WIDTHS.phone);
    expect(marked(container)).toBeNull();
    await click(section(container, "Notifications"));
    expect(
      section(container, "Notifications")?.getAttribute("aria-current"),
    ).toBe("page");
    const back = [...container.querySelectorAll<HTMLElement>("a")].find(
      (each) => each.textContent === "Settings",
    );
    await act(async () => {
      back?.click();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(location.hash).toBe("");
    expect(marked(container)).toBeNull();
    unmount();
    history.replaceState(null, "", "/demos/settings/");

    container = await draw(Settings, WIDTHS.desktop);
    expect(section(container, "Editor")?.getAttribute("aria-current")).toBe(
      "page",
    );
  });

  it("leaves a saved profile without asking", async () => {
    const container = await draw(Settings, WIDTHS.desktop);
    await click(section(container, "Profile"));
    const name = container.querySelector<HTMLInputElement>("#settings-name");
    if (!name) throw new Error("no name field");
    await type(name, "alice2");
    await click(button(container, "Save profile"));
    await click(section(container, "Editor"));
    expect(dialog()).toBeNull();
    expect(
      container.querySelector("#settings-section-title")?.textContent,
    ).toBe("Editor");
  });

  it("discards profile edits at once, and Undo brings them back", async () => {
    const container = await draw(Settings, WIDTHS.desktop);
    await click(section(container, "Profile"));
    const name = () =>
      container.querySelector<HTMLInputElement>("#settings-name");
    const field = name();
    if (!field) throw new Error("no name field");
    await type(field, "alice2");
    await click(button(container, "Discard changes"));
    expect(dialog()).toBeNull();
    expect(name()?.value).toBe("alice");
    await toastsDrawn();
    expect(document.body.textContent).toContain("Changes discarded");
    await click(button(document, "Undo"));
    expect(name()?.value).toBe("alice2");
  });

  it("revokes a token only once the confirmation is accepted", async () => {
    const container = await draw(Settings, WIDTHS.desktop);
    await click(section(container, "Access tokens"));
    const revoke = () =>
      container.querySelector<HTMLElement>("[aria-label='Revoke ci-runner']");
    await click(revoke());
    expect(dialog()?.textContent).toContain("Revoke the token for ci-runner?");
    await click(button(dialog() ?? document, "Cancel"));
    expect(revoke()).not.toBeNull();
    await click(revoke());
    await click(button(dialog() ?? document, "Revoke"));
    expect(revoke()).toBeNull();
  });
});

describe("mail", () => {
  mountToaster();
  afterEach(() => {
    history.replaceState(null, "", "/demos/mail/");
    localStorage.clear();
  });

  const rows = (container: HTMLElement) => [
    ...container.querySelectorAll<HTMLAnchorElement>("[data-thread] a"),
  ];
  const subjects = (container: HTMLElement) =>
    rows(container).map(
      (row) => row.querySelector("[data-subject]")?.textContent,
    );
  /** Each row's box: a row holds one for the column and one for the whole page, and draws one. */
  const boxes = (container: HTMLElement) =>
    [...container.querySelectorAll("[data-thread]")].map((row) =>
      row.querySelector("[role=checkbox]"),
    );
  const wait = (ms: number) =>
    act(() => new Promise((resolve) => setTimeout(resolve, ms)));
  const click = (element: Element | null | undefined) =>
    act(async () => (element as HTMLElement | null)?.click());
  const labelled = (root: ParentNode, label: string) =>
    root.querySelector<HTMLElement>(`[aria-label='${label}']`);
  const press = (key: string) =>
    act(async () => {
      (document.activeElement ?? document.body).dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true }),
      );
    });
  const type = (input: HTMLInputElement | null, value: string) =>
    act(async () => {
      if (!input) throw new Error("no field");
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set?.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });

  async function searchFor(container: HTMLElement, query: string) {
    const input = container.querySelector<HTMLInputElement>(
      "input[aria-label='Search mail']",
    );
    await type(input, query);
    await act(async () =>
      input?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      ),
    );
  }

  /** Clicks a place in the wide screen's sidebar. */
  const showPlace = (container: HTMLElement, title: string) =>
    click(
      [
        ...container.querySelectorAll(
          "aside[data-width=wide] nav[aria-label=Folders] a",
        ),
      ].find((link) => link.textContent?.startsWith(title)),
    );

  const undo = () =>
    click(
      [...document.querySelectorAll("button")].findLast(
        (button) => button.textContent === "Undo",
      ),
    );

  it("lists a page of the inbox, and the next one after a round trip", async () => {
    const container = await draw(Mail, WIDTHS.desktop);
    expect(rows(container)).toHaveLength(PAGE_SIZE);
    // A draft and a message nobody answered are filed elsewhere.
    expect(subjects(container)).not.toContain("Notes for the retry write-up");
    expect(subjects(container)).not.toContain(
      "Agenda for Thursday's design review",
    );
    const more = [...container.querySelectorAll("button")].find(
      (button) => button.textContent === "Load more",
    );
    stopClock();
    await act(async () => more?.click());
    await elapse(LATENCY_MS - 1);
    expect(container.textContent).toContain("Loading…");
    expect(rows(container)).toHaveLength(PAGE_SIZE);
    await elapse(1);
    expect(container.textContent).not.toContain("Loading…");
    expect(rows(container)).toHaveLength(PAGE_SIZE * 2);
  });

  it("files the conversations by the day their last message came, a group for each", async () => {
    const container = await draw(Mail, WIDTHS.desktop);
    const days = [...container.querySelectorAll("section > h3")].map(
      (heading) => {
        const list = heading.nextElementSibling;
        expect(list?.getAttribute("aria-labelledby")).toBe(
          heading.querySelector("time")?.id,
        );
        return {
          heading: heading.textContent,
          said: [...(list?.querySelectorAll("time") ?? [])].map((time) =>
            formatTimestamp(time.dateTime, "date"),
          ),
        };
      },
    );
    expect(days.length).toBeGreaterThan(1);
    expect(days.flatMap(({ said }) => said)).toHaveLength(PAGE_SIZE);
    for (const { heading, said } of days) {
      expect(new Set(said).size).toBe(1);
      expect(heading).toBe(`${said[0]}${said.length}`);
    }
    expect(new Set(days.map(({ said }) => said[0])).size).toBe(days.length);
  });

  it("closes Labels, which keeps the label on screen marked current inside", async () => {
    const container = await draw(Mail, WIDTHS.desktop);
    const sidebar = container.querySelector<HTMLElement>(
      "aside[data-width=wide]",
    );
    const labels = [...(sidebar?.querySelectorAll("button") ?? [])].find(
      (button) => button.textContent === "Labels",
    );
    expect(labels?.getAttribute("aria-expanded")).toBe("true");
    await showPlace(container, "design");
    await click(labels);
    expect(labels?.getAttribute("aria-expanded")).toBe("false");
    const content = document.getElementById(
      labels?.getAttribute("aria-controls") ?? "",
    );
    expect(content?.hidden).toBe(true);
    const design = [...(content?.querySelectorAll("a") ?? [])].find(
      (link) => link.textContent === "design",
    );
    expect(design?.getAttribute("aria-current")).toBe("page");
    expect(
      labels?.closest<HTMLElement>("[data-slot=nav-list-group]")?.dataset.state,
    ).toBe("closed");
  });

  it("filters by the query, and says so when nothing matches", async () => {
    const container = await draw(Mail, WIDTHS.desktop);
    await searchFor(container, "is:starred label:design");
    expect(new URLSearchParams(location.search).get("q")).toBe(
      "is:starred label:design",
    );
    expect(subjects(container)).toEqual([
      "Touch sizes for the toolbar icons",
      "Contrast audit results",
    ]);
    await searchFor(container, "nothing-has-this-word");
    expect(rows(container)).toHaveLength(0);
    expect(container.textContent).toContain("No conversations match");
  });

  it("shows each folder as its search, and Back returns to the last", async () => {
    const container = await draw(Mail, WIDTHS.desktop);
    await showPlace(container, "Sent");
    expect(new URLSearchParams(location.search).get("q")).toBe("in:sent");
    expect(
      container.querySelector<HTMLInputElement>(
        "input[aria-label='Search mail']",
      )?.value,
    ).toBe("in:sent");
    expect(subjects(container)).toContain(
      "Agenda for Thursday's design review",
    );

    await showPlace(container, "Drafts");
    expect(subjects(container)).toEqual(["Notes for the retry write-up"]);

    await act(async () => history.back());
    await wait(50);
    expect(new URLSearchParams(location.search).get("q")).toBe("in:sent");
    expect(subjects(container)).toContain(
      "Agenda for Thursday's design review",
    );
  });

  it("opens a thread in the URL, marks it read, and goes back to the list", async () => {
    const container = await draw(Mail, WIDTHS.phone);
    const list = container.querySelector("section[aria-label='Mail list']");
    const row = rows(container)[0];
    expect(row?.textContent).toContain("Unread");
    await click(row);
    expect(location.search).toBe("?thread=touch-sizes");
    expect(container.querySelector("#inbox-subject")?.textContent).toBe(
      "Touch sizes for the toolbar icons",
    );
    // On a phone the thread takes the list's place.
    expect(list?.className).toContain("max-md:hidden");
    expect(rows(container)[0]?.textContent).not.toContain("Unread");
    expect(container.querySelector("form[aria-label=Reply]")).not.toBeNull();

    await click(labelled(container, "Back to inbox"));
    await wait(50);
    expect(location.search).toBe("");
    expect(container.querySelector("#inbox-subject")).toBeNull();
    expect(list?.className).not.toContain("max-md:hidden");
  });

  it("gives the list the whole page until a thread is open, and a column beside one", async () => {
    const container = await draw(Mail, WIDTHS.desktop);
    const list = container.querySelector("section[aria-label='Mail list']");
    expect(container.querySelector("article")).toBeNull();
    expect(list?.className).not.toContain("md:w-");
    await click(rows(container)[0]);
    expect(container.querySelector("article")).not.toBeNull();
    expect(list?.className).toContain("md:w-(--mail-column)");
    expect(rows(container)).toHaveLength(PAGE_SIZE);
    labelled(container, "Back to inbox")?.focus();
    await press("u");
    await wait(50);
    expect(container.querySelector("article")).toBeNull();
    expect(list?.className).not.toContain("md:w-");
    // Back went with the pane: the row of what was read has the focus.
    expect(document.activeElement).toBe(rows(container)[0]);
  });

  it("puts a label on the open thread from the menu after its labels", async () => {
    const container = await draw(Mail, WIDTHS.desktop);
    await click(rows(container)[0]);
    const thread = container.querySelector("article") as HTMLElement;
    const labels = labelled(thread, "Labels");
    expect(labels?.parentElement?.textContent).toBe("designreview");
    await act(async () =>
      labels?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      ),
    );
    await click(
      [...document.querySelectorAll("[role=menuitemcheckbox]")].find(
        (item) => item.textContent === "docs",
      ),
    );
    expect(rows(container)[0]?.textContent).toContain("docs");
    // Its button stays where it is under the open menu, and the label joins once that closes.
    expect(labels?.parentElement?.textContent).toBe("designreview");
    await act(async () =>
      document.activeElement?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      ),
    );
    expect(labels?.parentElement?.textContent).toBe("designreviewdocs");
  });

  it("archives the open thread, and Undo puts it back", async () => {
    const container = await draw(Mail, WIDTHS.desktop);
    await click(rows(container)[0]);
    await click(
      labelled(container.querySelector("article") ?? container, "Archive"),
    );
    await wait(50);
    expect(container.querySelector("#inbox-subject")).toBeNull();
    expect(subjects(container)).not.toContain(
      "Touch sizes for the toolbar icons",
    );
    // Its pane went with it: the row now in its place has the focus.
    expect(document.activeElement).toBe(rows(container)[0]);
    expect(document.body.textContent).toContain("Conversation archived");
    await undo();
    expect(subjects(container)[0]).toBe("Touch sizes for the toolbar icons");

    await showPlace(container, "Archive");
    expect(subjects(container)).not.toContain(
      "Touch sizes for the toolbar icons",
    );
  });

  it("selects with a long press on a touch screen, then with a tap", async () => {
    const container = await draw(Mail, WIDTHS.phone);
    const touch = (row: Element | undefined, type: string) =>
      row?.dispatchEvent(
        new PointerEvent(type, { bubbles: true, pointerType: "touch" }),
      );
    const [first, second] = rows(container);
    stopClock();
    await act(async () => touch(first, "pointerdown"));
    await elapse(500);
    await act(async () => touch(first, "pointerup"));
    await click(first);
    expect(container.textContent).toContain("1 selected");
    expect(location.search).toBe("");

    await act(async () => touch(second, "pointerdown"));
    await act(async () => touch(second, "pointerup"));
    await click(second);
    expect(container.textContent).toContain("2 selected");
    expect(location.search).toBe("");
  });

  // Chrome blocks a buzz before the reader has tapped anything on the page, and logs that it did: a
  // finger held down is no tap until it lifts (UI-604).
  it.each([
    ["buzzes as a long press selects", true, [10]],
    [
      "does not on the page's first press, which selects all the same",
      false,
      [],
    ],
  ])("%s", async (_, hasBeenActive, buzzed) => {
    const own = navigator;
    onTestFinished(() => void vi.stubGlobal("navigator", own));
    const vibrate = vi.fn();
    vi.stubGlobal(
      "navigator",
      new Proxy(navigator, {
        get: (target, key) =>
          key === "vibrate"
            ? vibrate
            : key === "userActivation"
              ? { hasBeenActive }
              : Reflect.get(target, key, target),
      }),
    );
    const container = await draw(Mail, WIDTHS.phone);
    stopClock();
    await act(async () =>
      rows(container)[0]?.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          pointerType: "touch",
        }),
      ),
    );
    await elapse(500);
    expect(container.textContent).toContain("1 selected");
    expect(vibrate.mock.calls.flat()).toEqual(buzzed);
  });

  it("acts on the selected threads at once", async () => {
    const container = await draw(Mail, WIDTHS.desktop);
    await click(boxes(container)[1]);
    await click(boxes(container)[2]);
    expect(container.textContent).toContain("2 selected");
    await click(labelled(container, "Delete"));
    expect(document.body.textContent).toContain(
      "2 conversations moved to Trash",
    );
    expect(rows(container)).toHaveLength(PAGE_SIZE - 2);
    await showPlace(container, "Trash");
    expect(subjects(container)).toEqual(
      expect.arrayContaining([
        "Release 0.9.0: changelog draft",
        "Flaky test: retry-once times out on the slow runner",
      ]),
    );
  });

  it("keeps a closed message as a draft, and files a sent one under Sent", async () => {
    const container = await draw(Mail, WIDTHS.desktop);
    await click(
      [...container.querySelectorAll("button")].find(
        (button) => button.textContent === "Compose",
      ),
    );
    await type(
      container.querySelector<HTMLInputElement>("#compose-subject"),
      "Lunch on Friday",
    );
    const sendButton = () =>
      container.querySelector(
        "form[aria-label='New message'] button[type=submit]",
      );
    // Without a recipient it says so, and sends nothing.
    await click(sendButton());
    expect(container.textContent).toContain("Add at least one recipient.");

    await click(labelled(container, "Close and keep as a draft"));
    expect(container.querySelector("#compose-subject")).toBeNull();
    await toastsDrawn();
    expect(document.body.textContent).toContain("Saved to Drafts");
    await showPlace(container, "Drafts");
    expect(subjects(container)).toContain("Lunch on Friday");

    await click(rows(container)[0]);
    expect(
      container.querySelector<HTMLInputElement>("#compose-subject")?.value,
    ).toBe("Lunch on Friday");
    await type(
      container.querySelector<HTMLInputElement>("#compose-to"),
      "alice",
    );
    await click(sendButton());
    await toastsDrawn();
    expect(document.body.textContent).toContain("Message sent");
    expect(subjects(container)).not.toContain("Lunch on Friday");
    await showPlace(container, "Sent");
    expect(subjects(container)[0]).toBe("Lunch on Friday");
  });

  it("deletes from the Trash for good only once that is confirmed", async () => {
    const container = await draw(Mail, WIDTHS.desktop);
    const subject = "Touch sizes for the toolbar icons";
    const box = () =>
      rows(container)
        .find((row) => row.textContent?.includes(subject))
        ?.closest("li")
        ?.querySelector("[role=checkbox]");
    await click(box());
    await click(labelled(container, "Delete"));
    await showPlace(container, "Trash");
    expect(subjects(container)).toContain(subject);

    const forever = () =>
      [...container.querySelectorAll("button")].find(
        (button) => button.textContent === "Delete forever…",
      );
    const dialog = () => document.querySelector<HTMLElement>("[role=dialog]");
    const answer = (name: string) =>
      click(
        [...(dialog() ?? document).querySelectorAll("button")].find(
          (button) => button.textContent === name,
        ),
      );
    await click(box());
    await click(forever());
    expect(dialog()?.textContent).toContain(`Delete “${subject}” forever?`);
    await answer("Cancel");
    expect(subjects(container)).toContain(subject);

    const at = subjects(container).indexOf(subject);
    await click(forever());
    await answer("Delete forever");
    expect(subjects(container)).not.toContain(subject);
    await toastsDrawn();
    expect(document.body.textContent).toContain("Conversation deleted forever");
    // Its opener went with the selection: the row now in its place has the focus.
    const left = rows(container);
    expect(document.activeElement).toBe(left[Math.min(at, left.length - 1)]);
  });

  it("says a failed refresh above the list it keeps, and Retry checks again", async () => {
    const container = await draw(Mail, WIDTHS.desktop);
    const before = subjects(container);
    stopClock();
    await click(labelled(container, "Refresh"));
    await elapse(LATENCY_MS);
    expect(container.textContent).toContain(
      "Couldn't refresh the mail — showing saved data.",
    );
    expect(subjects(container)).toEqual(before);
    await click(
      [...container.querySelectorAll("button")].find(
        (button) => button.textContent === "Retry",
      ),
    );
    await elapse(LATENCY_MS);
    expect(container.textContent).not.toContain("Couldn't refresh");
  });

  it("walks and archives with single keys, and binds none once they are off", async () => {
    const container = await draw(Mail, WIDTHS.desktop);
    await press("j");
    expect(document.activeElement).toBe(rows(container)[0]);
    await press("j");
    expect(document.activeElement).toBe(rows(container)[1]);
    const after = subjects(container)[2];
    await press("e");
    expect(subjects(container)).not.toContain("Release 0.9.0: changelog draft");
    // The row now in its place takes the focus, so the next E archives it.
    expect(document.activeElement).toBe(rows(container)[1]);
    expect(subjects(container)[1]).toBe(after);
    await press("e");
    expect(subjects(container)).not.toContain(after);

    await press("?");
    expect(document.querySelector("[role=dialog]")?.textContent).toContain(
      "Keyboard shortcuts",
    );
    await click(document.querySelector("#mail-character-keys"));
    await click(
      [...document.querySelectorAll("[role=dialog] button")].find(
        (button) => button.getAttribute("aria-label") === "Close",
      ),
    );
    const before = subjects(container);
    rows(container)[0]?.focus();
    await press("e");
    expect(subjects(container)).toEqual(before);
  });
});

describe("notes", () => {
  mountToaster();
  const rows = (container: HTMLElement) =>
    [
      ...container.querySelectorAll<HTMLAnchorElement>(
        "nav[aria-label=Notebook] li a",
      ),
    ].map((row) => row.querySelector("span")?.textContent);
  const button = (container: HTMLElement, name: string) =>
    [...container.querySelectorAll<HTMLButtonElement>("button")].find(
      (each) => each.textContent === name,
    );
  const note = (container: HTMLElement, title: string) =>
    [
      ...container.querySelectorAll<HTMLAnchorElement>(
        "nav[aria-label=Notebook] li a",
      ),
    ].find((row) => row.querySelector("span")?.textContent === title);
  const click = (element: HTMLElement | null | undefined) =>
    act(async () => {
      if (!element) throw new Error("nothing to click");
      element.click();
    });
  const settle = () =>
    act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  afterEach(() => history.replaceState(null, "", "/demos/notes/"));

  it("titles a note by its first heading, and tags it by its #words outside code", () => {
    const body = [
      "Intro line",
      "## Plan #not-a-title",
      "Talks about #ci and #Design, see [x](page#anchor).",
      "`#inline` and",
      "```",
      "#fenced",
      "```",
    ].join("\n");
    expect(titleOf(body)).toBe("Plan #not-a-title");
    expect(titleOf("\n  First words\n")).toBe("First words");
    expect(titleOf("")).toBe("Untitled");
    expect(titleOf("```mermaid\n# not a title\n```\nAfter")).toBe("After");
    expect(tagsOf(body)).toEqual(["not-a-title", "ci", "design"]);
  });

  it("narrows the list by tag and by words, and clears both at once", async () => {
    const container = await draw(Notes, WIDTHS.desktop);
    expect(rows(container)).toHaveLength(7);
    await click(button(container, "#ci3"));
    expect(rows(container)).toEqual(["Job states", "Oct 28", "Oct 24"]);

    const filter = container.querySelector<HTMLInputElement>(
      "input[aria-label='Filter notes']",
    );
    if (!filter) throw new Error("no filter");
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set?.call(filter, "nothing-has-this-word");
      filter.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(container.textContent).toContain("No notes match");
    await click(button(container, "Clear filter"));
    expect(rows(container)).toHaveLength(7);
  });

  it("draws a mermaid fence in the preview as a diagram", async () => {
    const container = await draw(Notes, WIDTHS.desktop);
    await settle();
    const preview = container.querySelector("section[aria-label=Preview]");
    expect(container.querySelector("#note-title")?.textContent).toBe(
      "Retry design",
    );
    expect(preview?.querySelector("svg.pele")).not.toBeNull();
    expect(preview?.querySelector("table")).not.toBeNull();
  });

  it("starts a new note in the editor, in the open note's folder", async () => {
    const container = await draw(Notes, WIDTHS.desktop);
    await click(note(container, "Job states"));
    expect(container.querySelector("#note-title")?.textContent).toBe(
      "Job states",
    );
    await click(button(container, "#ci3"));
    await click(button(container, "New note"));
    expect(container.querySelector("#note-title")?.textContent).toBe(
      "Untitled",
    );
    // The filter is cleared, so the new note can be seen in the list.
    expect(rows(container)).toHaveLength(8);
    const projects = container.querySelector(
      "#notes-folder-Projects",
    )?.parentElement;
    expect(projects?.textContent).toContain("Untitled");
    expect(
      container.querySelector("section[aria-label=Markdown] .cm-editor"),
    ).not.toBeNull();
  });

  it("deletes a note at once, and Undo puts it back where it was", async () => {
    const container = await draw(Notes, WIDTHS.desktop);
    await click(note(container, "Job states"));
    await openMenu(
      container.querySelector("article [aria-label='More actions']"),
    );
    await click(
      [...document.querySelectorAll<HTMLElement>("[role=menuitem]")].find(
        (item) => item.textContent === "Delete note",
      ),
    );
    expect(rows(container)).not.toContain("Job states");
    await toastsDrawn();
    expect(document.body.textContent).toContain("Deleted “Job states”");
    await click(button(document.body, "Undo"));
    expect(rows(container)).toContain("Job states");
    expect(container.querySelector("#note-title")?.textContent).toBe(
      "Job states",
    );
  });

  it("on a phone, opens a note to read it, and writes only when asked", async () => {
    const container = await draw(Notes, WIDTHS.phone);
    const list = container.querySelector("nav[aria-label=Notebook]");
    const editor = () =>
      container.querySelector("section[aria-label=Markdown]")?.className;
    await click(note(container, "Sync, Oct 27"));
    expect(list?.className).toContain("max-md:hidden");
    expect(editor()).toContain("max-lg:hidden");

    const edit = container.querySelector<HTMLElement>(
      "fieldset[aria-label=View].lg\\:hidden button",
    );
    expect(edit?.textContent).toBe("Edit");
    await click(edit);
    expect(editor()).not.toContain("max-lg:hidden");

    await click(
      container.querySelector<HTMLElement>("a[aria-label='Back to notes']"),
    );
    await settle();
    expect(list?.className).not.toContain("max-md:hidden");
  });

  it("keeps the open note in the hash, so Back returns to the list", async () => {
    const container = await draw(Notes, WIDTHS.phone);
    const list = container.querySelector("nav[aria-label=Notebook]");
    const row = note(container, "Job states");
    expect(row?.getAttribute("href")).toBe("#job-states");
    await click(row);
    expect(location.hash).toBe("#job-states");
    expect(list?.className).toContain("max-md:hidden");
    expect(container.querySelector("#note-title")?.textContent).toBe(
      "Job states",
    );

    await act(async () => history.back());
    await settle();
    expect(location.hash).toBe("");
    expect(list?.className).not.toContain("max-md:hidden");
    expect(note(container, "Job states")?.getAttribute("aria-current")).toBe(
      "true",
    );
  });

  // Beside the list a note covers nothing: an entry pushed for it would make Back drop the hash
  // and leave the same note on screen, so Back leaves the demo instead.
  it("adds no entry for a note on a wide screen, so Back leaves the demo", async () => {
    history.replaceState(null, "", "/demos/");
    history.pushState(null, "", "/demos/notes/");
    const container = await draw(Notes, WIDTHS.desktop);
    const entries = history.length;
    await click(note(container, "Job states"));
    await click(note(container, "Oct 24"));
    expect(location.hash).toBe("#oct-24");
    expect(history.length).toBe(entries);

    await act(async () => history.back());
    await settle();
    expect(location.pathname).toBe("/demos/");
  });

  it("opens the note its address names, and the first where it names none", async () => {
    history.replaceState(null, "", "/demos/notes/#oct-24");
    const container = await draw(Notes, WIDTHS.desktop);
    expect(container.querySelector("#note-title")?.textContent).toBe("Oct 24");
    unmount();
    history.replaceState(null, "", "/demos/notes/#new-1");
    const fresh = await draw(Notes, WIDTHS.desktop);
    expect(fresh.querySelector("#note-title")?.textContent).toBe(
      "Retry design",
    );
  });
});

describe("binary-inspector", () => {
  const wait = (ms = 50) =>
    act(() => new Promise((resolve) => setTimeout(resolve, ms)));
  const click = (element: Element | null | undefined) =>
    act(async () => {
      if (!element) throw new Error("nothing to click");
      (element as HTMLElement).click();
    });
  const region = (container: HTMLElement, label: string) =>
    [
      ...container.querySelectorAll<HTMLElement>(
        "nav[aria-label=Structure] button",
      ),
    ].find((button) => button.firstElementChild?.textContent === label);
  const button = (root: ParentNode, name: string) =>
    [...root.querySelectorAll<HTMLElement>("button")].find(
      (each) => each.textContent === name,
    );
  const dialog = () => document.querySelector<HTMLElement>("[role=dialog]");
  const status = (container: HTMLElement) =>
    container.querySelector("footer [data-slot=toolbar-item-text]")
      ?.textContent;
  const inspector = (container: HTMLElement) =>
    container.querySelector("aside[aria-label=Inspector]")?.textContent;

  async function open(width = WIDTHS.desktop) {
    const container = await draw(BinaryInspector, width);
    // The sample is fetched, and its structure read, after the first render.
    await until(
      () =>
        container.querySelector("nav[aria-label=Structure] [role=tree]") !==
        null,
      "the sample's structure",
    );
    return container;
  }

  async function type(container: HTMLElement, key: string) {
    const editor = container.querySelector<HTMLElement>(
      "[aria-label='Bytes of gradient.png']",
    );
    if (!editor) throw new Error("no editor");
    await act(async () => {
      editor.focus();
      editor.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true }),
      );
    });
  }

  it("lists the sample's chunks, and selects the bytes of the one clicked", async () => {
    const container = await open();
    expect(
      container
        .querySelector("nav[aria-label=Structure] [role=tree]")
        ?.getAttribute("aria-label"),
    ).toBe("PNG image");
    expect(region(container, "Width")).toBeUndefined();

    await click(region(container, "IHDR"));
    expect(region(container, "IHDR")?.getAttribute("aria-current")).toBe(
      "location",
    );
    // The chunk opens to its fields while the selection is inside it.
    expect(region(container, "Width")).not.toBeUndefined();
    expect(inspector(container)).toContain("Offset 0x8 · 25 bytes");
    // A PNG writes its numbers big-endian, and the inspector reads them so.
    expect(
      container
        .querySelector("aside[aria-label=Inspector] [role=switch]")
        ?.getAttribute("aria-checked"),
    ).toBe("false");

    await click(region(container, "Width"));
    expect(inspector(container)).toContain("Offset 0x10 · 4 bytes");
    expect(inspector(container)).toContain("320");
    // The chunk stays open around the field now current.
    expect(region(container, "IHDR")?.getAttribute("aria-expanded")).toBe(
      "true",
    );
  });

  it("counts an edit, and reverts it only once that is confirmed", async () => {
    const container = await open();
    expect(status(container)).toBe("Unmodified");
    await click(region(container, "Signature"));
    await type(container, "f");
    expect(status(container)).toBe("Modified · 1 byte written");

    await click(button(container, "Revert…"));
    expect(dialog()?.textContent).toContain("Revert gradient.png?");
    await click(button(dialog() ?? document, "Cancel"));
    expect(status(container)).toBe("Modified · 1 byte written");

    await click(button(container, "Revert…"));
    await click(button(dialog() ?? document, "Revert"));
    expect(status(container)).toBe("Unmodified");
  });

  it("asks before another file replaces unsaved edits", async () => {
    const container = await open();
    await click(region(container, "Signature"));
    await type(container, "0");
    const input = container.querySelector<HTMLInputElement>("input[type=file]");
    if (!input) throw new Error("no file input");
    const choose = (file: File) =>
      act(async () => {
        Object.defineProperty(input, "files", {
          value: [file],
          configurable: true,
        });
        input.dispatchEvent(new Event("change", { bubbles: true }));
      });

    await choose(new File(["plain text"], "notes.txt"));
    expect(dialog()?.textContent).toContain("Leave with unsaved changes?");
    await click(button(dialog() ?? document, "Keep editing"));
    expect(
      container.querySelector("[aria-label='Bytes of gradient.png']"),
    ).not.toBeNull();

    await choose(new File(["plain text"], "notes.txt"));
    await click(button(dialog() ?? document, "Discard and leave"));
    await wait();
    expect(
      container.querySelector("[aria-label='Bytes of notes.txt']"),
    ).not.toBeNull();
    expect(container.textContent).toContain("Not a PNG or a ZIP");
    expect(status(container)).toBe("Unmodified");
  });

  it("on a phone, picks a region from a Select and reads it in a sheet", async () => {
    const container = await open(WIDTHS.phone);
    expect(
      container.querySelector("[aria-label='PNG image structure']"),
    ).not.toBeNull();
    await click(container.querySelector("button[aria-label=Inspector]"));
    expect(dialog()?.textContent).toContain("Little endian");
  });
});

describe("tasks", () => {
  mountToaster();
  afterEach(() => history.replaceState(null, "", "/demos/tasks/"));

  /** The task keys on screen, in order. */
  const keys = (container: HTMLElement) =>
    [...container.querySelectorAll<HTMLElement>("tr[data-task]")].map(
      (row) => `T-${row.dataset.task}`,
    );
  const row = (container: HTMLElement, key: string) =>
    container.querySelector<HTMLElement>(`tr[data-task='${key.slice(2)}']`);
  const wait = (ms: number) =>
    act(() => new Promise((resolve) => setTimeout(resolve, ms)));
  const click = (element: Element | null | undefined) =>
    act(async () => (element as HTMLElement | null)?.click());
  const button = (root: ParentNode, name: string) =>
    [...root.querySelectorAll<HTMLElement>("button")].find(
      (each) => each.textContent === name,
    );
  const dialog = () => document.querySelector<HTMLElement>("[role=dialog]");
  const select = (container: HTMLElement, key: string) =>
    click(row(container, key)?.querySelector("[role=checkbox]"));
  const type = (input: HTMLInputElement | null, value: string) =>
    act(async () => {
      if (!input) throw new Error("no field");
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set?.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  /** Opens a toolbar filter and picks a row of its menu. */
  async function pick(container: HTMLElement, name: string, option: string) {
    await click(filterButton(container, name));
    const choice = [...document.querySelectorAll("[role=option]")].find(
      (each) => each.textContent === option,
    );
    if (!choice) throw new Error(`no ${option} in ${name}`);
    await click(choice);
  }

  it("lists a page of open tasks, newest first, and the next after a round trip", async () => {
    const container = await draw(Tasks, WIDTHS.desktop);
    const first = keys(container);
    expect(first).toHaveLength(20);
    expect(first[0]).toBe("T-60");
    expect(container.textContent).toContain("20 of");
    stopClock();
    await click(button(container, "Load more"));
    await elapse(TASKS_LATENCY_MS - 1);
    expect(container.textContent).toContain("Loading…");
    expect(keys(container)).toEqual(first);
    await elapse(1);
    expect(container.textContent).not.toContain("Loading…");
    expect(keys(container).length).toBeGreaterThan(20);
    expect(keys(container).slice(0, 20)).toEqual(first);
  });

  it("narrows the list from the toolbar, and says so when nothing matches", async () => {
    const container = await draw(Tasks, WIDTHS.desktop);
    await pick(container, "Status", "Closed");
    expect(keys(container).length).toBeGreaterThan(0);
    for (const each of container.querySelectorAll("tr[data-task]")) {
      expect(each.textContent).toContain("Closed");
    }
    await pick(container, "Status", "Any status");
    await pick(container, "Assignee", "Nobody");
    expect(keys(container).length).toBeGreaterThan(0);
    for (const each of container.querySelectorAll("tr[data-task]")) {
      expect(each.textContent).toContain("Nobody");
    }
    await type(
      container.querySelector<HTMLInputElement>(
        "input[aria-label='Search tasks']",
      ),
      "no task has this word",
    );
    expect(keys(container)).toEqual([]);
    expect(container.textContent).toContain("No tasks match");
    await click(button(container, "Clear filters"));
    expect(keys(container)[0]).toBe("T-60");
  });

  const option = (name: string) =>
    [...document.querySelectorAll<HTMLElement>("[role=option]")].find(
      (each) => each.textContent === name,
    );
  it("lists only the tasks with every label picked, the menu open for the next", async () => {
    const container = await draw(Tasks, WIDTHS.desktop);
    await pick(container, "Label", "bug");
    expect(option("bug")?.getAttribute("aria-checked")).toBe("true");
    await click(option("docs"));
    expect(document.querySelector("[role=listbox]")).not.toBeNull();
    expect(spokenName(filterButton(container, "Label"))).toBe(
      "Label bug, docs",
    );
    const shown = keys(container);
    expect(shown.length).toBeGreaterThan(0);
    for (const key of shown) {
      const labels = TASKS.find((each) => `T-${each.id}` === key)?.labels;
      expect(labels).toEqual(expect.arrayContaining(["bug", "docs"]));
    }
    expect(shown.length).toBeLessThan(
      TASKS.filter(
        (each) => each.status !== "closed" && each.labels.includes("bug"),
      ).length,
    );
  });

  it("puts labels on a task and takes them off from its details, and makes new ones", async () => {
    const container = await draw(Tasks, WIDTHS.desktop);
    await click(row(container, "T-60")?.querySelector("td:nth-child(4)"));
    const aside = container.querySelector("aside");
    const badges = () =>
      [...(aside?.querySelectorAll("[data-slot=badge]") ?? [])].map(
        (each) => each.textContent,
      );
    expect(badges()).toEqual(["docs", "bug"]);
    await click(aside?.querySelector("[aria-label='Edit labels']"));
    await click(option("docs"));
    expect(badges()).toEqual(["bug"]);
    expect(document.querySelector("[role=listbox]")).not.toBeNull();

    const box = document.querySelector<HTMLInputElement>(
      "[role=combobox][aria-label='Filter labels']",
    );
    await type(box, "triage");
    await click(option("Create “triage”"));
    expect(badges()).toEqual(["bug", "triage"]);
    expect(box?.value).toBe("");
    expect(document.querySelector("[role=listbox]")).not.toBeNull();
    expect(option("triage")?.getAttribute("aria-checked")).toBe("true");

    // The Label filter has it too.
    await act(async () => {
      box?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    await pick(container, "Label", "triage");
    expect(keys(container)).toEqual(["T-60"]);
  });

  it("shows a task's details beside the list, in the URL", async () => {
    const container = await draw(Tasks, WIDTHS.desktop);
    await click(row(container, "T-60")?.querySelector("td:nth-child(4)"));
    expect(location.search).toBe("?task=60");
    expect(container.querySelector("aside")?.textContent).toContain(
      "Keyboard help for the demos",
    );
    expect(dialog()).toBeNull();
    // A related task's chip shows that one in its place.
    await click(container.querySelector("aside [data-slot=link-chip]"));
    expect(location.search).toBe("?task=59");
    await click(container.querySelector("[aria-label='Close details']"));
    await wait(50);
    expect(location.search).toBe("");
    expect(container.querySelector("aside")).toBeNull();
  });

  it("shows a task's details in a sheet on a phone", async () => {
    const container = await draw(Tasks, WIDTHS.phone);
    await click(row(container, "T-60")?.querySelector("a"));
    expect(container.querySelector("aside")).toBeNull();
    expect(dialog()?.textContent).toContain("Keyboard help for the demos");
  });

  it("closes the selected tasks at once, and Undo brings them back", async () => {
    const container = await draw(Tasks, WIDTHS.desktop);
    const [a, b] = keys(container);
    if (!a || !b) throw new Error("too few tasks");
    await select(container, a);
    await select(container, b);
    await click(button(container, "Close 2 tasks"));
    expect(dialog()).toBeNull();
    expect(keys(container)).not.toContain(a);
    expect(keys(container)).not.toContain(b);
    await toastsDrawn();
    const closed = [...document.querySelectorAll("[data-sonner-toast]")].find(
      (each) => each.textContent?.includes("Closed 2 tasks"),
    );
    expect(closed).toBeDefined();
    await click(button(closed ?? document, "Undo"));
    expect(keys(container).slice(0, 2)).toEqual([a, b]);
  });

  it("selects a run of tasks with Shift", async () => {
    const container = await draw(Tasks, WIDTHS.desktop);
    const [a, , c, d] = keys(container);
    if (!a || !c || !d) throw new Error("too few tasks");
    await select(container, a);
    const box = row(container, c)?.querySelector("[role=checkbox]");
    await act(async () =>
      box?.dispatchEvent(
        new MouseEvent("click", { bubbles: true, shiftKey: true }),
      ),
    );
    expect(button(container, "Close 3 tasks")).toBeDefined();
    expect(
      row(container, d)
        ?.querySelector("[role=checkbox]")
        ?.getAttribute("aria-checked"),
    ).toBe("false");
  });

  it("deletes only once the confirmation is accepted", async () => {
    const container = await draw(Tasks, WIDTHS.desktop);
    await select(container, "T-60");
    await click(button(container, "Delete 1 task…"));
    expect(dialog()?.textContent).toContain("Delete T-60?");
    await click(button(dialog() ?? document, "Cancel"));
    expect(keys(container)).toContain("T-60");
    await click(button(container, "Delete 1 task…"));
    await click(button(dialog() ?? document, "Delete task"));
    expect(keys(container)).not.toContain("T-60");
    await toastsDrawn();
    expect(document.body.textContent).toContain("Deleted T-60");
  });

  it("hands the focus of a row its menu takes away to the row now in its place", async () => {
    const container = await draw(Tasks, WIDTHS.desktop);
    const [first, second, third] = keys(container);
    if (!first || !second || !third) throw new Error("too few tasks");
    const link = (key: string) => row(container, key)?.querySelector("a");
    const pick = async (key: string, name: string) => {
      await openMenu(
        container.querySelector(`[aria-label='Actions for ${key}']`),
      );
      await click(
        [...document.querySelectorAll("[role=menuitem]")].find(
          (each) => each.textContent === name,
        ),
      );
    };

    await pick(first, "Close");
    expect(keys(container)).not.toContain(first);
    expect(document.activeElement).toBe(link(second));

    await pick(second, "Delete…");
    await click(button(dialog() ?? document, "Delete task"));
    await wait(0);
    expect(keys(container)).not.toContain(second);
    expect(document.activeElement).toBe(link(third));
  });

  it("hands the focus of the bar's buttons to the row now in the first one's place", async () => {
    const container = await draw(Tasks, WIDTHS.desktop);
    const [first, second, third] = keys(container);
    if (!first || !second || !third) throw new Error("too few tasks");
    await select(container, first);
    await select(container, second);
    button(container, "Close 2 tasks")?.focus();
    await click(button(container, "Close 2 tasks"));
    expect(keys(container)[0]).toBe(third);
    expect(document.activeElement).toBe(
      row(container, third)?.querySelector("a"),
    );
  });

  describe("on the board", () => {
    const columns = (container: HTMLElement) =>
      [...container.querySelectorAll("[data-slot=board-column-header]")].map(
        (header) => header.textContent,
      );
    const tiles = (container: HTMLElement) =>
      [
        ...container.querySelectorAll<HTMLElement>(
          "[data-slot=board-card][data-task]",
        ),
      ].map((card) => `T-${card.dataset.task}`);
    const column = (container: HTMLElement, i: number) =>
      [
        ...(container
          .querySelectorAll("[data-slot=board-column]")
          [i]?.querySelectorAll<HTMLElement>("[data-slot=board-card]") ?? []),
      ].map((card) => `T-${card.dataset.task}`);
    const tile = (container: HTMLElement, key: string) =>
      container.querySelector<HTMLElement>(
        `[data-slot=board-card][data-task='${key.slice(2)}'] [data-slot=board-card-link]`,
      );
    const altKey = async (el: HTMLElement | null, key: string) => {
      await act(async () => {
        el?.dispatchEvent(
          new KeyboardEvent("keydown", { key, altKey: true, bubbles: true }),
        );
      });
    };

    it("lays the open tasks out a column to a status, every one at once, and keeps the view in the URL", async () => {
      const container = await draw(Tasks, WIDTHS.desktop);
      await click(button(container, "Board"));
      expect(location.search).toBe("?view=board");
      const open = TASKS.filter((task) => task.status !== "closed");
      expect(columns(container)).toEqual([
        `To do${open.filter((task) => task.status === "todo").length}`,
        `In progress${open.filter((task) => task.status === "in-progress").length}`,
        `In review${open.filter((task) => task.status === "review").length}`,
      ]);
      expect(tiles(container)).toHaveLength(open.length);
      expect(keys(container)).toEqual([]);
      expect(container.textContent).toContain(`${open.length} tasks`);
      await click(button(container, "List"));
      expect(location.search).toBe("");
      expect(keys(container)).toHaveLength(20);
    });

    it("narrows its columns to the status picked", async () => {
      history.replaceState(null, "", "/demos/tasks/?view=board");
      const container = await draw(Tasks, WIDTHS.desktop);
      await pick(container, "Status", "Closed");
      const closed = TASKS.filter((task) => task.status === "closed");
      expect(columns(container)).toEqual([`Closed${closed.length}`]);
      expect(tiles(container)).toHaveLength(closed.length);
    });

    it("opens a task's details beside the board from its tile, which it marks", async () => {
      history.replaceState(null, "", "/demos/tasks/?view=board");
      const container = await draw(Tasks, WIDTHS.desktop);
      const t60 = tile(container, "T-60");
      expect(t60?.getAttribute("href")).toContain("view=board&task=60");
      await click(t60);
      expect(location.search).toBe("?view=board&task=60");
      expect(container.querySelector("aside")?.textContent).toContain(
        "Keyboard help for the demos",
      );
      expect(tile(container, "T-60")?.getAttribute("aria-current")).toBe(
        "true",
      );
      await click(container.querySelector("[aria-label='Close details']"));
      await wait(50);
      expect(location.search).toBe("?view=board");
    });

    it("moves a card a column over with Alt and an arrow, which changes its status and keeps the focus", async () => {
      history.replaceState(null, "", "/demos/tasks/?view=board");
      const container = await draw(Tasks, WIDTHS.desktop);
      expect(column(container, 0)[0]).toBe("T-60");
      tile(container, "T-60")?.focus();
      await altKey(tile(container, "T-60"), "ArrowRight");
      expect(column(container, 0)).not.toContain("T-60");
      expect(column(container, 1)[0]).toBe("T-60");
      expect(document.activeElement).toBe(tile(container, "T-60"));
      await toastsDrawn();
      expect(document.body.textContent).toContain("Moved T-60 to In progress");
      await altKey(tile(container, "T-60"), "ArrowDown");
      expect(column(container, 1)[1]).toBe("T-60");
    });

    it("moves a card to the top of the column its menu's Move to picks, and leaves it be in its own", async () => {
      history.replaceState(null, "", "/demos/tasks/?view=board");
      const container = await draw(Tasks, WIDTHS.desktop);
      const todo = column(container, 0);
      const key = todo[4] ?? "";
      const moveTo = async (stage: string) => {
        await openMenu(
          container.querySelector(`[aria-label='Actions for ${key}']`),
        );
        await openMenu(
          [...document.querySelectorAll("[role=menuitem]")].find(
            (each) => each.textContent === "Move to",
          ),
        );
        await click(
          [...document.querySelectorAll("[role=menuitemradio]")].find(
            (each) => each.textContent === stage,
          ),
        );
      };
      await moveTo("To do");
      expect(column(container, 0)).toEqual(todo);
      await moveTo("In review");
      expect(column(container, 0)).not.toContain(key);
      expect(column(container, 2)[0]).toBe(key);
    });

    it("carries the ticked cards together, and acts on them from the bar", async () => {
      history.replaceState(null, "", "/demos/tasks/?view=board");
      const container = await draw(Tasks, WIDTHS.desktop);
      const [first, second] = column(container, 0);
      for (const key of [first, second]) {
        await click(
          container.querySelector(
            `[role=checkbox][aria-label='Select ${key}']`,
          ),
        );
      }
      expect(button(container, "Close 2 tasks")).toBeTruthy();
      await altKey(tile(container, first ?? ""), "ArrowRight");
      expect(column(container, 1).slice(0, 2)).toEqual([first, second]);
      await toastsDrawn();
      expect(document.body.textContent).toContain(
        "Moved 2 tasks to In progress",
      );
    });
  });

  it("creates a task on top of the list, and shows it", async () => {
    const container = await draw(Tasks, WIDTHS.desktop);
    await click(button(container, "New task…"));
    const create = () => button(dialog() ?? document, "Create task");
    await click(create());
    expect(dialog()?.textContent).toContain("Give the task a title.");
    await type(
      document.querySelector<HTMLInputElement>("#new-task-title"),
      "Write the tasks demo",
    );
    await click(create());
    expect(keys(container)[0]).toBe("T-61");
    expect(location.search).toBe("?task=61");
    expect(container.querySelector("aside")?.textContent).toContain(
      "Write the tasks demo",
    );
  });
});

describe("config-editor", () => {
  mountToaster();

  const click = (element: Element | null | undefined) =>
    act(async () => {
      if (!element) throw new Error("nothing to click");
      (element as HTMLElement).click();
    });
  const button = (root: ParentNode, name: string) =>
    [...root.querySelectorAll<HTMLButtonElement>("button")].find(
      (each) => each.textContent === name,
    );
  const file = (container: HTMLElement, name: string) =>
    [
      ...container.querySelectorAll<HTMLElement>(
        "nav[aria-label=Config] a[role=treeitem]",
      ),
    ].find((each) => each.textContent?.startsWith(name));
  const dialog = () => document.querySelector<HTMLElement>("[role=dialog]");
  const title = (container: HTMLElement) =>
    container.querySelector("#config-file-title")?.textContent;
  const problem = (container: HTMLElement) =>
    container.querySelector("#config-problem")?.textContent;
  const editor = (container: HTMLElement) => {
    const content = container.querySelector<HTMLElement>(".cm-content");
    const view = content && EditorView.findFromDOM(content);
    if (!view) throw new Error("no editor");
    return view;
  };
  const text = (container: HTMLElement) =>
    editor(container).state.doc.toString();
  /** Puts `insert` after the first `after` in the open file. */
  const edit = (container: HTMLElement, after: string, insert: string) =>
    act(async () => {
      const view = editor(container);
      const at = view.state.doc.toString().indexOf(after) + after.length;
      view.dispatch({ changes: { from: at, insert } });
    });
  afterEach(() => history.replaceState(null, "", "/demos/config-editor/"));

  it("names the first syntax error by line, and saves only a file that parses", async () => {
    const container = await draw(ConfigEditor, WIDTHS.desktop);
    expect(button(container, "Save")?.disabled).toBe(true);
    await edit(container, '"timeout": "30s",', ",");
    expect(problem(container)).toBe('Line 7: Unexpected ","');
    expect(button(container, "Save")?.disabled).toBe(true);
    expect(
      container.querySelector(".cm-content")?.getAttribute("aria-invalid"),
    ).toBe("true");

    await act(async () => {
      const view = editor(container);
      const at = view.state.doc.toString().indexOf(",,") + 1;
      view.dispatch({
        changes: { from: at, to: at + 1, insert: ' "canary": true,' },
      });
    });
    expect(problem(container)).toContain("Valid JSON");
    await click(button(container, "Save"));
    await toastsDrawn();
    expect(document.body.textContent).toContain("deploy.json saved");
    expect(container.textContent).not.toContain("Unsaved");
  });

  it("asks before switching away from unsaved edits", async () => {
    const container = await draw(ConfigEditor, WIDTHS.desktop);
    await edit(container, '"replicas": ', "1");
    expect(file(container, "deploy.json")?.textContent).toContain("Unsaved");

    await click(file(container, "alerts.json"));
    expect(dialog()?.textContent).toContain("Leave with unsaved changes?");
    await click(button(dialog() ?? document, "Keep editing"));
    expect(title(container)).toBe("config/deploy.json");
    expect(text(container)).toContain('"replicas": 13');

    await click(file(container, "alerts.json"));
    expect(location.hash).toBe("");
    await click(button(dialog() ?? document, "Discard and leave"));
    expect(title(container)).toBe("config/alerts.json");
    expect(location.hash).toBe("#alerts.json");
    await click(file(container, "deploy.json"));
    expect(dialog()).toBeNull();
    expect(text(container)).toContain('"replicas": 3,');
  });

  it("links each file at its own address, and opens the one an address names", async () => {
    const container = await draw(ConfigEditor, WIDTHS.desktop);
    const alerts = file(container, "alerts.json");
    expect(alerts?.getAttribute("href")).toBe("#alerts.json");
    const entries = history.length;
    await click(alerts);
    expect(location.hash).toBe("#alerts.json");
    expect(title(container)).toBe("config/alerts.json");
    expect(history.length).toBe(entries);

    unmount();
    history.replaceState(null, "", "/demos/config-editor/#flags.json");
    const linked = await draw(ConfigEditor, WIDTHS.desktop);
    expect(title(linked)).toBe("config/flags.json");
  });

  it("reviews the edits as a diff, and undoes a discard", async () => {
    const container = await draw(ConfigEditor, WIDTHS.desktop);
    expect(button(container, "Review changes")?.disabled).toBe(true);
    await edit(container, '"replicas": ', "1");
    await click(button(container, "Review changes"));
    expect(dialog()?.textContent).toContain("Changes to deploy.json");

    await click(button(dialog() ?? document, "Discard changes"));
    expect(dialog()).toBeNull();
    expect(text(container)).toContain('"replicas": 3,');
    await toastsDrawn();
    await click(
      [...document.querySelectorAll("button")].findLast(
        (each) => each.textContent === "Undo",
      ),
    );
    expect(text(container)).toContain('"replicas": 13');
    expect(container.textContent).toContain("Unsaved");
  });

  it("opens the review on Save, never on Discard changes, and hands the focus back", async () => {
    const container = await draw(ConfigEditor, WIDTHS.desktop);
    const review = button(container, "Review changes");
    const pressEscape = async () => {
      await act(async () => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        );
      });
      // Radix hands the focus back on a timer once the dialog has gone, which
      // a busy run reaches only after the next assertion.
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    };
    await edit(container, '"replicas": ', "1");
    review?.focus();
    await click(review);
    expect(document.activeElement).toBe(button(dialog() ?? document, "Save"));
    await pressEscape();
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(review);

    // With a problem Save is disabled, and the dialog itself holds the focus.
    await edit(container, '"timeout": "30s",', ",");
    await click(review);
    expect(document.activeElement).toBe(dialog());
    await pressEscape();
    expect(document.activeElement).toBe(review);
  });
});

describe("releases", () => {
  mountToaster();

  const at = (id: string) => {
    const found = RELEASES.find((each) => each.id === id);
    if (!found) throw new Error(`no release ${id}`);
    return found;
  };
  const search = (query: string) =>
    RELEASES.filter((each) => matchesQuery(each, query)).map((each) => each.id);

  describe("its data", () => {
    it("reads the search's qualifiers, aliases, negations, braces and @me", () => {
      expect(search("env:prod is:failed")).toEqual(["api@v2.48.1"]);
      expect(search("-tag:hotfix")).not.toContain("web@v5.11.2");
      expect(search("-tag:hotfix").length).toBe(
        RELEASES.filter((each) => !each.tags.includes("hotfix")).length,
      );
      expect(
        new Set(search("service:{api,web}").map((id) => at(id).service)),
      ).toEqual(new Set(["api", "web"]));
      expect(search("by:@me").every((id) => at(id).author === "alice")).toBe(
        true,
      );
      expect(search("by:@me").length).toBeGreaterThan(0);
      expect(search("cursor")).toEqual(["api@v2.48.0"]);
      expect(search("v2.48")).toEqual(["api@v2.48.1", "api@v2.48.0"]);
      expect(search("7e6f")).toEqual(["api@v2.48.1"]);
    });

    it("finds the release before each one in its own service", () => {
      for (const service of new Set(RELEASES.map((each) => each.service))) {
        const own = RELEASES.filter((each) => each.service === service);
        expect(previousOf(own.at(-1) as (typeof own)[number])).toBeUndefined();
      }
      expect(previousOf(at("api@v2.48.0"))?.id).toBe("api@v2.47.9");
      expect(previousOf(at("web@v5.11.0"))?.id).toBe("web@v5.10.9");
    });

    it("gives only a failed release a failing job, and each its own commit's patch", () => {
      for (const release of RELEASES) {
        expect(
          logOf(release).some((job) => job.status === "failed"),
          release.id,
        ).toBe(release.status === "failed");
        expect(patchOf(release)).toMatch(
          new RegExp(`^From ${release.commit} `, "m"),
        );
      }
    });
  });

  const click = (element: Element | null | undefined) =>
    act(async () => {
      if (!element) throw new Error("nothing to click");
      (element as HTMLElement).click();
    });
  const byText = <T extends Element = HTMLElement>(
    root: ParentNode,
    selector: string,
    text: string,
  ) =>
    [...root.querySelectorAll<T & Element>(selector)].find(
      (each) => each.textContent?.trim() === text,
    );
  /** A part whose words start with `text`, its count or shortcut after them. */
  const byStart = (root: ParentNode, selector: string, text: string) =>
    [...root.querySelectorAll<HTMLElement>(selector)].find((each) =>
      each.textContent?.trim().startsWith(text),
    );
  const dialog = () => document.querySelector<HTMLElement>("[role=dialog]");
  const row = (container: HTMLElement, id: string) =>
    container.querySelector<HTMLElement>(`[data-release="${id}"]`);
  const statusOf = (container: HTMLElement, id: string) =>
    row(container, id)?.textContent ?? "";
  const titleLink = (container: HTMLElement, id: string) =>
    row(container, id)?.querySelector<HTMLAnchorElement>("a");
  const detailTitle = (container: HTMLElement) =>
    container.querySelector(
      "section[aria-labelledby] h2, section[aria-labelledby] h3",
    )?.textContent;
  /** The plan's title field, which its label points at. */
  const planTitle = (container: HTMLElement) => {
    const id = byText(container, "form label", "Title")?.getAttribute("for");
    return id
      ? container.querySelector<HTMLInputElement>(`[id="${id}"]`)
      : null;
  };
  const type = (input: HTMLInputElement | null, value: string) =>
    act(async () => {
      if (!input) throw new Error("no field");
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set?.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });

  afterEach(() => {
    history.replaceState(null, "", "/demos/releases/");
    vi.restoreAllMocks();
  });
  /** happy-dom lays nothing out: the width every element reports, as an embedded console reads its own. */
  const ownWidth = (px: number) =>
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(px);

  describe("its place", () => {
    it("keeps the open release in the address on its own page, and Back returns", async () => {
      history.replaceState(null, "", "/demos/releases/");
      const container = await draw(Releases, WIDTHS.desktop);
      expect(detailTitle(container)).toBe(at(FIRST_OPEN).title);
      await click(titleLink(container, "worker@v1.9.3"));
      expect(location.search).toContain("release=worker@v1.9.3");
      expect(detailTitle(container)).toBe(at("worker@v1.9.3").title);
      await act(async () => {
        history.back();
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      expect(detailTitle(container)).toBe(at(FIRST_OPEN).title);
    });

    it("keeps what else the page has in the address, in its links as well", async () => {
      history.replaceState(null, "", "/demos/releases/?look=drafting");
      const container = await draw(Releases, WIDTHS.desktop);
      const link = () => titleLink(container, "worker@v1.9.3");
      expect(link()?.getAttribute("href")).toMatch(
        /\?release=worker@v1\.9\.3&look=drafting$/,
      );
      await click(link());
      expect(location.search).toBe("?release=worker@v1.9.3&look=drafting");
      await act(async () => setLookParam(null));
      expect(link()?.getAttribute("href")).toMatch(
        /\?release=worker@v1\.9\.3$/,
      );
    });

    it("keeps its place to itself when embedded, its links still the demo page's", async () => {
      history.replaceState(null, "", "/");
      const before = location.href;
      ownWidth(1200);
      const container = await draw(() => <Releases embedded />, WIDTHS.desktop);
      await click(titleLink(container, "worker@v1.9.3"));
      expect(detailTitle(container)).toBe(at("worker@v1.9.3").title);
      stopClock();
      await click(byStart(container, "a", "Failing"));
      await click(byText(container, "nav[aria-label=Sections] a", "Services"));
      expect(container.textContent).toContain("web.app.example");
      expect(location.href).toBe(before);
      await click(byText(container, "nav[aria-label=Sections] a", "Releases"));
      await elapse(500);
      expect(titleLink(container, "api@v2.48.1")?.getAttribute("href")).toMatch(
        /\/demos\/releases\/\?release=api@v2\.48\.1&view=failing$/,
      );
    });

    it("draws no link to a bare # on its first screen", async () => {
      const container = await draw(Releases, WIDTHS.desktop);
      expect(
        [...container.querySelectorAll("a[href^='#']")].map((a) =>
          a.getAttribute("href"),
        ),
      ).toEqual([]);
    });
  });

  describe("its controls, linked", () => {
    it("rolls back the rows picked at once, and Undo puts them back", async () => {
      const container = await draw(Releases, WIDTHS.desktop);
      for (const id of ["worker@v1.9.3", "auth@v0.22.4"]) {
        await click(row(container, id)?.querySelector("[role=checkbox]"));
      }
      await click(byText(container, "button", "Roll back 2 releases"));
      expect(dialog()).toBeNull();
      expect(statusOf(container, "worker@v1.9.3")).toContain("Rolled back");
      expect(statusOf(container, "auth@v0.22.4")).toContain("Rolled back");
      await toastsDrawn();
      await click(
        [...document.querySelectorAll("button")].findLast(
          (each) => each.textContent === "Undo",
        ),
      );
      expect(statusOf(container, "worker@v1.9.3")).toContain("Live");
    });

    it("undoes only the change its toast names, keeping a later one", async () => {
      const container = await draw(Releases, WIDTHS.desktop);
      const menuItem = async (id: string, text: string) => {
        await openMenu(
          row(container, id)?.querySelector(
            "button[aria-label^='Actions for']",
          ),
        );
        await click(byStart(document, "[role=menuitem]", text));
      };
      await menuItem("worker@v1.9.3", "Roll back");
      await menuItem("web@v5.11.1", "Promote to");
      await toastsDrawn();
      const rolledBack = [
        ...document.querySelectorAll("[data-sonner-toast]"),
      ].find((each) => each.textContent?.includes("Rolled back"));
      await click(byText(rolledBack ?? document, "button", "Undo"));
      expect(statusOf(container, "worker@v1.9.3")).toContain("Live");
      expect(statusOf(container, "web@v5.11.1")).toContain("Queued");
    });

    it("asks before a delete, which no Undo follows", async () => {
      const container = await draw(Releases, WIDTHS.desktop);
      await openMenu(
        [
          ...container.querySelectorAll(
            "[aria-label=Release] button[aria-label^='More actions']",
          ),
        ].find((each) => !each.closest("[data-toolbar-internal]")),
      );
      await click(byText(document, "[role=menuitem]", "Delete release…"));
      expect(dialog()?.textContent).toContain("Delete api v2.48.1?");
      await click(byText(dialog() ?? document, "button", "Delete"));
      expect(row(container, "api@v2.48.1")).toBeNull();
      await toastsDrawn();
      expect(document.body.textContent).toContain("Deleted api v2.48.1");
      expect(
        [...document.querySelectorAll("button")].some(
          (each) => each.textContent === "Undo",
        ),
      ).toBe(false);
    });

    it("promotes in the order Settings keeps, and not past its end", async () => {
      const container = await draw(Releases, WIDTHS.desktop);
      const promote = async (id: string) => {
        await openMenu(
          row(container, id)?.querySelector(
            "button[aria-label^='Actions for']",
          ),
        );
        const item = [...document.querySelectorAll("[role=menuitem]")].find(
          (each) => each.textContent?.startsWith("Promote to"),
        );
        const label = item?.textContent;
        await click(item);
        return label;
      };
      expect(await promote("web@v5.11.1")).toBe("Promote to staging");
      expect(statusOf(container, "web@v5.11.1")).toContain("Queued");
      await openMenu(container.querySelector("button[aria-label=Account]"));
      await click(byStart(document, "[role=menuitem]", "Settings…"));
      await click(
        document.querySelector("button[aria-label='Move production up']"),
      );
      await act(async () =>
        document.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
        ),
      );
      expect(await promote("api@v2.47.7")).toBe("Promote to production");
      await openMenu(
        row(container, "worker@v1.9.3")?.querySelector(
          "button[aria-label^='Actions for']",
        ),
      );
      expect(
        [...document.querySelectorAll("[role=menuitem]")].some((each) =>
          each.textContent?.startsWith("Promote to"),
        ),
      ).toBe(false);
    });

    it("deploys to the environment the account menu sets", async () => {
      const container = await draw(Releases, WIDTHS.desktop);
      expect(container.textContent).toContain("Deploy to staging");
      await openMenu(container.querySelector("button[aria-label=Account]"));
      await openMenu(
        byText(document, "[role=menuitem]", "Deploy to by default"),
      );
      await click(byText(document, "[role=menuitemradio]", "production"));
      expect(container.textContent).toContain("Deploy to production");
    });

    it("guards the plan's unsaved edits, and a saved title reaches the list", async () => {
      const container = await draw(Releases, WIDTHS.desktop);
      const title = planTitle(container);
      await type(title, "Retry twice");
      await click(titleLink(container, "worker@v1.9.3"));
      expect(dialog()?.textContent).toContain("Leave with unsaved changes?");
      await click(byText(dialog() ?? document, "button", "Keep editing"));
      expect(detailTitle(container)).toBe(at(FIRST_OPEN).title);
      await click(titleLink(container, "worker@v1.9.3"));
      await click(byText(dialog() ?? document, "button", "Discard and leave"));
      expect(detailTitle(container)).toBe(at("worker@v1.9.3").title);

      await click(titleLink(container, FIRST_OPEN));
      await type(planTitle(container), "Retry twice");
      await act(async () =>
        container
          .querySelector<HTMLFormElement>("section[aria-labelledby] form")
          ?.requestSubmit(),
      );
      expect(titleLink(container, FIRST_OPEN)?.textContent).toBe("Retry twice");
    });

    /** Narrows the list to nothing by a service and a status none of its releases has. */
    const narrowToNone = async (container: HTMLElement) => {
      const empty = [...new Set(RELEASES.map((each) => each.service))]
        .flatMap((service) =>
          (Object.keys(STATUS_LABEL) as Status[]).map((status) => ({
            service,
            status,
          })),
        )
        .find(
          ({ service, status }) =>
            !RELEASES.some(
              (each) => each.service === service && each.status === status,
            ),
        );
      if (!empty) throw new Error("every service has every status");
      await click(
        byText(container, "aside button[aria-pressed]", empty.service),
      );
      await click(filterButton(container, "Status"));
      await click(
        byText(document, "[role=option]", STATUS_LABEL[empty.status]),
      );
      expect(container.textContent).toContain("No releases match");
      return empty.service;
    };

    it("clears the filters with a link to the list narrowed by none", async () => {
      history.replaceState(null, "", "/demos/releases/?q=nothing-like-this");
      const container = await draw(Releases, WIDTHS.desktop);
      expect(container.textContent).toContain("No releases match");
      const clear = byText(container, "a", "Clear filters");
      expect(clear?.getAttribute("href")).toBe("/demos/releases/");
      // A filter held in state as well, which only a click that stays in this tab clears.
      const service =
        container
          .querySelector("aside button[aria-pressed]")
          ?.textContent?.trim() ?? "";
      const pressed = () =>
        byText(container, "aside button[aria-pressed]", service)?.getAttribute(
          "aria-pressed",
        );
      await click(byText(container, "aside button[aria-pressed]", service));
      expect(pressed()).toBe("true");

      // What reaches the window is the browser's to do; the test only notes it was left alone.
      let leftAlone = false;
      const note = (event: Event) => {
        leftAlone = !event.defaultPrevented;
        event.preventDefault();
      };
      addEventListener("click", note);
      await act(async () => {
        clear?.dispatchEvent(
          new MouseEvent("click", {
            bubbles: true,
            cancelable: true,
            ctrlKey: true,
          }),
        );
      });
      removeEventListener("click", note);
      expect(leftAlone).toBe(true);
      expect(location.search).toBe("?q=nothing-like-this");
      expect(container.textContent).toContain("No releases match");
      expect(pressed()).toBe("true");

      const steps = history.length;
      await click(clear);
      expect(location.search).toBe("");
      expect(history.length).toBe(steps + 1);
      expect(row(container, FIRST_OPEN)).not.toBeNull();
      expect(pressed()).toBe("false");
    });

    it("clears the filters the address does not hold in place, adding no step for Back", async () => {
      const container = await draw(Releases, WIDTHS.desktop);
      // The list empties with the address still naming every release.
      const service = await narrowToNone(container);

      const steps = history.length;
      await click(byText(container, "a", "Clear filters"));
      expect(history.length).toBe(steps);
      expect(location.search).toBe("");
      expect(row(container, FIRST_OPEN)).not.toBeNull();
      expect(
        byText(container, "aside button[aria-pressed=true]", service),
      ).toBeUndefined();
    });

    it("clears the filters held in state without asking about the plan it leaves open", async () => {
      const container = await draw(Releases, WIDTHS.desktop);
      const title = () => planTitle(container);
      await type(title(), "Retry twice");
      await narrowToNone(container);

      await click(byText(container, "a", "Clear filters"));
      expect(dialog()).toBeNull();
      expect(title()?.value).toBe("Retry twice");
      expect(row(container, FIRST_OPEN)).not.toBeNull();
    });

    it("badges Incidents only for an open one, and keeps Settings out of the sections", async () => {
      const container = await draw(Releases, WIDTHS.desktop);
      const sections = container.querySelector("nav[aria-label=Sections]");
      expect(byText(sections ?? document, "a", "Incidents")).toBeDefined();
      expect(sections?.textContent).not.toContain("Settings");
    });
  });

  describe("its keys", () => {
    afterEach(() => setShortcutsEnabled(true));
    const key = (target: Element | null, value: string) =>
      act(async () => {
        target?.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: value,
            bubbles: true,
            cancelable: true,
          }),
        );
      });
    const app = (container: HTMLElement) =>
      container.querySelector<HTMLElement>("[data-slot=pane-group]");

    it("moves, picks and opens a row, and lists the keys it answers to", async () => {
      const container = await draw(Releases, WIDTHS.desktop);
      app(container)?.focus();
      await key(document.activeElement, "j");
      const first =
        document.activeElement?.closest<HTMLElement>("[data-release]")?.dataset
          .release;
      expect(first).toBe("worker@v1.9.3");
      await key(document.activeElement, "x");
      expect(row(container, "worker@v1.9.3")?.getAttribute("data-state")).toBe(
        "selected",
      );
      await key(document.activeElement, "Enter");
      expect(detailTitle(container)).toBe(at("worker@v1.9.3").title);
      await key(app(container), "?");
      expect(
        [...(dialog()?.querySelectorAll("dt") ?? [])].map(
          (dt) => dt.textContent,
        ),
      ).toEqual(Object.values(KEYS).map(({ label }) => label));
    });

    it("answers no key while the site's shortcuts are off", async () => {
      setShortcutsEnabled(false);
      const container = await draw(Releases, WIDTHS.desktop);
      app(container)?.focus();
      await key(app(container), "j");
      expect(document.activeElement).toBe(app(container));
      await key(app(container), "?");
      expect(dialog()).toBeNull();
    });

    it("leaves a key typed into the search to the search, and / to the site", async () => {
      const container = await draw(Releases, WIDTHS.desktop);
      const box = container.querySelector<HTMLInputElement>(
        "input[aria-label='Search releases']",
      );
      box?.focus();
      const typed = new KeyboardEvent("keydown", {
        key: "j",
        bubbles: true,
        cancelable: true,
      });
      await act(async () => box?.dispatchEvent(typed));
      expect(typed.defaultPrevented).toBe(false);
      app(container)?.focus();
      const slash = new KeyboardEvent("keydown", {
        key: "/",
        bubbles: true,
        cancelable: true,
      });
      await act(async () => app(container)?.dispatchEvent(slash));
      expect(slash.defaultPrevented).toBe(false);
    });
  });

  describe("embedded", () => {
    const top = (root: ParentNode) =>
      Math.min(
        ...[...root.querySelectorAll("h1, h2, h3, h4, h5, h6")]
          .filter((h) => !h.closest("[role=dialog]"))
          .map((h) => Number(h.tagName.slice(1))),
      );

    it("keeps its places in a sidebar by its own width, not the screen's", async () => {
      const places = () =>
        document.querySelectorAll("aside[aria-label=Places]");
      const button = (container: Element) =>
        container.querySelector("button[aria-label=Places]");
      ownWidth(900);
      const narrow = await draw(() => <Releases embedded />, 1440);
      expect(places()).toHaveLength(0);
      expect(button(narrow)).not.toBeNull();
      unmount();
      ownWidth(1000);
      const wide = await draw(() => <Releases embedded />, 1024);
      expect(places()).toHaveLength(1);
      expect(button(wide)).toBeNull();
    });

    it("opens on the tab its page gives, switches when that changes, and still takes a click", async () => {
      let show: (tab: Tab) => void = () => {};
      function Host() {
        const [tab, setTab] = useState<Tab>("log");
        show = setTab;
        return <Releases embedded tab={tab} />;
      }
      const container = await draw(Host, WIDTHS.desktop);
      const selected = () =>
        [...container.querySelectorAll("[role=tab][aria-selected=true]")].map(
          (tab) => tab.textContent?.trim(),
        );
      expect(selected()).toContain("Log");
      await act(async () => show("diff"));
      expect(selected()).toContain("Diff");
      expect(selected()).not.toContain("Log");
      const overview = byText(container, "[role=tab]", "Overview");
      await act(async () => {
        overview?.dispatchEvent(
          new PointerEvent("pointerdown", { bubbles: true, button: 0 }),
        );
        overview?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
        overview?.click();
      });
      expect(selected()).toContain("Overview");
      expect(selected()).not.toContain("Diff");
    });

    it("starts its headings a level down", async () => {
      const own = await draw(Releases, WIDTHS.desktop);
      expect(top(own)).toBe(2);
      unmount();
      const embedded = await draw(() => <Releases embedded />, WIDTHS.desktop);
      expect(top(embedded)).toBe(3);
    });

    it("repeats no id when two are on one page", async () => {
      const container = await draw(
        () => (
          <>
            <Releases />
            <Releases embedded />
          </>
        ),
        WIDTHS.desktop,
      );
      const ids = [...container.querySelectorAll("[id]")].map((el) => el.id);
      expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    });

    it("mounts the sidebar once: beside the list when wide, in the sheet when not", async () => {
      const places = () =>
        document.querySelectorAll("aside[aria-label=Places]");
      await draw(Releases, 1280);
      expect(places()).toHaveLength(1);
      unmount();
      const container = await draw(Releases, WIDTHS.phone);
      expect(places()).toHaveLength(0);
      await click(container.querySelector("button[aria-label=Places]"));
      expect(places()).toHaveLength(1);
    });
  });

  it("stands a skeleton row in every column the header has", async () => {
    for (const width of [1280, WIDTHS.phone]) {
      history.replaceState(null, "", "/demos/releases/");
      const container = await draw(Releases, width);
      if (!container.querySelector("aside[aria-label=Places]")) {
        await click(container.querySelector("button[aria-label=Places]"));
      }
      // In one synchronous act: the skeleton stands 450ms, which a busy machine could let pass
      // inside an awaited one before the rows are read.
      const failing = byStart(
        document,
        "aside[aria-label=Places] a",
        "Failing",
      );
      act(() => failing?.click());
      const head = [...container.querySelectorAll("thead th")];
      const skeleton = [
        ...(container.querySelector("tr[data-skeleton]")?.children ?? []),
      ];
      expect(skeleton.length, String(width)).toBe(head.length);
      expect(
        skeleton.map((cell) => cell.className.includes("@max-[40rem]:hidden")),
      ).toEqual(
        head.map((cell) => cell.className.includes("@max-[40rem]:hidden")),
      );
      unmount();
    }
  });
});

describe("sign-in", () => {
  mountToaster();
  afterEach(() => {
    history.replaceState(null, "", "/demos/sign-in/");
    vi.useRealTimers();
  });

  const click = (element: Element | null | undefined) =>
    act(async () => {
      if (!element) throw new Error("nothing to click");
      (element as HTMLElement).click();
    });
  const byText = (root: ParentNode, selector: string, text: string) =>
    [...root.querySelectorAll<HTMLElement>(selector)].find(
      (each) => each.textContent?.trim() === text,
    );
  /** The field a label names, by the label's words. */
  const field = (container: HTMLElement, label: string) => {
    const name = byText(container, "label", label);
    const id = name?.getAttribute("for");
    const found = id
      ? container.querySelector<HTMLInputElement>(`[id="${id}"]`)
      : null;
    if (!found) throw new Error(`no field labelled ${label}`);
    return found;
  };
  const type = (input: HTMLInputElement, value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set?.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  const submit = (container: HTMLElement, name: string) =>
    click(byText(container, "button[type=submit]", name));
  const title = (container: HTMLElement) =>
    container.querySelector("h2")?.textContent;
  const errorOf = (input: HTMLInputElement) =>
    document.getElementById(
      (input.getAttribute("aria-describedby") ?? "").split(" ").at(-1) ?? "",
    )?.textContent;

  it("marks a wrong password under its field, and holds sign-in off after three", async () => {
    const container = await draw(SignIn, WIDTHS.desktop);
    expect(title(container)).toBe("Sign in to Platform team");
    for (const attempt of ["abcde", "abcdef"]) {
      await type(field(container, "Password"), attempt);
      await submit(container, "Sign in");
      const password = field(container, "Password");
      expect(password.getAttribute("aria-invalid")).toBe("true");
      expect(errorOf(password)).toContain("That password is not right");
      expect(document.activeElement).toBe(password);
    }
    await type(field(container, "Password"), "abcdefg");
    await submit(container, "Sign in");
    expect(field(container, "Password").getAttribute("aria-invalid")).toBe(
      "false",
    );
    const alert = container.querySelector("[role=alert]");
    expect(alert?.textContent).toContain("Too many attempts. Try again at");
    expect(
      byText(container, "button[type=submit]", "Sign in")?.matches(":disabled"),
    ).toBe(true);
    expect(
      byText(container, "a", "Forgot password?")?.getAttribute("href"),
    ).toBe("#forgot-password");
  });

  it("links to the whole form, which takes the focus to the first field left empty", async () => {
    const container = await draw(SignIn, WIDTHS.desktop);
    const another = byText(container, "a", "Use another account");
    expect(another?.getAttribute("href")).toBe("#another-account");
    await click(another);
    expect(location.hash).toBe("#another-account");
    expect(document.activeElement).toBe(field(container, "Email"));
    await submit(container, "Sign in");
    const email = field(container, "Email");
    expect(email.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(email);
    expect(errorOf(email)).toBe("Enter your email address.");
  });

  it("resets a forgotten password through a code in the mail", async () => {
    const container = await draw(SignIn, WIDTHS.desktop);
    await click(byText(container, "a", "Forgot password?"));
    expect(title(container)).toBe("Reset your password");
    await type(field(container, "Email"), "alice@example.com");
    await submit(container, "Send code");
    expect(location.hash).toBe("#check-email");
    expect(container.textContent).toContain("alice@example.com");
    await type(field(container, "Code"), "12345");
    await submit(container, "Continue");
    expect(field(container, "Code").getAttribute("aria-invalid")).toBe("true");
    await type(field(container, "Code"), "123456");
    await submit(container, "Continue");
    expect(location.hash).toBe("#new-password");
    await type(field(container, "New password"), "correct horse");
    await type(field(container, "Confirm password"), "correct house");
    await submit(container, "Save password");
    const confirm = field(container, "Confirm password");
    expect(confirm.getAttribute("aria-invalid")).toBe("true");
    expect(errorOf(confirm)).toBe("Type the same password again.");
    expect(field(container, "New password").getAttribute("aria-invalid")).toBe(
      "false",
    );
    await type(confirm, "correct horse");
    await submit(container, "Save password");
    expect(location.hash).toBe("");
    expect(title(container)).toBe("Sign in to Platform team");
    await toastsDrawn();
    expect(document.body.textContent).toContain("Password changed");
  });

  it("goes through the second step to the admin", async () => {
    const container = await draw(SignIn, WIDTHS.desktop);
    await type(field(container, "Password"), "correct horse");
    await submit(container, "Sign in");
    expect(location.hash).toBe("#two-step");
    await type(field(container, "Code from your authenticator app"), "123456");
    await submit(container, "Continue");
    expect(location.hash).toBe("#signed-in");
    expect(title(container)).toBe("Signed in as alice");
    expect(
      byText(container, "a", "Continue to Platform team")?.getAttribute("href"),
    ).toBe(hrefOf("/demos/admin/", "/"));
  });

  it("says no time, place or device of an earlier sign-in on any step", async () => {
    for (const step of [
      "",
      "another-account",
      "create-account",
      "forgot-password",
      "check-email",
      "new-password",
      "sso",
      "two-step",
      "signed-in",
    ]) {
      history.replaceState(null, "", `/demos/sign-in/${step && `#${step}`}`);
      const container = await draw(SignIn, WIDTHS.desktop);
      expect(container.textContent, step).not.toMatch(
        /last sign|last seen|device|\bago\b|\bfrom (a|an|the) /i,
      );
      unmount();
    }
  });

  it("leaves the focus where it was on the step the page opens on", async () => {
    history.replaceState(null, "", "/demos/sign-in/#another-account");
    const container = await draw(SignIn, WIDTHS.desktop);
    expect(title(container)).toBe("Sign in to Platform team");
    expect(container.contains(document.activeElement)).toBe(false);
  });

  it("follows the code to a new password, or to a new account's first sign-in", async () => {
    history.replaceState(null, "", "/demos/sign-in/#check-email");
    let container = await draw(SignIn, WIDTHS.desktop);
    expect(container.textContent).toContain("alice@example.com");
    await type(field(container, "Code"), "123 456");
    await submit(container, "Continue");
    expect(location.hash).toBe("#new-password");
    unmount();

    history.replaceState(null, "", "/demos/sign-in/#create-account");
    container = await draw(SignIn, WIDTHS.desktop);
    await type(field(container, "Name"), "dave");
    await type(field(container, "Email"), "dave@example.com");
    await type(field(container, "Password"), "correct horse");
    await submit(container, "Create account");
    expect(location.hash).toBe("#check-email");
    expect(container.textContent).toContain("dave@example.com");
    expect(
      byText(container, "a", "Use a different email")?.getAttribute("href"),
    ).toBe("#create-account");
    await type(field(container, "Code"), "654321");
    await submit(container, "Continue");
    expect(location.hash).toBe("#signed-in");
    expect(title(container)).toBe("Signed in as dave");
  });

  it("waits thirty seconds before another code, and again after it", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    history.replaceState(null, "", "/demos/sign-in/#check-email");
    const container = await draw(SignIn, WIDTHS.desktop);
    const resend = () =>
      [...container.querySelectorAll<HTMLButtonElement>("button")].find(
        (each) => each.textContent?.startsWith("Resend code"),
      );
    expect(resend()?.disabled).toBe(true);
    expect(resend()?.textContent).toBe("Resend code in 30s");
    act(() => vi.advanceTimersByTime(12_000));
    expect(resend()?.textContent).toBe("Resend code in 18s");
    act(() => vi.advanceTimersByTime(18_000));
    expect(resend()?.disabled).toBe(false);
    expect(resend()?.textContent).toBe("Resend code");
    await click(resend());
    expect(resend()?.disabled).toBe(true);
    expect(resend()?.textContent).toBe("Resend code in 30s");
  });

  it("says the account was signed out by its own hand, when it was", async () => {
    let container = await draw(SignIn, WIDTHS.desktop);
    expect(container.textContent).toContain(
      "Signed out after 14 days without a visit",
    );
    unmount();
    history.replaceState(null, "", "/demos/sign-in/?from=sign-out");
    container = await draw(SignIn, WIDTHS.desktop);
    expect(container.textContent).toContain("You signed out");
  });

  it("says above the buttons that this browser has no passkey", async () => {
    const container = await draw(SignIn, WIDTHS.desktop);
    await click(byText(container, "button", "Use a passkey instead"));
    expect(container.querySelector("[role=alert]")?.textContent).toBe(
      "This browser has no passkey for platform.app.example.",
    );
  });
});

describe("admin", () => {
  mountToaster();
  afterEach(() => history.replaceState(null, "", "/demos/admin/"));

  const click = (element: Element | null | undefined) =>
    act(async () => {
      if (!element) throw new Error("nothing to click");
      (element as HTMLElement).click();
    });
  const byText = (root: ParentNode, selector: string, text: string) =>
    [...root.querySelectorAll<HTMLElement>(selector)].find(
      (each) => each.textContent?.trim() === text,
    );
  const section = (container: HTMLElement, name: string) =>
    byText(container, "nav[aria-label=Sections] a", name);
  const heading = (container: HTMLElement) =>
    container.querySelector("section[aria-labelledby] h2")?.textContent;
  const wait = (ms = 50) =>
    act(() => new Promise((resolve) => setTimeout(resolve, ms)));

  describe("its place", () => {
    it("links each section by the address, and goes there in place", async () => {
      const container = await draw(Admin, WIDTHS.desktop);
      expect(heading(container)).toBe("Overview");
      expect(section(container, "Overview")?.getAttribute("aria-current")).toBe(
        "page",
      );
      expect(
        [...container.querySelectorAll("nav[aria-label=Sections] a")].map(
          (link) => link.getAttribute("href"),
        ),
      ).toEqual([
        "/demos/admin/",
        "/demos/admin/?section=members",
        "/demos/admin/?section=usage",
        "/demos/admin/?section=audit-log",
        "/demos/admin/?section=settings",
      ]);
      await click(section(container, "Members"));
      expect(location.search).toBe("?section=members");
      expect(heading(container)).toBe("Members");
      expect(section(container, "Members")?.getAttribute("aria-current")).toBe(
        "page",
      );
    });

    it("says a section or a workspace is not there, with a way back", async () => {
      history.replaceState(null, "", "/demos/admin/?section=nope");
      let container = await draw(Admin, WIDTHS.desktop);
      expect(container.textContent).toContain('No section called "nope"');
      expect(
        container.querySelector("nav[aria-label=Sections] [aria-current]"),
      ).toBeNull();
      await click(byText(container, "a", "Go to Overview"));
      expect(location.search).toBe("");
      expect(heading(container)).toBe("Overview");
      unmount();

      history.replaceState(null, "", "/demos/admin/?workspace=nope");
      container = await draw(Admin, WIDTHS.desktop);
      expect(container.textContent).toContain('No workspace called "nope"');
      const home = byText(container, "a", "Go to Platform team");
      expect(home?.getAttribute("href")).toBe("/demos/admin/");
    });

    it("draws no link to a bare # on its first screen", async () => {
      const container = await draw(Admin, WIDTHS.desktop);
      expect(
        [...container.querySelectorAll("a")]
          .map((a) => a.getAttribute("href") ?? "")
          .filter((href) => href.startsWith("#")),
      ).toEqual([]);
    });

    it("leaves a modified click to the browser, and Back steps through the sections", async () => {
      const container = await draw(Admin, WIDTHS.desktop);
      // What reaches the window is the browser's to do; the test only notes it was left alone.
      let leftAlone = false;
      const note = (event: Event) => {
        leftAlone = !event.defaultPrevented;
        event.preventDefault();
      };
      addEventListener("click", note);
      await act(async () => {
        section(container, "Audit log")?.dispatchEvent(
          new MouseEvent("click", {
            bubbles: true,
            cancelable: true,
            ctrlKey: true,
          }),
        );
      });
      removeEventListener("click", note);
      expect(leftAlone).toBe(true);
      expect(location.search).toBe("");

      await click(section(container, "Members"));
      await click(section(container, "Audit log"));
      expect(heading(container)).toBe("Audit log");
      await act(async () => {
        history.back();
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      expect(location.search).toBe("?section=members");
      expect(heading(container)).toBe("Members");
    });

    it("links the account's menu to the profile and to signing out", async () => {
      const container = await draw(Admin, WIDTHS.desktop);
      await openMenu(container.querySelector("[aria-label=Account]"));
      expect(byText(document, "a", "Sign out")?.getAttribute("href")).toBe(
        `${hrefOf("/demos/sign-in/", "/")}?from=sign-out`,
      );
      expect(byText(document, "a", "Your profile")?.getAttribute("href")).toBe(
        "/demos/settings/#profile",
      );
      await wait();
    });
  });

  describe("its sections", () => {
    const dialog = () => document.querySelector<HTMLElement>("[role=dialog]");
    const alertDialog = () =>
      document.querySelector<HTMLElement>("[role=alertdialog], [role=dialog]");
    const row = (container: HTMLElement, login: string) =>
      [...container.querySelectorAll<HTMLElement>("tbody tr")].find(
        (each) =>
          each.querySelector("td span.font-medium")?.textContent === login,
      );
    const logins = (container: HTMLElement) =>
      [...container.querySelectorAll<HTMLElement>("tbody tr")].map(
        (each) => each.querySelector("td span.font-medium")?.textContent ?? "",
      );
    const tabCount = (container: HTMLElement, name: string) =>
      byText(container, "[role=tab]", name) ??
      [...container.querySelectorAll<HTMLElement>("[role=tab]")].find((each) =>
        each.textContent?.startsWith(name),
      );
    /** Opens a Select from its trigger and picks one of its options. */
    async function choose(trigger: Element | null | undefined, option: string) {
      await openMenu(trigger);
      const item = [
        ...document.querySelectorAll<HTMLElement>("[role=option]"),
      ].find((each) => each.textContent?.trim() === option);
      if (!item) throw new Error(`no option ${option}`);
      await act(async () => {
        item.focus();
        item.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
        );
      });
    }
    /** The Undo in the toast that says `text`. */
    const undoIn = (text: string) =>
      [...document.querySelectorAll<HTMLElement>("[data-sonner-toast]")]
        .find((toast) => toast.textContent?.includes(text))
        ?.querySelector<HTMLElement>("button[data-button]");
    const type = (
      input: HTMLInputElement | HTMLTextAreaElement,
      value: string,
    ) =>
      act(async () => {
        const proto =
          input instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(
          input,
          value,
        );
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    const fieldIn = (root: ParentNode, label: string) => {
      const id = byText(root, "label", label)?.getAttribute("for");
      const found = id
        ? document.querySelector<HTMLInputElement>(`[id="${id}"]`)
        : null;
      if (!found) throw new Error(`no field labelled ${label}`);
      return found;
    };
    const members = async () => {
      history.replaceState(null, "", "/demos/admin/?section=members");
      return draw(Admin, WIDTHS.desktop);
    };

    it("changes a role at once, Undo sets it back, and the sole owner's stays", async () => {
      const container = await members();
      expect(
        container
          .querySelector("[aria-label='Role of alice']")
          ?.matches(":disabled"),
      ).toBe(true);
      await choose(
        container.querySelector("[aria-label='Role of bob']"),
        "Member",
      );
      expect(row(container, "bob")?.textContent).toContain("Member");
      await toastsDrawn();
      await click(undoIn("Changed bob's role to Member"));
      expect(row(container, "bob")?.textContent).toContain("Admin");
    });

    it("asks before removing a member, and Undo puts them back", async () => {
      const container = await members();
      expect(tabCount(container, "People")?.textContent).toBe("People 14");
      await openMenu(
        container.querySelector("[aria-label='Actions for erin']"),
      );
      await click(
        byText(document, "[role=menuitem]", "Remove from workspace…"),
      );
      expect(alertDialog()?.textContent).toContain(
        "Remove erin from Platform team?",
      );
      await click(byText(alertDialog() ?? document, "button", "Remove"));
      expect(row(container, "erin")).toBeUndefined();
      expect(tabCount(container, "People")?.textContent).toBe("People 13");
      await toastsDrawn();
      await click(undoIn("Removed erin"));
      expect(logins(container).indexOf("erin")).toBe(6);
      expect(tabCount(container, "People")?.textContent).toBe("People 14");
    });

    it("undoes one change alone, leaving the later ones standing", async () => {
      const container = await members();
      await choose(
        container.querySelector("[aria-label='Role of bob']"),
        "Member",
      );
      await openMenu(
        container.querySelector("[aria-label='Actions for erin']"),
      );
      await click(
        byText(document, "[role=menuitem]", "Remove from workspace…"),
      );
      await click(byText(alertDialog() ?? document, "button", "Remove"));
      await toastsDrawn();
      await click(undoIn("Changed bob's role to Member"));
      expect(row(container, "bob")?.textContent).toContain("Admin");
      expect(row(container, "erin")).toBeUndefined();
    });

    it("invites a line of addresses each, and says which line is wrong", async () => {
      const container = await members();
      expect(tabCount(container, "Invitations")?.textContent).toBe(
        "Invitations 3",
      );
      await click(byText(container, "button", "Invite people…"));
      const emails = fieldIn(dialog() ?? document, "Email addresses");
      await type(emails, "victor@example.com\nwalter");
      await click(byText(dialog() ?? document, "button", "Send invitations"));
      expect(emails.getAttribute("aria-invalid")).toBe("true");
      expect(dialog()?.textContent).toContain(
        '"walter" is not an email address',
      );
      expect(tabCount(container, "Invitations")?.textContent).toBe(
        "Invitations 3",
      );
      await type(emails, "victor@example.com\nwalter@example.com\n");
      await click(byText(dialog() ?? document, "button", "Send invitations"));
      expect(dialog()).toBeNull();
      expect(tabCount(container, "Invitations")?.textContent).toBe(
        "Invitations 5",
      );
    });

    it("keeps the address as the arrow keys move along Members' tabs", async () => {
      const container = await members();
      const steps = history.length;
      const press = async (tab: string, key: string) => {
        const trigger = tabCount(container, tab);
        await act(async () => {
          trigger?.focus();
          trigger?.dispatchEvent(
            new KeyboardEvent("keydown", { key, bubbles: true }),
          );
        });
        // Radix moves the focus in a timer of its own.
        await wait();
      };
      await press("People", "ArrowRight");
      expect(
        tabCount(container, "Invitations")?.getAttribute("aria-selected"),
      ).toBe("true");
      await press("Invitations", "ArrowLeft");
      expect(tabCount(container, "People")?.getAttribute("aria-selected")).toBe(
        "true",
      );
      expect(location.search).toBe("?section=members");
      expect(history.length).toBe(steps);
    });

    it("clears the filters with a link to Members narrowed by none", async () => {
      history.replaceState(
        null,
        "",
        "/demos/admin/?section=members&role=guest&two-step=off",
      );
      const container = await draw(Admin, WIDTHS.desktop);
      expect(container.textContent).toContain("No members match");
      const clear = byText(container, "a", "Clear filters");
      expect(clear?.getAttribute("href")).toBe("/demos/admin/?section=members");
      await click(clear);
      expect(location.search).toBe("?section=members");
      expect(logins(container)).toHaveLength(14);
    });

    it("clears a search alone in place, adding no step for Back", async () => {
      const container = await members();
      const search = container.querySelector<HTMLInputElement>(
        "input[aria-label='Search members']",
      );
      if (!search) throw new Error("no search");
      await type(search, "nobody here");
      const steps = history.length;
      const clear = byText(container, "a", "Clear filters");
      expect(clear?.getAttribute("href")).toBe("/demos/admin/?section=members");
      await click(clear);
      expect(history.length).toBe(steps);
      expect(search.value).toBe("");
      expect(logins(container)).toHaveLength(14);
    });

    it("opens a new workspace on what is left to set up, with nothing in its log", async () => {
      history.replaceState(null, "", "/demos/admin/?workspace=field-notes");
      const container = await draw(Admin, WIDTHS.desktop);
      expect(container.textContent).toContain("Set up Field notes");
      expect(container.textContent).toContain("1 of 3");
      await click(section(container, "Members"));
      expect(logins(container)).toEqual(["alice"]);
      await click(section(container, "Audit log"));
      expect(container.textContent).toContain("No entries yet");
    });

    it("keeps billing to the owner, naming who that is, and shows the usage", async () => {
      history.replaceState(
        null,
        "",
        "/demos/admin/?workspace=design-guild&section=usage",
      );
      const container = await draw(Admin, WIDTHS.desktop);
      expect(container.textContent).toContain(
        "Only carol, the owner, can see billing",
      );
      expect(byText(container, "a", "Email carol")?.getAttribute("href")).toBe(
        "mailto:carol@example.com",
      );
      expect(container.querySelectorAll("[role=meter]").length).toBe(2);
    });

    it("fails the first load of the invoices, and Retry brings them", async () => {
      history.replaceState(null, "", "/demos/admin/?section=usage");
      stopClock();
      const container = await draw(Admin, WIDTHS.desktop);
      expect(container.querySelector("[aria-busy=true]")).not.toBeNull();
      await elapse(ADMIN_LATENCY_MS);
      expect(container.textContent).toContain("Couldn't load the invoices.");
      await click(byText(container, "button", "Retry"));
      await elapse(ADMIN_LATENCY_MS);
      expect(container.textContent).toContain("INV-2026-12");
    });

    it("deletes a workspace in thirty days, and Cancel deletion keeps it", async () => {
      history.replaceState(null, "", "/demos/admin/?section=settings");
      const container = await draw(Admin, WIDTHS.desktop);
      await click(byText(container, "button", "Delete workspace…"));
      expect(alertDialog()?.textContent).toContain("Delete Platform team?");
      await click(
        byText(alertDialog() ?? document, "button", "Delete workspace"),
      );
      expect(container.textContent).toContain("Deleting on");
      await click(byText(container, "button", "Cancel deletion"));
      expect(container.textContent).not.toContain("Deleting on");
      expect(byText(container, "button", "Delete workspace…")).toBeDefined();
    });

    it("exports the members the table shows as CSV", async () => {
      let saved: Blob | undefined;
      const create = vi
        .spyOn(URL, "createObjectURL")
        .mockImplementation((blob) => {
          saved = blob as Blob;
          return "blob:members";
        });
      const revoke = vi
        .spyOn(URL, "revokeObjectURL")
        .mockImplementation(() => {});
      const follow = vi
        .spyOn(HTMLAnchorElement.prototype, "click")
        .mockImplementation(() => {});
      try {
        history.replaceState(
          null,
          "",
          "/demos/admin/?section=members&role=guest",
        );
        const container = await draw(Admin, WIDTHS.desktop);
        await click(byText(container, "button", "Export CSV"));
        expect(await saved?.text()).toBe(
          [
            "login,email,role,two_step,last_active",
            `newcomer,newcomer@example.com,guest,on,${new Date(NOW.getTime() - 2 * 86_400_000).toISOString()}`,
            "user,user@example.com,guest,on,",
            "",
          ].join("\r\n"),
        );
      } finally {
        create.mockRestore();
        revoke.mockRestore();
        follow.mockRestore();
      }
    });

    it("asks before leaving an unsaved name, and the saved one reaches the bar", async () => {
      history.replaceState(null, "", "/demos/admin/?section=settings");
      const container = await draw(Admin, WIDTHS.desktop);
      const name = fieldIn(container, "Name");
      await type(name, "Platform crew");
      await click(section(container, "Members"));
      expect(dialog()?.textContent).toContain("Leave with unsaved changes?");
      await click(byText(dialog() ?? document, "button", "Keep editing"));
      expect(heading(container)).toBe("Settings");
      expect(fieldIn(container, "Name").value).toBe("Platform crew");
      await click(section(container, "Members"));
      await click(byText(dialog() ?? document, "button", "Discard and leave"));
      expect(heading(container)).toBe("Members");
      await click(section(container, "Settings"));
      expect(fieldIn(container, "Name").value).toBe("Platform team");
      await type(fieldIn(container, "Name"), "Platform crew");
      await click(byText(container, "button", "Save"));
      await click(section(container, "Overview"));
      expect(dialog()).toBeNull();
      expect(container.querySelector("header button")?.textContent).toContain(
        "Platform crew",
      );
      expect(container.textContent).toContain(
        "Platform crew · platform.app.example",
      );
    });

    it("leads from the Overview's count to the members without a second step", async () => {
      const container = await draw(Admin, WIDTHS.desktop);
      await click(byText(container, "a", "All 3"));
      expect(new URLSearchParams(location.search).get("two-step")).toBe("off");
      expect(heading(container)).toBe("Members");
      expect(logins(container)).toEqual(["bot-one", "erin", "heidi"]);
    });

    it("narrows Members to a role from the Overview", async () => {
      const container = await draw(Admin, WIDTHS.desktop);
      await click(byText(container, "a", "Admin"));
      expect(new URLSearchParams(location.search).get("role")).toBe("admin");
      expect(heading(container)).toBe("Members");
      expect(logins(container)).toEqual(["bob", "carol"]);
    });

    it("pages the audit log to its end, and says when the filters match nothing", async () => {
      history.replaceState(null, "", "/demos/admin/?section=audit-log");
      const container = await draw(Admin, WIDTHS.desktop);
      expect(container.querySelectorAll("tbody tr").length).toBe(20);
      stopClock();
      await click(byText(container, "button", "Load more"));
      await elapse(ADMIN_LATENCY_MS);
      expect(container.querySelectorAll("tbody tr").length).toBe(40);
      await click(byText(container, "button", "Load more"));
      await elapse(ADMIN_LATENCY_MS);
      expect(container.querySelectorAll("tbody tr").length).toBe(46);
      expect(byText(container, "button", "Load more")).toBeUndefined();

      const search = container.querySelector<HTMLInputElement>(
        "input[aria-label='Search the audit log']",
      );
      if (!search) throw new Error("no search");
      await type(search, "new browser");
      expect(container.querySelectorAll("tbody tr").length).toBeGreaterThan(0);
      await click(filterButton(container, "Kind"));
      await click(
        [...document.querySelectorAll("[role=option]")].find(
          (each) => each.textContent === "Tokens",
        ),
      );
      expect(container.textContent).toContain("No entries match");
      await click(byText(container, "button", "Clear filters"));
      expect(container.querySelectorAll("tbody tr").length).toBe(46);
    });

    it("hands the workspace to an Admin, after which billing is theirs alone", async () => {
      history.replaceState(null, "", "/demos/admin/?section=settings");
      const container = await draw(Admin, WIDTHS.desktop);
      await click(byText(container, "button", "Transfer ownership…"));
      await click(byText(dialog() ?? document, "button", "Transfer ownership"));
      await click(section(container, "Members"));
      expect(row(container, "alice")?.textContent).toContain("Admin");
      expect(row(container, "bob")?.textContent).toContain("Owner");
      await click(section(container, "Usage and billing"));
      expect(container.textContent).toContain(
        "Only bob, the owner, can see billing",
      );
    });

    it("writes a cell with a comma, a quote or a line break as RFC 4180 does", () => {
      expect(
        toCsv([
          ["plain", "a,b", 'say "hi"', "two\nlines"],
          ["x", "", "y", "z"],
        ]),
      ).toBe('plain,"a,b","say ""hi""","two\nlines"\r\nx,,y,z\r\n');
    });
  });

  describe("its data", () => {
    const workspace = (id: string) => {
      const found = WORKSPACES.find((each) => each.id === id);
      if (!found) throw new Error(`no workspace ${id}`);
      return found;
    };
    const DOCUMENTATION = /^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d{1,3}$/;

    it("gives Platform team fourteen members and three invitations, one expired", () => {
      const platform = workspace("platform-team");
      expect(platform.members).toHaveLength(14);
      expect(platform.invitations).toHaveLength(3);
      expect(
        platform.invitations.filter((each) => each.expiresAt <= NOW),
      ).toHaveLength(1);
      expect(countByRole(platform.members)).toEqual({
        owner: 1,
        admin: 2,
        member: 9,
        guest: 2,
      });
      expect(
        withoutTwoStep(platform.members).map((each) => each.login),
      ).toEqual(["bot-one", "erin", "heidi"]);
    });

    it("keeps alice as the account demos sign in as, and carol as Design guild's owner", () => {
      expect(PEOPLE.alice.email).toBe(PROFILE.email);
      expect(
        workspace("design-guild").members.find((each) => each.role === "owner")
          ?.login,
      ).toBe("carol");
      expect(
        workspace("field-notes").members.map((each) => each.login),
      ).toEqual(["alice"]);
    });

    it("names only documentation addresses, example.com mail and app.example hosts", () => {
      for (const each of WORKSPACES) {
        expect(each.host).toMatch(/^[a-z-]+\.app\.example$/);
        for (const entry of each.audit) expect(entry.ip).toMatch(DOCUMENTATION);
        for (const invitation of each.invitations) {
          expect(invitation.email).toMatch(/@example\.com$/);
        }
        for (const member of each.members) {
          expect(PEOPLE[member.login]?.email).toMatch(/@example\.com$/);
        }
      }
    });

    it("dates nothing after now but what expires and what renews", () => {
      for (const each of WORKSPACES) {
        const dates = [
          each.createdAt,
          ...each.members.flatMap((member) => member.lastActive ?? []),
          ...each.invitations.map((invitation) => invitation.sentAt),
          ...each.audit.map((entry) => entry.at),
          ...each.invoices.map((invoice) => invoice.date),
        ];
        for (const date of dates) {
          expect(date.getTime(), each.id).toBeLessThanOrEqual(NOW.getTime());
        }
      }
    });
  });
});
