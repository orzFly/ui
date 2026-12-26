import {
  Content,
  type ContentRenderer,
  ContentRenderers,
  type ContentSource,
  formatSize,
  preloadRenderers,
} from "@orz/ui-content";
import {
  AttachmentViewerProvider,
  attachmentCard,
  useAttachmentViewer,
} from "@orz/ui-content/attachment";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  type ReactNode,
  type Ref,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { partCascaded } from "../../ui/test/part-css.ts";
import { codeContent } from "../src/content.tsx";
import { readPart, sel } from "../src/names.ts";
import { patchContent } from "../src/patch-content.tsx";
import { LARGE_DIFF_LINES, PatchView } from "../src/patch-view.tsx";

type Item =
  | { id: string; type: "file"; file: { name: string; contents: string } }
  | {
      id: string;
      type: "diff";
      fileDiff: { name: string };
      collapsed?: boolean;
    };

/** Where the stand-in renderer says it is scrolled, and where it was sent. */
const scroll = vi.hoisted(() => ({
  top: 0,
  itemTops: new Map<string, number>(),
  scrolledTo: [] as unknown[],
}));

// The real parser runs (it is plain string work); only the renderer is a
// stand-in that says what it was handed, header rows included. A code block
// is a CodeView too, so the raw text shows up as a file item.
vi.mock("@pierre/diffs/react", () => ({
  CodeView: function CodeView({
    ref,
    items,
    options,
    className,
    containerRef,
    renderCustomHeader,
  }: {
    ref?: Ref<unknown>;
    className?: string;
    containerRef?: (node: HTMLElement | null) => void;
    options?: {
      onPostRender?: (node: HTMLElement) => void;
      stickyHeaders?: boolean;
      itemMetrics?: { diffHeaderHeight?: number };
    };
    items: Item[];
    renderCustomHeader?: (item: Item) => ReactNode;
  }) {
    useImperativeHandle(ref, () => ({
      scrollTo: (target: unknown) => scroll.scrolledTo.push(target),
      getInstance: () => ({
        getScrollTop: () => scroll.top,
        getTopForItem: (id: string) => scroll.itemTops.get(id),
      }),
    }));
    // As pierre says an item is drawn, which takes the stand-in away.
    const root = useRef<HTMLDivElement>(null);
    useEffect(() => {
      containerRef?.(root.current);
      if (root.current !== null) options?.onPostRender?.(root.current);
    }, [containerRef, options]);
    return (
      <div
        ref={root}
        data-testid="codeview"
        data-class={className ?? ""}
        data-sticky-headers={options?.stickyHeaders ? "" : undefined}
        data-header-height={options?.itemMetrics?.diffHeaderHeight}
      >
        {items.map((item) => (
          <section key={item.id} data-item={item.id}>
            <header>{renderCustomHeader?.(item)}</header>
            {item.type === "diff" ? (
              <div
                data-diff={item.fileDiff.name}
                data-collapsed={item.collapsed ? "" : undefined}
              >
                {item.id}
              </div>
            ) : (
              <pre data-file={item.file.name}>{item.file.contents}</pre>
            )}
          </section>
        ))}
      </div>
    );
  },
  MultiFileDiff: () => null,
}));

// The parser is a chunk of its own, loaded on the first parse: ~0.1 s idle,
// ~0.7 s on a loaded machine. That is setup, not a test's to wait for.
beforeAll(() => import("@pierre/diffs"));
beforeAll(() => preloadRenderers([patchContent]));

const standIn = () =>
  document.querySelector<HTMLElement>('[data-slot="patch-stand-in"]');

/** Waits for the drawn diffs to take their stand-in's place. */
const shown = () => waitFor(() => expect(standIn()).toBeNull());

const TWO_FILES = `diff --git a/src/a.ts b/src/a.ts
index 1111111..2222222 100644
--- a/src/a.ts
+++ b/src/a.ts
@@ -1,3 +1,3 @@
 one
-two
+deux
 three
diff --git a/src/b.ts b/src/b.ts
new file mode 100644
index 0000000..3333333
--- /dev/null
+++ b/src/b.ts
@@ -0,0 +1,2 @@
+alpha
+beta
`;

const FORMAT_PATCH = `From 0000000000000000000000000000000000000000 Mon Sep 17 00:00:00 2001
From: alice <noreply@example.com>
Subject: [PATCH] fix: say deux

The body of the message.
---
 src/a.ts | 2 +-
 1 file changed, 1 insertion(+), 1 deletion(-)

${TWO_FILES.split("diff --git a/src/b.ts")[0]}--
2.47.0
`;

// The hunk header promises three lines of context and gets one.
const SHORT_HUNK = `--- a.txt
+++ b.txt
@@ -1,3 +1,3 @@
 one
-two
+deux
`;

const diffs = () =>
  [...document.querySelectorAll("[data-diff]")].map((el) =>
    el.getAttribute("data-diff"),
  );

/** A new file with `lines` added lines. */
const newFile = (name: string, lines: number) => `diff --git a/${name} b/${name}
new file mode 100644
index 0000000..4444444
--- /dev/null
+++ b/${name}
@@ -0,0 +1,${lines} @@
${Array.from({ length: lines }, (_, i) => `+line ${i}`).join("\n")}
`;

const collapsedDiffs = () =>
  [...document.querySelectorAll("[data-diff][data-collapsed]")].map((el) =>
    el.getAttribute("data-diff"),
  );

/** The raw text, as the code block's single file item carries it. */
const rawText = () => document.querySelector("[data-file]")?.textContent;

/** A text as a code block draws it: its final newline ends its last line. */
const drawn = (text: string) => text.replace(/\n$/, "");

const RENDERERS: ContentRenderer[] = [patchContent, codeContent];

function draw(source: ContentSource, renderers = RENDERERS) {
  return render(
    <ContentRenderers renderers={renderers}>
      <Content source={source} placement="document" />
    </ContentRenderers>,
  );
}

const patchFile = (
  name: string,
  text: string,
): Extract<ContentSource, { kind: "file" }> => ({
  kind: "file",
  name,
  mime: "text/x-patch",
  size: text.length,
  load: async () => text,
});

/** The card's header row, which holds its name. */
const cardHeader = () => {
  // A fence's frame takes a slot of its own.
  const row = document.querySelector(
    "[data-slot=content-frame] > [data-slot=content-header]",
  );
  if (!(row instanceof HTMLElement)) throw new Error("no header");
  return row;
};

/** The element a view hands pierre's root its class for; patch-view-look.test.tsx reads the boxes. */
function rootOf(view: Element): Element {
  const root = document.createElement("div");
  root.className = view.getAttribute("data-class") ?? "";
  return root;
}

/** The box a view is drawn in, by its `fit`. */
const fitOf = (view: Element) => readPart(rootOf(view), "patch-view")?.fit;
const box = () => fitOf(screen.getByTestId("codeview"));

/** Opens `source` alone in the attachment viewer, as a page would, and waits for its diffs. */
async function openInViewer(source: ContentSource) {
  function Open() {
    const viewer = useAttachmentViewer();
    return (
      <button type="button" onClick={() => viewer?.open([source], 0)}>
        open
      </button>
    );
  }
  render(
    <ContentRenderers renderers={RENDERERS}>
      <AttachmentViewerProvider>
        <Open />
      </AttachmentViewerProvider>
    </ContentRenderers>,
  );
  fireEvent.click(screen.getByRole("button", { name: "open" }));
  const dialog = await screen.findByRole("dialog");
  await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
  const bar = dialog.querySelector("[data-slot=dialog-title-bar]");
  if (!(bar instanceof HTMLElement)) throw new Error("no title bar");
  return { dialog, bar };
}

/** Every element measures `height`, in a window 800px tall: past 1.5 times the cut at 600. */
function measure(height: number) {
  vi.spyOn(window, "innerHeight", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(
    height,
  );
}

/** Opens the files menu as Enter does, and returns its rows. */
async function openFiles(root: HTMLElement = document.body) {
  const trigger = [
    ...root.querySelectorAll<HTMLElement>("[data-slot=toolbar-menu]"),
  ].find((el) => /\d+ files/.test(el.textContent ?? ""));
  if (trigger === undefined) throw new Error("no files menu");
  fireEvent.keyDown(trigger, { key: "Enter" });
  await act(async () => {});
  const menu = await waitFor(() => {
    const el = document.querySelector("[data-slot=dropdown-menu-content]");
    if (!(el instanceof HTMLElement)) throw new Error("no files list");
    return el;
  });
  return { trigger, menu };
}

/** The CodeView item id the stand-in prints for a file's diff. */
const itemOf = (name: string) =>
  document.querySelector(`[data-diff='${name}']`)?.textContent;

afterEach(() => {
  vi.restoreAllMocks();
  scroll.scrolledTo = [];
});

describe("PatchView", () => {
  it("draws one diff per file, behind a height cap", async () => {
    render(
      <PatchView filename="x.patch" text={TWO_FILES} collapsible={false} />,
    );
    // The first render on a loaded machine comes to ~1 s, the default wait.
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]), {
      timeout: 3000,
    });
    // CodeView virtualizes against its own box; without the cap a 1 MB patch
    // laid out every line and froze the tab for 15 s.
    expect(box()).toBe("flow");
  });

  it("draws the diffs one screen tall, unscrolled, in a frame that may cut them", async () => {
    render(<PatchView filename="x.patch" text={TWO_FILES} />);
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
    expect(box()).toBe("clipped");
  });

  it("keeps each file's header pinned while the file scrolls under it", async () => {
    render(<PatchView filename="x.patch" text={TWO_FILES} />);
    const view = await screen.findByTestId("codeview");
    expect(view.dataset.stickyHeaders).toBe("");
  });

  it("lists the files with their counts and toggles Source", async () => {
    render(
      <PatchView filename="x.patch" text={TWO_FILES} collapsible={false} />,
    );
    const summary = await screen.findByRole("button", { name: /2 files/ });
    expect(summary.textContent).toContain("+3");
    expect(summary.textContent).toContain("−1");
    const { menu } = await openFiles();
    const row = within(menu).getByRole("menuitem", { name: /b\.ts/ });
    expect(row.getAttribute("title")).toBe("src/b.ts");
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "Escape",
    });
    await waitFor(() =>
      expect(
        document.querySelector("[data-slot=dropdown-menu-content]"),
      ).toBeNull(),
    );

    const source = screen.getByRole("button", { name: "Source" });
    fireEvent.click(source);
    expect(source.getAttribute("aria-pressed")).toBe("true");
    expect(diffs()).toEqual([]);
    await waitFor(() => expect(rawText()).toBe(drawn(TWO_FILES)));
    // A view's own command goes with its view.
    expect(screen.queryByRole("button", { name: /2 files/ })).toBeNull();
    fireEvent.click(source);
    expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]);
  });

  it("lists the files it cannot reach unchosen in a box its caller clipped", async () => {
    render(
      <PatchView
        filename="x.patch"
        text={TWO_FILES}
        fit="clipped"
        collapsible={false}
      />,
    );
    await screen.findByRole("button", { name: /2 files/ });
    const { menu } = await openFiles();
    const row = within(menu).getByRole("menuitem", { name: /b\.ts/ });
    expect(row.hasAttribute("data-disabled")).toBe(true);
    expect(box()).toBe("clipped");
  });

  it("lifts its frame's cut to jump to the file chosen", async () => {
    render(<PatchView filename="x.patch" text={TWO_FILES} />);
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
    expect(box()).toBe("clipped");
    const { menu } = await openFiles();
    fireEvent.click(within(menu).getByRole("menuitem", { name: /b\.ts/ }));
    await waitFor(() =>
      expect(scroll.scrolledTo).toEqual([
        { type: "item", id: itemOf("src/b.ts"), align: "start" },
      ]),
    );
    expect(box()).toBe("flow");
  });

  // Uncapped, the text grows to its last line: in a flush pane, which never
  // scrolls, the rest is out of reach, and in a document every line is laid
  // out and highlighted.
  it("draws Source in the box the diffs take", async () => {
    render(
      <PatchView filename="x.patch" text={TWO_FILES} collapsible={false} />,
    );
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
    fireEvent.click(screen.getByRole("button", { name: "Source" }));
    await waitFor(() => expect(rawText()).toBe(drawn(TWO_FILES)));
    expect(box()).toBe("flow");
  });

  it("draws Source one screen tall in a frame that may cut it, a long line scrolling sideways", async () => {
    render(<PatchView filename="x.patch" text={TWO_FILES} />);
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
    fireEvent.click(screen.getByRole("button", { name: "Source" }));
    await waitFor(() => expect(rawText()).toBe(drawn(TWO_FILES)));
    expect(box()).toBe("clipped");
    expect(
      readPart(rootOf(screen.getByTestId("codeview")), "patch-view-source"),
    ).not.toBeNull();
  });

  it("refuses a hunk whose counts do not add up, and says so", async () => {
    render(<PatchView filename="x.patch" text={SHORT_HUNK} invalidNote />);
    await screen.findByText("Not a valid patch — showing the text.");
    expect(diffs()).toEqual([]);
    await waitFor(() => expect(rawText()).toBe(drawn(SHORT_HUNK)));
  });

  it("draws text that is not a patch in the box the diffs would take", async () => {
    render(
      <PatchView
        filename="x.patch"
        text={SHORT_HUNK}
        invalidNote
        collapsible={false}
      />,
    );
    await screen.findByText("Not a valid patch — showing the text.");
    await waitFor(() => expect(rawText()).toBe(drawn(SHORT_HUNK)));
    expect(box()).toBe("flow");
  });

  it("calls text with no file in it invalid too", async () => {
    render(<PatchView filename="x.patch" text={"just notes\n"} invalidNote />);
    await screen.findByText("Not a valid patch — showing the text.");
  });
});

describe("the patch header", () => {
  it("prints the commit date as a <time> after the author", async () => {
    const dated = FORMAT_PATCH.replace(
      "Subject:",
      "Date: Tue, 1 Sep 2026 10:00:00 +0000\nSubject:",
    );
    render(<PatchView filename="x.patch" text={dated} />);
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts"]));
    const commit = document.querySelector('[data-item="commit-0"]');
    if (!(commit instanceof HTMLElement)) throw new Error("no commit item");
    const time = commit.querySelector("header time");
    expect(time?.textContent).toMatch(/2026/);
    expect(time?.previousSibling?.textContent).toBe(" · ");
  });

  it("draws a commit as one row over its message, mail headers and stat left to raw", async () => {
    render(<PatchView filename="x.patch" text={FORMAT_PATCH} />);
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts"]));
    await shown();
    const commit = document.querySelector('[data-item="commit-0"]');
    if (!(commit instanceof HTMLElement)) throw new Error("no commit item");
    const header = within(commit).getByRole("banner");
    expect(header.textContent).toContain("fix: say deux");
    expect(header.textContent).not.toContain("[PATCH]");
    expect(header.textContent).toContain("alice");
    expect(header.textContent).toContain("0000000");
    expect(commit.querySelector("[data-file]")?.textContent).toBe(
      "The body of the message.",
    );
    // pierre reserves this height for the row without measuring it, read back
    // off the box the row is drawn in: a row of any other height shifts every
    // item under it. On touch the row is a hit area tall.
    const row = header.firstElementChild as Element;
    expect(partCascaded(row, "height")).toBe(
      "var(--orz-patch-header-height, 36px)",
    );
    const box = screen.getByTestId("codeview");
    const root = rootOf(box);
    expect(partCascaded(root, "--orz-patch-header-height")).toBe("36px");
    expect(
      partCascaded(root, "--orz-patch-header-height", { touch: true }),
    ).toBe("var(--orz-spacing-touch, 36px)");
    // What pierre is told, read off the box: the pointer's 36px, which happy-dom
    // leaves the variable's fallback.
    expect(box.dataset.headerHeight).toBe("36");
  });

  it("names no commit for a bare diff command above a plain diff", async () => {
    render(
      <PatchView
        filename="x.diff"
        text={`diff -u a.txt b.txt\n${SHORT_HUNK.replace("-1,3 +1,3", "-1,2 +1,2")}`}
      />,
    );
    await waitFor(() => expect(diffs()).toEqual(["b.txt"]));
    expect(document.querySelector('[data-item^="commit-"]')).toBeNull();
  });
});

describe("patchContent", () => {
  it.each([
    ["a diff fence", { kind: "inline", text: "", lang: "diff" }],
    ["a Patch fence", { kind: "inline", text: "", lang: "Patch" }],
    ["a declared patch", { kind: "file", name: "x", mime: "text/x-diff" }],
    ["a .patch of generic type", { kind: "file", name: "fix.patch" }],
  ] satisfies [string, ContentSource][])("takes %s", (_, source) => {
    expect(patchContent.accepts(source, "document")).toBe(true);
    expect(patchContent.accepts(source, "viewer")).toBe(true);
  });

  it.each([
    ["another fence", { kind: "inline", text: "", lang: "ts" }],
    ["an untagged fence", { kind: "inline", text: "" }],
    [
      "a .patch declared as text",
      {
        kind: "file",
        name: "fix.patch",
        mime: "text/plain",
      },
    ],
  ] satisfies [string, ContentSource][])("refuses %s", (_, source) => {
    expect(patchContent.accepts(source, "document")).toBe(false);
  });

  it("draws the wait until the view arrives, when nothing fetched it ahead", async () => {
    // A copy is a renderer of its own, which nothing has fetched yet.
    const { container } = draw(
      { kind: "inline", text: TWO_FILES.trimEnd(), lang: "diff" },
      [{ ...patchContent }, codeContent],
    );
    expect(
      container.querySelector("[data-slot=content-loading]"),
    ).not.toBeNull();
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
  });

  it("draws a fence holding a patch as its diff, in a frame of its own named by its tag", async () => {
    draw({ kind: "inline", text: TWO_FILES.trimEnd(), lang: "diff" });
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
    await shown();
    const head = document.querySelector(
      "[data-slot=fence-frame] > [data-slot=content-header]",
    );
    expect(head?.contains(screen.getByText("diff"))).toBe(true);
    expect(screen.getByRole("button", { name: "Source" })).toBeTruthy();
    // The body runs edge to edge in the frame.
    const body = screen
      .getByTestId("codeview")
      .closest("[data-slot=content-collapse]");
    for (let el: Element = screen.getByTestId("codeview"); el !== body; ) {
      const parent = el.parentElement as Element;
      expect(parent.firstElementChild).toBe(el);
      expect(partCascaded(parent, "padding-top") ?? "0").toMatch(/^0/);
      el = parent;
    }
  });

  it("heads a fence from the first frame, its commands joining once it parses", async () => {
    render(
      <ContentRenderers renderers={RENDERERS}>
        <AttachmentViewerProvider>
          <Content
            source={{ kind: "inline", text: TWO_FILES, lang: "diff" }}
            placement="document"
          />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    const head = await waitFor(() => {
      const el = document.querySelector(
        "[data-slot=fence-frame] > [data-slot=content-header]",
      );
      if (!(el instanceof HTMLElement)) throw new Error("no header");
      return el;
    });
    const named = (el: Element) =>
      el.getAttribute("aria-label") ?? el.textContent;
    const commands = () =>
      [...head.querySelectorAll("[data-slot=toolbar-row] > button")]
        .map(named)
        .filter((name) => name !== "");
    expect(within(head).getByText("diff")).toBeTruthy();
    expect(commands().slice(-2)).toEqual(["Open in the viewer", "Copy"]);
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
    expect(commands()).toEqual([
      expect.stringMatching(/^2 files/),
      "Source",
      "Open in the viewer",
      "Copy",
    ]);
  });

  it("shows a one-file patch's counts after its name", async () => {
    draw({ kind: "inline", text: newFile("only.ts", 2), lang: "diff" });
    await waitFor(() => expect(diffs()).toEqual(["only.ts"]));
    const head = document.querySelector(
      "[data-slot=fence-frame] > [data-slot=content-header]",
    );
    expect(head?.textContent).toContain("+2");
    expect(
      within(head as HTMLElement).queryByRole("button", { name: /files/ }),
    ).toBeNull();
  });

  it("leaves a bare +/- snippet as code, without a complaint", async () => {
    draw({ kind: "inline", text: "-old\n+new", lang: "patch" });
    await waitFor(() => expect(rawText()).toBe("-old\n+new"));
    expect(diffs()).toEqual([]);
    expect(screen.queryByText(/Not a valid patch/)).toBeNull();
  });

  it("puts a patch card's controls in its title bar, nothing above the diffs", async () => {
    draw(patchFile("x.patch", TWO_FILES), [attachmentCard(), ...RENDERERS]);
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
    const bar = cardHeader();
    const source = within(bar).getByRole("button", { name: "Source" });
    const files = within(bar).getByRole("button", { name: /2 files/ });
    // Parts of the header's own row.
    const row = bar.querySelector("[data-slot=toolbar-row]");
    expect(source.parentElement).toBe(row);
    expect(row?.contains(files)).toBe(true);
    expect(source.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getAllByRole("button", { name: "Source" })).toHaveLength(1);
    expect(screen.queryByText("patch")).toBeNull();
    await shown();
    const codeview = screen.getByTestId("codeview");
    expect(fitOf(codeview)).toBe("clipped");
    // The diffs open the card's body: each box between is its parent's first.
    const body = codeview.closest("[data-slot=content-collapse]");
    expect(body).not.toBeNull();
    for (let el: Element = codeview; el !== body; ) {
      const parent = el.parentElement as Element;
      expect(parent.firstElementChild).toBe(el);
      el = parent;
    }
  });

  it("puts a patch's controls in the viewer's title bar", async () => {
    const { dialog, bar } = await openInViewer(patchFile("x.patch", TWO_FILES));
    expect(within(bar).getByRole("button", { name: "Source" })).toBeTruthy();
    expect(within(bar).getByRole("button", { name: /2 files/ })).toBeTruthy();
    expect(
      within(dialog).getAllByRole("button", { name: "Source" }),
    ).toHaveLength(1);
  });

  // The pane around a flush view never scrolls: the view has to.
  it("draws a patch's Source in the viewer in the pane's box, which scrolls", async () => {
    const { dialog, bar } = await openInViewer(patchFile("x.patch", TWO_FILES));
    fireEvent.click(within(bar).getByRole("button", { name: "Source" }));
    // A file is drawn without its final newline.
    await waitFor(() => expect(rawText()).toBe(drawn(TWO_FILES)));
    expect(fitOf(within(dialog).getByTestId("codeview"))).toBe("pane");
  });

  // The list is portalled out of the dialog, whose scroll lock cancels a
  // wheel or a swipe outside it; one that reaches the dialog through React's
  // tree, over something that can scroll, it lets through.
  it("leaves the viewer's file list to scroll under the dialog's scroll lock", async () => {
    const { bar } = await openInViewer(patchFile("x.patch", TWO_FILES));
    const { menu: list } = await openFiles(bar);
    // happy-dom lays nothing out: the list is made a scroller with room left.
    list.style.overflowY = "auto";
    Object.defineProperty(list, "scrollHeight", { value: 600 });
    Object.defineProperty(list, "clientHeight", { value: 200 });
    const row = within(list).getByRole("menuitem", { name: /b\.ts/ });
    const touch = (clientY: number) => ({
      touches: [{ clientX: 10, clientY }],
      changedTouches: [{ clientX: 10, clientY }],
    });
    // fireEvent answers false when the event was cancelled.
    expect(fireEvent.wheel(row, { deltaY: 100 })).toBe(true);
    expect(fireEvent.touchStart(row, touch(150))).toBe(true);
    expect(fireEvent.touchMove(row, touch(100))).toBe(true);
    // The lock is on: the same wheel over the page behind is cancelled.
    const behind = screen.getByRole("button", { name: "open", hidden: true });
    expect(fireEvent.wheel(behind, { deltaY: 100 })).toBe(false);
  });

  it("draws a patch a card cuts unscrolled, and lifts the card's cut to jump to a file", async () => {
    measure(1000);
    // No viewer, so the card expands in place.
    draw(patchFile("x.patch", TWO_FILES), [attachmentCard(), ...RENDERERS]);
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
    expect(box()).toBe("clipped");
    const bar = screen.getByRole("button", { name: "Show all" });
    const { menu } = await openFiles(cardHeader());
    fireEvent.click(within(menu).getByRole("menuitem", { name: /b\.ts/ }));
    await waitFor(() =>
      expect(scroll.scrolledTo).toEqual([
        { type: "item", id: itemOf("src/b.ts"), align: "start" },
      ]),
    );
    expect(box()).toBe("flow");
    expect(bar.textContent).toBe("Show less");
    expect(bar.getAttribute("aria-expanded")).toBe("true");
  });

  it("lifts a cut that would open the viewer in place, to jump to a file", async () => {
    measure(1000);
    render(
      <ContentRenderers renderers={RENDERERS}>
        <AttachmentViewerProvider>
          <Content
            source={{ kind: "inline", text: TWO_FILES, lang: "diff" }}
            placement="document"
          />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
    const bar = screen.getByRole("button", { name: "Show all in the viewer" });
    const { menu } = await openFiles();
    fireEvent.click(within(menu).getByRole("menuitem", { name: /b\.ts/ }));
    await waitFor(() => expect(scroll.scrolledTo).toHaveLength(1));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(bar.textContent).toBe("Show less");
  });

  it.each([
    ["its bar", "Show all in the viewer"],
    ["⤢", "Open in the viewer"],
  ])(
    "opens a tall patch fence in the viewer from %s, drawn in the pane",
    async (_, name) => {
      measure(1000);
      render(
        <ContentRenderers renderers={RENDERERS}>
          <AttachmentViewerProvider>
            <Content
              source={{ kind: "inline", text: TWO_FILES, lang: "diff" }}
              placement="document"
            />
          </AttachmentViewerProvider>
        </ContentRenderers>,
      );
      await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
      const bar = screen.getByRole("button", {
        name: "Show all in the viewer",
      });
      expect(bar.getAttribute("aria-haspopup")).toBe("dialog");
      fireEvent.click(screen.getByRole("button", { name }));
      const dialog = await screen.findByRole("dialog");
      await waitFor(() =>
        expect(fitOf(within(dialog).getByTestId("codeview"))).toBe("pane"),
      );
      // Still cut on the page behind.
      expect(bar.hasAttribute("aria-expanded")).toBe(false);
    },
  );

  it("expands a tall patch fence in place with no viewer, into a scroller", async () => {
    measure(1000);
    draw({ kind: "inline", text: TWO_FILES, lang: "diff" });
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
    expect(
      screen.queryByRole("button", { name: "Open in the viewer" }),
    ).toBeNull();
    const bar = screen.getByRole("button", { name: "Show all" });
    expect(bar.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(bar);
    expect(box()).toBe("flow");
  });

  it("never cuts a patch fence whose source says not to", async () => {
    measure(1000);
    draw({ kind: "inline", text: TWO_FILES, lang: "diff", collapse: false });
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
    expect(
      document.querySelector("[data-slot=content-collapse-bar]"),
    ).toBeNull();
    expect(box()).toBe("flow");
  });

  it("expands a patch fence in place inside the viewer, with no ⤢", async () => {
    measure(1000);
    const notes: ContentSource = {
      kind: "file",
      name: "notes.md",
      mime: "text/markdown",
      size: 1,
    };
    const doc: ContentRenderer = {
      name: "doc",
      accepts: (source) => source === notes,
      Component: () => (
        <Content
          source={{ kind: "inline", text: TWO_FILES, lang: "diff" }}
          placement="document"
        />
      ),
    };
    function Open() {
      const viewer = useAttachmentViewer();
      return (
        <button type="button" onClick={() => viewer?.open([notes], 0)}>
          open notes
        </button>
      );
    }
    render(
      <ContentRenderers renderers={[doc, ...RENDERERS]}>
        <AttachmentViewerProvider>
          <Open />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    fireEvent.click(screen.getByRole("button", { name: "open notes" }));
    const dialog = within(await screen.findByRole("dialog"));
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
    expect(
      dialog.queryByRole("button", { name: "Open in the viewer" }),
    ).toBeNull();
    const bar = dialog.getByRole("button", { name: "Show all" });
    expect(bar.getAttribute("aria-haspopup")).toBeNull();
    fireEvent.click(bar);
    expect(bar.getAttribute("aria-expanded")).toBe("true");
    expect(fitOf(dialog.getByTestId("codeview"))).toBe("flow");
  });

  it("frames a fence inside a document card, leaving the card's title bar alone", async () => {
    const doc: ContentRenderer = {
      name: "doc",
      accepts: (source) => source.kind === "file" && source.name === "notes.md",
      Component: () => (
        <Content
          source={{ kind: "inline", text: TWO_FILES, lang: "diff" }}
          placement="document"
        />
      ),
    };
    draw({ kind: "file", name: "notes.md", mime: "text/markdown", size: 1 }, [
      attachmentCard(),
      doc,
      ...RENDERERS,
    ]);
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
    expect(
      within(cardHeader()).queryByRole("button", { name: "Source" }),
    ).toBeNull();
    expect(screen.getByRole("button", { name: "Source" })).toBeTruthy();
  });

  it("copies from the frame it draws, and lends a card's title bar its Copy", async () => {
    const view = draw({ kind: "inline", text: TWO_FILES, lang: "diff" });
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
    expect(screen.getByRole("button", { name: "Copy" })).toBeTruthy();
    view.unmount();

    draw(patchFile("x.patch", TWO_FILES), [attachmentCard(), ...RENDERERS]);
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
    const copies = screen.getAllByRole("button", { name: "Copy" });
    expect(copies).toHaveLength(1);
    expect(cardHeader().contains(copies[0] ?? null)).toBe(true);
    // Its Source view has no Copy beside the text either.
    fireEvent.click(screen.getByRole("button", { name: "Source" }));
    expect(screen.getAllByRole("button", { name: "Copy" })).toHaveLength(1);
  });

  it("names a titled patch fence by its title, with a Download of it", async () => {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:x");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    draw({ kind: "inline", text: TWO_FILES, lang: "diff", title: "fix.patch" });
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
    const link = screen.getByRole("link", { name: "Download" });
    expect(link.getAttribute("download")).toBe("fix.patch");
    expect(screen.getByText("fix.patch").getAttribute("title")).toBe(
      "fix.patch",
    );
    expect(screen.queryByText("diff")).toBeNull();
  });

  it.each([
    ["⤢", "Open in the viewer"],
    ["its bar", "Show all in the viewer"],
  ])(
    "names a patch file with no bar lent it by the file, and opens that file in the viewer from %s",
    async (_, command) => {
      measure(1000);
      const file = {
        ...patchFile("fix.patch", TWO_FILES),
        url: "https://app.example/raw/fix.patch",
      };
      render(
        <ContentRenderers renderers={RENDERERS}>
          <AttachmentViewerProvider>
            <Content source={file} placement="document" />
          </AttachmentViewerProvider>
        </ContentRenderers>,
      );
      await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
      const head = document.querySelector(
        "[data-slot=fence-frame] > [data-slot=content-header]",
      );
      if (!(head instanceof HTMLElement)) throw new Error("no header");
      // A file is never named by a tag.
      const name = within(head).getByRole("link", { name: "fix.patch" });
      expect(name.getAttribute("href")).toBe(file.url);
      expect(within(head).queryByText("patch")).toBeNull();
      expect(head.textContent).toContain(formatSize(TWO_FILES.length));
      const download = within(head).getByRole("link", { name: "Download" });
      expect(download.getAttribute("href")).toBe(file.url);
      expect(download.getAttribute("download")).toBe("fix.patch");
      expect(within(head).getByRole("button", { name: "Copy" })).toBeTruthy();
      fireEvent.click(
        screen.getByRole(command === "Open in the viewer" ? "link" : "button", {
          name: command,
        }),
      );
      const dialog = await screen.findByRole("dialog");
      // The file itself, with its own type, rather than text taken out of it.
      const bar = dialog.querySelector("[data-slot=dialog-title-bar]");
      await waitFor(() => expect(bar?.textContent).toContain("fix.patch"));
      expect(dialog.textContent).toContain("text/x-patch");
    },
  );

  it("offers a patch file's Download from its downloadUrl, the name linking its url", async () => {
    measure(1000);
    const file = {
      ...patchFile("fix.patch", TWO_FILES),
      url: "https://app.example/view/fix.patch",
      downloadUrl: "https://app.example/download/fix.patch",
    };
    render(
      <ContentRenderers renderers={RENDERERS}>
        <AttachmentViewerProvider>
          <Content source={file} placement="document" />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
    const head = document.querySelector(
      "[data-slot=fence-frame] > [data-slot=content-header]",
    );
    if (!(head instanceof HTMLElement)) throw new Error("no header");
    expect(
      within(head)
        .getByRole("link", { name: "fix.patch" })
        .getAttribute("href"),
    ).toBe(file.url);
    expect(
      within(head).getByRole("link", { name: "Download" }).getAttribute("href"),
    ).toBe(file.downloadUrl);
  });

  it("frames a fence that is not a patch under the patch's header, with Copy", async () => {
    draw({ kind: "inline", text: "-old\n+new", lang: "patch" });
    await waitFor(() =>
      expect(document.querySelector("[data-file]")).not.toBeNull(),
    );
    const frame = document.querySelector("[data-slot=fence-frame]");
    expect(frame?.querySelector("[data-file]")).not.toBeNull();
    expect(
      frame?.querySelector("[data-slot=content-header]")?.textContent,
    ).toContain("patch");
    expect(screen.getAllByRole("button", { name: "Copy" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Source" })).toBeNull();
  });

  it("says so when a patch file is not one, above its numbered text", async () => {
    draw(patchFile("x.patch", "just notes\n"));
    await screen.findByText("Not a valid patch — showing the text.");
    await waitFor(() => expect(rawText()).toBe("just notes"));
  });
});

describe("a patch opened in the viewer from where it shows its text", () => {
  const pressed = (root: HTMLElement) =>
    within(root)
      .getByRole("button", { name: "Source" })
      .getAttribute("aria-pressed");
  const titleBarOf = (dialog: HTMLElement) =>
    dialog.querySelector("[data-slot=dialog-title-bar]") as HTMLElement;

  it("opens on the text a card shows, and pages to the next patch's diffs", async () => {
    const FILES = [
      patchFile("x.patch", TWO_FILES),
      patchFile("y.patch", TWO_FILES),
    ];
    render(
      <ContentRenderers renderers={[attachmentCard(), ...RENDERERS]}>
        <AttachmentViewerProvider
          group={(f) => ({ items: FILES, index: FILES.indexOf(f) })}
        >
          <Content source={FILES[0] as ContentSource} placement="document" />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
    const card = cardHeader();
    fireEvent.click(within(card).getByRole("button", { name: "Source" }));
    fireEvent.click(within(card).getByLabelText("Open in the viewer"));
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(pressed(titleBarOf(dialog))).toBe("true"));
    expect(dialog.querySelector("[data-diff]")).toBeNull();
    expect(dialog.querySelector("[data-file]")?.textContent).toBe(
      TWO_FILES.trimEnd(),
    );
    fireEvent.click(within(dialog).getByLabelText("Next attachment"));
    await waitFor(() =>
      expect(dialog.querySelectorAll("[data-diff]")).toHaveLength(2),
    );
    fireEvent.click(within(dialog).getByLabelText("Previous attachment"));
    await waitFor(() =>
      expect(dialog.querySelectorAll("[data-diff]")).toHaveLength(2),
    );
    expect(pressed(titleBarOf(dialog))).toBe("false");
  });

  it.each([
    ["⤢", () => screen.getByRole("button", { name: "Open in the viewer" })],
    [
      "the bar that shows it all there",
      () => screen.getByRole("button", { name: "Show all in the viewer" }),
    ],
  ])("opens on the text a fence shows, from %s", async (_, control) => {
    measure(1000);
    render(
      <ContentRenderers renderers={RENDERERS}>
        <AttachmentViewerProvider>
          <Content
            source={{ kind: "inline", text: TWO_FILES, lang: "diff" }}
            placement="document"
          />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
    fireEvent.click(screen.getByRole("button", { name: "Source" }));
    fireEvent.click(control());
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(pressed(titleBarOf(dialog))).toBe("true"));
    expect(dialog.querySelector("[data-diff]")).toBeNull();
  });

  it("opens on the diffs a fence shows", async () => {
    render(
      <ContentRenderers renderers={RENDERERS}>
        <AttachmentViewerProvider>
          <Content
            source={{ kind: "inline", text: TWO_FILES, lang: "diff" }}
            placement="document"
          />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    await waitFor(() => expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]));
    fireEvent.click(screen.getByRole("button", { name: "Open in the viewer" }));
    const dialog = await screen.findByRole("dialog");
    await waitFor(() =>
      expect(dialog.querySelectorAll("[data-diff]")).toHaveLength(2),
    );
    expect(pressed(titleBarOf(dialog))).toBe("false");
  });
});

describe("PatchView large files", () => {
  it("holds back a file past the line limit until asked", async () => {
    render(
      <PatchView
        filename="x.patch"
        text={`${TWO_FILES}${newFile("state.json", LARGE_DIFF_LINES + 1)}`}
      />,
    );
    await waitFor(() =>
      expect(diffs()).toEqual(["src/a.ts", "src/b.ts", "state.json"]),
    );
    expect(collapsedDiffs()).toEqual(["state.json"]);
    fireEvent.click(screen.getByRole("button", { name: "Load diff" }));
    expect(collapsedDiffs()).toEqual([]);
    expect(screen.queryByRole("button", { name: "Load diff" })).toBeNull();
  });

  it("draws a file at the limit in full", async () => {
    render(
      <PatchView
        filename="x.patch"
        text={`${TWO_FILES}${newFile("state.json", LARGE_DIFF_LINES)}`}
      />,
    );
    await waitFor(() =>
      expect(diffs()).toEqual(["src/a.ts", "src/b.ts", "state.json"]),
    );
    expect(collapsedDiffs()).toEqual([]);
  });

  it("never holds back the only file", async () => {
    render(
      <PatchView
        filename="x.patch"
        text={newFile("state.json", LARGE_DIFF_LINES + 1)}
      />,
    );
    await waitFor(() => expect(diffs()).toEqual(["state.json"]));
    expect(collapsedDiffs()).toEqual([]);
  });
});

describe("PatchView folding files", () => {
  it("folds a file from its header and unfolds it again", async () => {
    render(<PatchView filename="x.patch" text={TWO_FILES} />);
    const collapse = await screen.findByRole("button", {
      name: "Collapse src/a.ts",
    });
    expect(collapse.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(collapse);
    expect(collapsedDiffs()).toEqual(["src/a.ts"]);
    const expand = screen.getByRole("button", { name: "Expand src/a.ts" });
    expect(expand).toBe(collapse);
    expect(expand.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(expand);
    expect(collapsedDiffs()).toEqual([]);
  });

  it("gives the only file nothing to fold", async () => {
    render(<PatchView filename="x.patch" text={newFile("only.ts", 2)} />);
    await waitFor(() => expect(diffs()).toEqual(["only.ts"]));
    expect(screen.queryByRole("button", { name: /Collapse/ })).toBeNull();
  });

  it("unfolds a folded file the file list jumps to", async () => {
    render(
      <PatchView filename="x.patch" text={TWO_FILES} collapsible={false} />,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Collapse src/b.ts" }),
    );
    expect(collapsedDiffs()).toEqual(["src/b.ts"]);
    const { menu } = await openFiles();
    fireEvent.click(within(menu).getByRole("menuitem", { name: /b\.ts/ }));
    expect(collapsedDiffs()).toEqual([]);
  });

  it("treats a large file's chevron like Load diff", async () => {
    render(
      <PatchView
        filename="x.patch"
        text={`${TWO_FILES}${newFile("state.json", LARGE_DIFF_LINES + 1)}`}
      />,
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Expand state.json" }),
    );
    expect(collapsedDiffs()).toEqual([]);
    expect(screen.queryByRole("button", { name: "Load diff" })).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Collapse state.json" }),
    );
    expect(collapsedDiffs()).toEqual(["state.json"]);
    expect(screen.getByRole("button", { name: "Load diff" })).toBeTruthy();
  });

  it("scrolls back to a file's header when folding it from partway down", async () => {
    render(
      <PatchView filename="x.patch" text={TWO_FILES} collapsible={false} />,
    );
    const collapse = await screen.findByRole("button", {
      name: "Collapse src/a.ts",
    });
    const a = document.querySelector("[data-diff='src/a.ts']")?.textContent;
    if (a == null) throw new Error("src/a.ts is not drawn");
    scroll.itemTops = new Map([[a, 0]]);
    scroll.scrolledTo = [];

    scroll.top = 0;
    fireEvent.click(collapse);
    fireEvent.click(screen.getByRole("button", { name: "Expand src/a.ts" }));
    expect(scroll.scrolledTo).toEqual([]);

    scroll.top = 120;
    fireEvent.click(screen.getByRole("button", { name: "Collapse src/a.ts" }));
    expect(scroll.scrolledTo).toEqual([
      { type: "item", id: a, align: "start" },
    ]);
    expect(collapsedDiffs()).toEqual(["src/a.ts"]);
  });

  it("does not scroll clipped diffs back", async () => {
    render(<PatchView filename="x.patch" text={TWO_FILES} />);
    const collapse = await screen.findByRole("button", {
      name: "Collapse src/a.ts",
    });
    const a = document.querySelector("[data-diff='src/a.ts']")?.textContent;
    if (a == null) throw new Error("src/a.ts is not drawn");
    scroll.itemTops = new Map([[a, 0]]);
    scroll.scrolledTo = [];
    scroll.top = 120;
    fireEvent.click(collapse);
    expect(scroll.scrolledTo).toEqual([]);
    expect(collapsedDiffs()).toEqual(["src/a.ts"]);
  });

  it("keeps what was folded across the Source view", async () => {
    render(<PatchView filename="x.patch" text={TWO_FILES} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Collapse src/a.ts" }),
    );
    const source = screen.getByRole("button", { name: "Source" });
    fireEvent.click(source);
    fireEvent.click(source);
    expect(collapsedDiffs()).toEqual(["src/a.ts"]);
  });

  it("starts a different patch with every file unfolded", async () => {
    const other = TWO_FILES.replaceAll("src/", "lib/");
    function Swap() {
      const [text, setText] = useState(TWO_FILES);
      return (
        <>
          <button type="button" onClick={() => setText(other)}>
            swap
          </button>
          <PatchView filename="x.patch" text={text} />
        </>
      );
    }
    render(<Swap />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Collapse src/a.ts" }),
    );
    expect(collapsedDiffs()).toEqual(["src/a.ts"]);
    fireEvent.click(screen.getByRole("button", { name: "swap" }));
    await waitFor(() => expect(diffs()).toEqual(["lib/a.ts", "lib/b.ts"]));
    expect(collapsedDiffs()).toEqual([]);
  });
});

describe("a patch before its diffs are drawn", () => {
  const ROWS = [
    sel("orz-patch-view-stand-in-header"),
    sel("orz-patch-view-stand-in-message"),
    sel("orz-code-block-diff-gap"),
    sel("orz-code-block-diff-line"),
    sel("orz-code-block-diff-end"),
  ].join(", ");

  /** The stand-in's rows as a reader sees them, a header's text or a line's. */
  const rows = () =>
    [...(standIn()?.querySelectorAll(ROWS) ?? [])].map((node) =>
      (node.textContent ?? "").replace(/\n$/, ""),
    );

  it("is drawn as them from its first frame: headers, gaps, lines and message", () => {
    const later = `${FORMAT_PATCH.replace("@@ -1,3 +1,3 @@", "@@ -9,3 +9,3 @@")}`;
    render(<PatchView filename="x.patch" text={later} />);
    const [commit, message, name, gap, ...lines] = rows();
    expect(commit).toContain("fix: say deux");
    expect(message).toBe("The body of the message.");
    expect(name).toContain("src/a.ts");
    expect(gap).toBe("8 unmodified lines");
    expect(lines).toEqual(["one", "two", "deux", "three"]);
  });

  it("waits for the reader to come near, unless it is eager", async () => {
    // One that never reports: the reader stays away.
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe() {}
        unobserve() {}
      },
    );
    const away = render(<PatchView filename="x.patch" text={TWO_FILES} />);
    // Long enough for the parse, whose commands join the header all the same.
    await within(away.container).findByRole("button", { name: "Source" });
    expect(screen.queryByTestId("codeview")).toBeNull();
    expect(standIn()).not.toBeNull();
    away.unmount();
    render(<PatchView filename="x.patch" text={TWO_FILES} eager />);
    await shown();
    expect(diffs()).toEqual(["src/a.ts", "src/b.ts"]);
    vi.unstubAllGlobals();
  });

  it("is written whole by a server, headed and in lines", () => {
    const long = `--- a.ts\n+++ a.ts\n@@ -0,0 +1,900 @@\n${"+line\n".repeat(900)}`;
    const root = document.createElement("div");
    root.innerHTML = renderToString(
      <PatchView filename="x.patch" text={long} />,
    );
    document.body.append(root);
    expect(rows()).toHaveLength(901);
    root.remove();
    render(<PatchView filename="x.patch" text={long} />);
    // In a browser the capped box needs only what fills it.
    expect(rows()).toHaveLength(501);
  });

  it("folds a large file among others to its header row", () => {
    const over = LARGE_DIFF_LINES + 1;
    const large = `--- gen.ts\n+++ gen.ts\n@@ -0,0 +1,${over} @@\n${"+x\n".repeat(over)}`;
    const small = "--- b.ts\n+++ b.ts\n@@ -1 +1 @@\n-a\n+b\n";
    render(<PatchView filename="x.patch" text={large + small} />);
    const [folded, name, ...lines] = rows();
    expect(folded).toContain("Load diff");
    expect(name).toContain("b.ts");
    expect(lines).toEqual(["a", "b"]);
  });

  it("says at once that a file is no patch, and shows its numbered text", () => {
    render(
      <PatchView
        filename="x.patch"
        text={"just notes\n"}
        lineNumbers
        invalidNote
      />,
    );
    expect(
      screen.getByText("Not a valid patch — showing the text."),
    ).not.toBeNull();
    expect(standIn()).toBeNull();
    expect(document.querySelector("pre[aria-hidden]")?.textContent).toBe("1");
  });
});
