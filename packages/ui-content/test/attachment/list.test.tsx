import { Button } from "@orz/ui/components/button";
import { formatTimestamp } from "@orz/ui/components/timestamp";
import { ToolbarButton, ToolbarLabel } from "@orz/ui/components/toolbar";
import { readPart, sel } from "@orz/ui/names";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { DownloadIcon } from "lucide-react";
import { afterEach, describe, expect, it } from "vitest";
import { buttonCascaded, buttonPx, px } from "../../../ui/test/button-css.ts";
import { drawnIconSize } from "../../../ui/test/icon-size.ts";
import { drawn, partCascaded, putAway } from "../../../ui/test/part-css.ts";
import { stubToolbarLayout } from "../../../ui/test/stub-toolbar-layout.ts";
import {
  type AttachmentItem,
  AttachmentList,
  type AttachmentListProps,
  AttachmentViewerProvider,
  type AttachmentViewerProviderProps,
  imageContent,
} from "../../src/attachment/index.ts";
import { ContentRenderers } from "../../src/index.ts";
import { readPart as readOwn } from "../../src/names.ts";
import { stubText } from "./fixtures.tsx";

// A Button draws from its CSS: what a coarse pointer gets is read from its cascade
// (button-css.ts), the ::after its hit area.
const TOUCH = { touch: true } as const;
const AFTER = { touch: true, after: true } as const;

/**
 * The folded list: a long list shows its newest five and hides the head
 * behind one toggle. The list itself stays ascending — the fold moves, not
 * the order — so the numbers below are about which end of the array survives.
 */

const RENDERERS = [imageContent()];

const shot = (n: number): AttachmentItem => ({
  kind: "file",
  key: n,
  name: `shot-${n}.png`,
  mime: "image/png",
  size: 512,
  url: `https://app.example/files/${n}/shot-${n}.png`,
  // Ascending, one minute apart.
  createdAt: `2026-09-01T00:0${n}:00Z`,
});

const shots = (count: number) =>
  Array.from({ length: count }, (_, i) => shot(i + 1));

function draw(
  items: AttachmentItem[],
  props: Omit<AttachmentViewerProviderProps, "children"> = {},
) {
  return render(
    <ContentRenderers renderers={RENDERERS}>
      <AttachmentViewerProvider {...props}>
        <AttachmentList items={items} id="attachments" />
      </AttachmentViewerProvider>
    </ContentRenderers>,
  );
}

const names = (container: HTMLElement) =>
  [...container.querySelectorAll("li")].map(
    (li) => li.querySelector("span")?.textContent,
  );

describe("the attachment list folds a long list", () => {
  it("keeps the newest five and hides the head behind a toggle", () => {
    const { container } = draw(shots(8));
    expect(container.querySelectorAll("li")).toHaveLength(5);
    // The tail, in the list's own order — not the head, and not reversed.
    expect(names(container)).toEqual([
      "shot-4.png",
      "shot-5.png",
      "shot-6.png",
      "shot-7.png",
      "shot-8.png",
    ]);

    // Above the list, where it reads as a continuation of the header rather
    // than as a ninth row.
    const toggle = screen.getByTestId("attachment-fold-toggle");
    const list = container.querySelector("ul") as HTMLUListElement;
    expect(
      toggle.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(toggle.textContent).toContain("Show 3 more");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  });

  it("expands in place and folds back", () => {
    const { container } = draw(shots(8));
    const toggle = screen.getByTestId("attachment-fold-toggle");

    fireEvent.click(toggle);
    expect(container.querySelectorAll("li")).toHaveLength(8);
    expect(names(container)[0]).toBe("shot-1.png");
    expect(toggle.textContent).toContain("Show less");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(toggle);
    expect(container.querySelectorAll("li")).toHaveLength(5);
    expect(toggle.textContent).toContain("Show 3 more");
  });

  it("leaves seven files alone — folding them would save nothing", () => {
    const { container } = draw(shots(7));
    expect(container.querySelectorAll("li")).toHaveLength(7);
    expect(screen.queryByTestId("attachment-fold-toggle")).toBeNull();
  });

  it("opens the viewer on the file that was clicked, not on its row number", () => {
    const { container } = draw(shots(8));
    // Folded, the first row is the list's fourth file. A viewer paging from
    // index 0 would open shot-1.png, which is not even on screen.
    fireEvent.click(container.querySelector("li a") as HTMLAnchorElement);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading").textContent).toBe("shot-4.png");
    expect(within(dialog).getByText("4 / 8")).toBeTruthy();
  });

  it("prints each file's upload time", () => {
    const { container } = draw(shots(3));
    const row = container.querySelector("li") as HTMLLIElement;
    const stamp = row.querySelector("time") as HTMLTimeElement;
    expect(stamp.getAttribute("datetime")).toBe("2026-09-01T00:01:00.000Z");
    expect(stamp.textContent).toBe(formatTimestamp("2026-09-01T00:01:00Z"));
    expect(stamp.getAttribute("title")).toMatch(/:01:00/);
  });

  it("renders nothing for an empty list", () => {
    const { container } = draw([]);
    expect(container.querySelector("section")).toBeNull();
  });

  it("carries the header, count and jump target", () => {
    const { container } = draw(shots(2));
    const section = container.querySelector("section");
    expect(section?.id).toBe("attachments");
    expect(section?.firstElementChild?.textContent).toBe("Attachments2");
  });
});

const hrefs = (root: Element) =>
  [...root.querySelectorAll("a")].map((a) => a.getAttribute("href"));

const ROWS: AttachmentItem[] = [
  {
    kind: "file",
    key: 1,
    name: "demo.html",
    mime: "text/html",
    size: 512,
    url: "https://app.example/files/1/demo.html",
  },
  {
    kind: "file",
    key: 2,
    name: "archive.zip",
    mime: "application/zip",
    size: 512,
    url: "https://app.example/files/2/archive.zip",
  },
];

/** An app with a separate inline-view URL for the types a tab renders. */
const viewHref: AttachmentViewerProviderProps["viewHref"] = (f) =>
  f.mime?.startsWith("text/") && f.url
    ? f.url.replace("/files/", "/view/")
    : undefined;

describe("attachment list rows", () => {
  it("points a viewable row at viewHref and keeps a download action beside it", () => {
    const { container } = draw(ROWS, { viewHref });
    const row = container.querySelector("li") as HTMLLIElement;
    expect(hrefs(row)).toEqual([
      "https://app.example/view/1/demo.html",
      "https://app.example/files/1/demo.html",
    ]);
    const download = row.querySelector("a[download]") as HTMLAnchorElement;
    expect(download.getAttribute("download")).toBe("demo.html");
    expect(download.getAttribute("aria-label")).toBe("download demo.html");
    // An icon button, with its hit area and its room on touch, that is still a link.
    expect(download.dataset.slot).toBe("button");
    expect(readPart(download, "button")?.size).toBe("icon-sm");
    expect(buttonCascaded(download, "contain", TOUCH)).toBe("layout");
    expect(buttonCascaded(download, "content", AFTER)).toBe('""');
    for (const side of ["min-width", "min-height"])
      expect(buttonPx(download, side, AFTER), side).toBe(
        px("var(--orz-spacing-touch)"),
      );
  });

  it("points a row viewHref leaves out at url", () => {
    const { container } = draw(ROWS, { viewHref });
    const row = container.querySelectorAll("li")[1] as HTMLLIElement;
    expect(hrefs(row)).toEqual([
      "https://app.example/files/2/archive.zip",
      "https://app.example/files/2/archive.zip",
    ]);
  });

  it("leaves a click on a row the viewer cannot draw to the browser", () => {
    const { container } = draw(ROWS);
    const row = container.querySelectorAll("li")[1] as HTMLLIElement;
    expect(fireEvent.click(row.querySelector("a") as HTMLAnchorElement)).toBe(
      true,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("attachment list rows with no address", () => {
  const load = async () => "notes";
  const notes = (n: number): AttachmentItem => ({
    kind: "file",
    key: n,
    name: `notes-${n}.txt`,
    size: 10,
    load,
  });

  function drawBare(items: AttachmentItem[]) {
    return render(
      <ContentRenderers renderers={[stubText]}>
        <AttachmentViewerProvider>
          <AttachmentList items={items} />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
  }

  it("draws a row the viewer can draw as a button, which opens the viewer at its place", () => {
    drawBare([notes(1), notes(2)]);
    expect(screen.queryByRole("link")).toBeNull();
    const row = screen.getByRole("button", { name: /^notes-2\.txt/ });
    expect(row.getAttribute("type")).toBe("button");
    row.focus();
    expect(document.activeElement).toBe(row);

    fireEvent.click(row);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading").textContent).toBe("notes-2.txt");
    expect(within(dialog).getByText("2 / 2")).toBeTruthy();
  });

  it("leaves a row the viewer cannot draw inert", () => {
    const { container } = drawBare([
      { kind: "file", key: 1, name: "bundle.zip", size: 10, load },
      // Text whose size is not known yet.
      { kind: "file", key: 2, name: "later.txt", load },
    ]);
    expect(screen.queryByRole("button")).toBeNull();
    const anchors = [...container.querySelectorAll("li a")];
    expect(anchors.map((a) => a.hasAttribute("href"))).toEqual([false, false]);
    fireEvent.click(anchors[1] as HTMLAnchorElement);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("the attachment list's row actions", () => {
  it("draws each row's actions after its download link", () => {
    const { container } = render(
      <ContentRenderers renderers={RENDERERS}>
        <AttachmentViewerProvider>
          <AttachmentList
            items={shots(2)}
            actions={(item) => (
              <button type="button" aria-label={`delete ${item.name}`} />
            )}
          />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    const rows = [...container.querySelectorAll("li")];
    expect(
      rows.map((li) => li.lastElementChild?.getAttribute("aria-label")),
    ).toEqual(["delete shot-1.png", "delete shot-2.png"]);
  });
});

describe("the attachment list's upload time", () => {
  it("is a <time> carrying the instant it prints", () => {
    const { container } = draw(shots(1));
    const time = container.querySelector("li time");
    expect(time?.getAttribute("dateTime")).toBe("2026-09-01T00:01:00.000Z");
  });
});

const patch = (n: number): AttachmentItem => ({
  kind: "file",
  key: `p${n}`,
  name: `000${n}-fix.patch`,
  mime: "application/octet-stream",
  size: 512,
  url: `https://app.example/files/p${n}/000${n}-fix.patch`,
});

function drawWith(
  items: AttachmentItem[],
  props: Omit<AttachmentListProps, "items">,
) {
  return render(
    <ContentRenderers renderers={RENDERERS}>
      <AttachmentViewerProvider>
        <AttachmentList items={items} {...props} />
      </AttachmentViewerProvider>
    </ContentRenderers>,
  );
}

describe("the attachment list's actions on every file", () => {
  it("ends the header of a list that selects nothing with them, given every file", () => {
    const { container } = drawWith(shots(2), {
      listActions: (items) => (
        <button type="button">
          Download {items.map((item) => item.name).join(", ")}
        </button>
      ),
    });
    const button = screen.getByRole("button", {
      name: "Download shot-1.png, shot-2.png",
    });
    const header = container.querySelector("section > div");
    expect(header?.contains(button)).toBe(true);
    const actions = button.parentElement as HTMLElement;
    expect(actions.dataset.slot).toBe("attachment-list-actions");
    expect(partCascaded(actions, "margin-left")).toBe("auto");
  });

  it("draws no room for them when there are none", () => {
    const { container } = drawWith(shots(2), { listActions: () => null });
    expect(
      container.querySelector("[data-slot=attachment-list-actions]"),
    ).toBeNull();
  });
});

describe("an unfolded attachment list", () => {
  it("keeps every row and draws no toggle", () => {
    const { container } = drawWith(shots(10), { fold: false });
    expect(container.querySelectorAll("li")).toHaveLength(10);
    expect(screen.queryByTestId("attachment-fold-toggle")).toBeNull();
  });
});

describe("attachment thumbnails", () => {
  // A series in the order a message carries it: a screenshot between two
  // patches.
  const series = [patch(1), shot(1), patch(2)];

  it("draws images under the rows, not as rows", () => {
    const { container } = drawWith(series, { thumbnails: true });
    expect(names(container)).toEqual(["0001-fix.patch", "0002-fix.patch"]);
    const thumbnail = container.querySelector("img") as HTMLImageElement;
    expect(thumbnail.closest("li")).toBeNull();
    expect(thumbnail.getAttribute("src")).toBe(shot(1).url);
    expect(
      container.querySelector('a[download="shot-1.png"]')?.closest("li"),
    ).toBeNull();
  });

  it("opens the viewer at the image's place in the whole list", () => {
    const { container } = drawWith(series, { thumbnails: true });
    const thumbnail = container.querySelector("img") as HTMLImageElement;
    fireEvent.click(thumbnail.closest("a") as HTMLAnchorElement);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading").textContent).toBe("shot-1.png");
    expect(within(dialog).getByText("2 / 3")).toBeTruthy();
  });

  it("leaves images as rows when not asked", () => {
    const { container } = drawWith(series, {});
    expect(names(container)).toEqual([
      "0001-fix.patch",
      "shot-1.png",
      "0002-fix.patch",
    ]);
  });
});

describe("a selectable attachment list", () => {
  const box = (name: string) => screen.getByRole("checkbox", { name });
  const checked = (name: string) =>
    box(name).getAttribute("aria-checked") === "true";
  const status = () => screen.getByRole("status").textContent;

  it("draws no checkbox unless asked", () => {
    drawWith(shots(3), {});
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("puts each row's checkbox in its icon's place", () => {
    const { container } = drawWith(shots(3), { selectable: true });
    const slot = box("select shot-1.png").closest(
      "[data-slot=select-slot]",
    ) as HTMLElement;
    expect(slot.querySelector("[data-slot=select-slot-icon] svg")).toBeTruthy();
    // The row's link no longer leads with an icon of its own.
    const link = container.querySelector("li a") as HTMLAnchorElement;
    expect(link.querySelector(":scope > svg")).toBeNull();
    expect(slot.hasAttribute("data-revealed")).toBe(false);
    fireEvent.pointerEnter(slot.closest("li") as HTMLElement, {
      pointerType: "mouse",
    });
    expect(slot.hasAttribute("data-revealed")).toBe(true);
  });

  it("selects a row, then a range with Shift, and counts them in the header", () => {
    const { container } = drawWith(shots(4), { selectable: true });
    expect(status()).toBe("");
    fireEvent.click(box("select shot-1.png"));
    fireEvent.click(box("select shot-3.png"), { shiftKey: true });
    expect(status()).toBe("3 selected");
    expect(checked("select shot-2.png")).toBe(true);
    expect(checked("select shot-4.png")).toBe(false);
    const rows = [...container.querySelectorAll("li")];
    expect(rows.map((row) => row.hasAttribute("data-selected"))).toEqual([
      true,
      true,
      true,
      false,
    ]);
    expect(
      container.querySelector("section")?.hasAttribute("data-selecting"),
    ).toBe(true);
  });

  it("selects every file, folded ones too, from the header's box", () => {
    drawWith(shots(8), { selectable: true });
    fireEvent.click(box("Select all"));
    expect(status()).toBe("8 selected");
    fireEvent.click(box("Select all"));
    expect(status()).toBe("");
  });

  it("hands the selected files to the app's actions", () => {
    const seen: string[][] = [];
    drawWith(shots(3), {
      selectable: true,
      selectionActions: (items) => {
        seen.push(items.map((item) => item.name));
        return <button type="button">Delete {items.length}</button>;
      },
    });
    expect(screen.queryByRole("button", { name: /^Delete/ })).toBeNull();
    fireEvent.click(box("select shot-2.png"));
    expect(screen.getByRole("button", { name: "Delete 1" })).toBeTruthy();
    expect(seen.at(-1)).toEqual(["shot-2.png"]);
  });

  it("holds the actions on every file while none is selected, and the selection's after", () => {
    drawWith(shots(3), {
      selectable: true,
      listActions: (items) => (
        <button type="button">Download all {items.length}</button>
      ),
      selectionActions: (items) => (
        <button type="button">Download {items.length}</button>
      ),
    });
    expect(screen.getByRole("button", { name: "Download all 3" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Download \d/ })).toBeNull();
    fireEvent.click(box("select shot-2.png"));
    expect(screen.queryByRole("button", { name: /^Download all/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Download 1" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear selection" }));
    expect(screen.getByRole("button", { name: "Download all 3" })).toBeTruthy();
  });

  it("lays its header out as a toolbar: the title in an item that takes the room left, the actions in the row itself", () => {
    const { container } = drawWith(shots(3), {
      selectable: true,
      title: "Files",
      listActions: () => (
        <ToolbarButton aria-label="Download all">
          <DownloadIcon />
        </ToolbarButton>
      ),
    });
    const title = screen.getByText("Files");
    const item = title.closest("[data-slot=toolbar-item]");
    expect(item?.textContent).toBe("Files3");
    expect(
      screen.getByRole("button", { name: "Download all" }).parentElement
        ?.dataset.slot,
    ).toBe("toolbar-row");
    expect(
      container.querySelector("[data-slot=attachment-list-actions]"),
    ).toBeNull();
  });

  it("follows the selection the app holds", () => {
    const changes: AttachmentItem["key"][][] = [];
    drawWith(shots(3), {
      selectable: true,
      selected: [2],
      onSelectedChange: (keys) => changes.push(keys),
    });
    expect(checked("select shot-2.png")).toBe(true);
    fireEvent.click(box("select shot-3.png"));
    expect(changes).toEqual([[2, 3]]);
  });

  it("selects every row a drag down the boxes crosses, under the item's own keys", () => {
    const changes: AttachmentItem["key"][][] = [];
    const { container } = drawWith(shots(4), {
      selectable: true,
      onSelectedChange: (keys) => changes.push(keys),
    });
    const rows = [...container.querySelectorAll("li")];
    // No layout here: the pointer's y picks the row, 30px each.
    Object.defineProperty(document, "elementsFromPoint", {
      configurable: true,
      value: (_x: number, y: number) => {
        const row = rows[Math.floor(y / 30)];
        return row ? [row] : [];
      },
    });
    fireEvent.pointerDown(box("select shot-1.png"), {
      pointerId: 1,
      pointerType: "mouse",
      button: 0,
      clientX: 5,
      clientY: 15,
    });
    act(() => {
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 1,
          clientX: 5,
          clientY: 75,
        }),
      );
      window.dispatchEvent(new PointerEvent("pointerup", { pointerId: 1 }));
    });
    Reflect.deleteProperty(document, "elementsFromPoint");
    expect(changes.at(-1)).toEqual([1, 2, 3]);
    expect(status()).toBe("3 selected");
  });

  it("gives a thumbnail a checkbox of its own", () => {
    drawWith([shot(1), shot(2)], { selectable: true, thumbnails: true });
    fireEvent.click(box("select shot-2.png"));
    expect(status()).toBe("1 selected");
  });
});

describe("an attachment list's look", () => {
  const slot = (root: ParentNode, name: string) =>
    root.querySelector(`[data-slot=${name}]`) as HTMLElement;

  // A document it stands in gives a list its markers and margins, a link its underline.
  it("says what a document would otherwise draw on its list and its links", () => {
    const { container } = drawWith([shot(1), shot(2)], { thumbnails: false });
    const list = slot(container, "attachment-list-rows");
    expect(partCascaded(list, "list-style-type")).toBe("none");
    expect(partCascaded(list, "padding-left")).toBe(
      drawn("attachment-list-rows", "p-0", "padding-left"),
    );
    for (const name of ["rows", "row"])
      expect(
        partCascaded(slot(container, `attachment-list-${name}`), "margin-top"),
        name,
      ).toBe(drawn("attachment-list-rows", "m-0", "margin-top"));
    expect(
      partCascaded(
        slot(container, "attachment-list-link"),
        "text-decoration-line",
      ),
    ).toBe("none");
  });

  it("is a groove as a frame, and as a card one block that opens into one", () => {
    const groove = (el: Element) =>
      ["background-color", "border-radius"].map((property) =>
        partCascaded(el, property),
      );
    const { container, unmount } = drawWith(shots(1), {});
    const frame = slot(container, "attachment-list");
    expect(readOwn(frame, "attachment-list")).toEqual({ variant: "frame" });
    const cut = [
      "var(--orz-color-groove)",
      "calc(var(--orz-radius-surface) + var(--orz-spacing-lip))",
    ];
    expect(groove(frame)).toEqual(cut);
    unmount();
    const card = slot(
      drawWith(shots(1), { variant: "card" }).container,
      "card",
    );
    expect(partCascaded(card, "row-gap") ?? partCascaded(card, "gap")).toBe(
      drawn("card", "gap-0", "gap"),
    );
    expect(groove(card)).toEqual([
      "var(--orz-card)",
      "var(--orz-radius-surface)",
    ]);
    const room = partCascaded(card, "padding-top");
    fireEvent.click(slot(card, "attachment-list-toggle"));
    expect(groove(card)).toEqual(cut);
    // The header stays where it was as the card opens round it.
    expect(partCascaded(card, "padding-top")).toBe(room);
  });

  // A box inside a rounded box takes its corner less the room between the two (UI-625).
  it("rounds what lies on its floor as a block there is, whichever way it is drawn", () => {
    const corner = (el: Element) => partCascaded(el, "border-top-left-radius");
    const { container, unmount } = drawWith(shots(9), {});
    expect(corner(slot(container, "attachment-list-fold"))).toBe(
      "var(--orz-radius-surface)",
    );
    unmount();
    const card = slot(
      drawWith(shots(1), { variant: "card" }).container,
      "card",
    );
    const header = slot(card, "card-header");
    // Closed, the card's own corner is a block's.
    expect(corner(header)).toBe("var(--orz-radius-item)");
    fireEvent.click(slot(card, "attachment-list-toggle"));
    expect(corner(header)).toBe("var(--orz-radius-surface)");
    expect(partCascaded(header, "border-radius", { pseudo: "::after" })).toBe(
      "inherit",
    );
  });

  it("lays its files in the groove as one run, round at its two ends", () => {
    const { container } = drawWith(shots(3), {});
    const rows = [
      ...container.querySelectorAll("[data-slot=attachment-list-row]"),
    ];
    const corners = rows.map((row) =>
      ["top-left", "bottom-left"].map((corner) =>
        partCascaded(row, `border-${corner}-radius`),
      ),
    );
    const [round, square] = [
      "var(--orz-radius-surface)",
      "min(var(--orz-radius-chip), 2px)",
    ];
    expect(corners).toEqual([
      [round, square],
      [square, square],
      [square, round],
    ]);
  });

  it("sinks the row whose name is held, and rings it whole for the keyboard", () => {
    const { container } = drawWith(shots(2), {});
    const row = slot(container, "attachment-list-row");
    const link = slot(container, "attachment-list-link");
    expect(partCascaded(row, "background-color")).toBe("var(--orz-card)");
    link.setAttribute("data-active", "");
    expect(partCascaded(row, "background-color")).toBe(
      "var(--orz-color-pressed)",
    );
    link.removeAttribute("data-active");
    expect(partCascaded(row, "outline-width")).toBeUndefined();
    link.setAttribute("data-focus-visible", "");
    expect(partCascaded(row, "outline-width")).toBe(
      drawn("attachment-list-row", "focus-ring-inset", "outline-width"),
    );
  });

  it("makes a row the touch spacing tall under a finger, and leaves its time out below sm", () => {
    const { container } = drawWith(shots(1), {});
    const row = slot(container, "attachment-list-row");
    expect(partCascaded(row, "min-height")).toBeUndefined();
    expect(px(partCascaded(row, "min-height", TOUCH) as string)).toBe(36);
    const time = slot(container, "timestamp");
    expect(putAway(time)).toBe(true);
    expect(putAway(time, { width: "sm" })).toBe(false);
  });

  it("holds a thumbnail's picture in a box of its own, on a block its link's hover raises", () => {
    const { container } = drawWith([shot(1)], { thumbnails: true });
    const picture = slot(container, "attachment-list-picture");
    expect(partCascaded(picture, "display")).toBe("flex");
    expect(partCascaded(picture, "height")).toBe("6rem");
    const block = slot(container, "attachment-list-thumbnail");
    const light = () => partCascaded(block, "--tw-shadow");
    expect(light()).toBe(
      drawn("attachment-list-thumbnail", "shadow-raised", "--tw-shadow"),
    );
    slot(container, "attachment-list-thumbnail-link").setAttribute(
      "data-hover",
      "",
    );
    expect(light()).toBe(
      drawn("attachment-list-thumbnail", "shadow-raised-hover", "--tw-shadow"),
    );
  });

  it("draws its icons at their sizes, whatever holds the list", () => {
    const { container } = render(
      <Button asChild>
        <div>
          <AttachmentList items={shots(8)} />
        </div>
      </Button>,
    );
    const size = (name: string) => {
      const at = slot(container, `attachment-list-${name}`);
      return drawnIconSize(
        at.matches("svg") ? at : (at.querySelector("svg") as Element),
      );
    };
    expect(["clip", "icon", "fold"].map(size)).toEqual([
      "size-3.5",
      "size-4",
      "size-3.5",
    ]);
  });
});

describe("an attachment list drawn as a card", () => {
  const nine = shots(9);
  const toggle = () => screen.getByRole("button", { name: "Attachments 9" });
  const body = () =>
    document.getElementById(
      toggle().getAttribute("aria-controls") as string,
    ) as HTMLElement;
  const expanded = () => toggle().getAttribute("aria-expanded");

  function drawCard(props: Omit<AttachmentListProps, "items"> = {}) {
    return drawWith(nine, { variant: "card", id: "attachments", ...props });
  }

  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("stands closed as a card, its header naming the files in order", () => {
    const { container } = drawCard();
    const card = container.querySelector("[data-slot=card]") as HTMLElement;
    expect(card.id).toBe("attachments");
    expect(card.dataset.state).toBe("closed");
    expect(expanded()).toBe("false");
    expect(body().hidden).toBe(true);
    expect(card.contains(body())).toBe(true);
    const summary = document.getElementById(
      toggle().getAttribute("aria-describedby") as string,
    );
    expect(summary?.textContent).toBe(nine.map((item) => item.name).join(", "));
    expect(summary?.closest("[data-slot=card-header]")).toBeTruthy();
    // Words, not links: the files are links once the card is open.
    expect(summary?.querySelector("a")).toBeNull();
  });

  it("opens onto every file, with no fold, and closes again", () => {
    const changes: boolean[] = [];
    const { container } = drawCard({ onOpenChange: (o) => changes.push(o) });
    fireEvent.click(toggle());
    expect(expanded()).toBe("true");
    expect(body().hidden).toBe(false);
    expect(container.querySelectorAll("li")).toHaveLength(9);
    expect(screen.queryByTestId("attachment-fold-toggle")).toBeNull();
    // The summary goes once the files show.
    expect(toggle().hasAttribute("aria-describedby")).toBe(false);
    fireEvent.click(toggle());
    expect(expanded()).toBe("false");
    expect(body().hidden).toBe(true);
    expect(changes).toEqual([true, false]);
  });

  it("starts open when asked, and follows the open state the app holds", () => {
    const changes: boolean[] = [];
    const tree = (props: Omit<AttachmentListProps, "items">) => (
      <ContentRenderers renderers={RENDERERS}>
        <AttachmentViewerProvider>
          <AttachmentList items={nine} variant="card" {...props} />
        </AttachmentViewerProvider>
      </ContentRenderers>
    );
    const { rerender } = render(tree({ defaultOpen: true }));
    expect(expanded()).toBe("true");
    rerender(tree({ open: false, onOpenChange: (o) => changes.push(o) }));
    expect(expanded()).toBe("false");
    fireEvent.click(toggle());
    expect(changes).toEqual([true]);
    expect(expanded()).toBe("false");
  });

  it("keeps its list actions on the header, where a press on them opens nothing", () => {
    let downloads = 0;
    drawCard({
      listActions: () => (
        <ToolbarButton onClick={() => downloads++}>
          <DownloadIcon />
          Download all
        </ToolbarButton>
      ),
    });
    const download = screen.getByRole("button", { name: "Download all" });
    expect(download.closest("[data-slot=card-header]")).toBeTruthy();
    fireEvent.click(download);
    expect(downloads).toBe(1);
    expect(expanded()).toBe("false");
  });

  it("opens when the address already names it", () => {
    window.history.replaceState(null, "", "/#attachments");
    drawCard();
    expect(expanded()).toBe("true");
  });

  it("opens when the address comes to name it, and not for another", () => {
    drawCard();
    act(() => {
      window.history.replaceState(null, "", "/#elsewhere");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(expanded()).toBe("false");
    act(() => {
      window.history.replaceState(null, "", "/#attachments");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(expanded()).toBe("true");
  });

  it("opens again when a link to it is followed again, but not on a modified click", () => {
    window.history.replaceState(null, "", "/#attachments");
    const { container } = render(
      <ContentRenderers renderers={RENDERERS}>
        <AttachmentViewerProvider>
          <a href="#attachments">All 9</a>
          <AttachmentList items={nine} variant="card" id="attachments" />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    fireEvent.click(toggle());
    expect(expanded()).toBe("false");
    const link = container.querySelector("a[href='#attachments']") as Element;
    // A new tab is the reader's, not this page's.
    fireEvent.click(link, { ctrlKey: true });
    expect(expanded()).toBe("false");
    // The hash does not change, so no hashchange comes.
    fireEvent.click(link);
    expect(expanded()).toBe("true");
  });

  it("clears its selection as it closes", () => {
    const changes: AttachmentItem["key"][][] = [];
    drawCard({
      selectable: true,
      defaultOpen: true,
      onSelectedChange: (keys) => changes.push(keys),
    });
    const box = () =>
      screen.getByRole("checkbox", { name: "select shot-2.png" });
    fireEvent.click(box());
    expect(changes.at(-1)).toEqual([2]);
    fireEvent.click(toggle());
    expect(changes.at(-1)).toEqual([]);
    fireEvent.click(toggle());
    expect(box().getAttribute("aria-checked")).toBe("false");
  });

  it("offers no select-all while closed", () => {
    drawCard({ selectable: true });
    expect(screen.queryByRole("checkbox", { name: "Select all" })).toBeNull();
    fireEvent.click(toggle());
    expect(screen.getByRole("checkbox", { name: "Select all" })).toBeTruthy();
  });

  it("selects open as a frame does: a range, every file, and the selection's actions", () => {
    const { container } = drawCard({
      selectable: true,
      defaultOpen: true,
      listActions: () => <button type="button">Download all</button>,
      selectionActions: (items) => (
        <button type="button">Download {items.length}</button>
      ),
    });
    const box = (name: string) => screen.getByRole("checkbox", { name });
    fireEvent.click(box("select shot-1.png"));
    fireEvent.click(box("select shot-3.png"), { shiftKey: true });
    expect(screen.getByRole("status").textContent).toBe("3 selected");
    expect(screen.queryByRole("button", { name: "Download all" })).toBeNull();
    expect(screen.getByRole("button", { name: "Download 3" })).toBeTruthy();
    expect(
      container
        .querySelector("[data-slot=card]")
        ?.hasAttribute("data-selecting"),
    ).toBe(true);
    fireEvent.click(box("Select all"));
    expect(screen.getByRole("status").textContent).toBe("9 selected");
    // The toggle stays as the bar turns, still named for the list.
    expect(expanded()).toBe("true");
  });

  it("lets a press on its header through its commands' bar, but not through a command", () => {
    const { container } = drawCard({
      listActions: () => (
        <>
          <ToolbarButton>Archive</ToolbarButton>
          <ToolbarButton disabled>Delete</ToolbarButton>
        </>
      ),
    });
    const bar = container.querySelector("[data-slot=toolbar]") as HTMLElement;
    expect(partCascaded(bar, "pointer-events")).toBe("none");
    expect(partCascaded(bar, "z-index")).toBe("1");
    const over = { pseudo: "::before" } as const;
    expect(partCascaded(toggle(), "position", over)).toBe("absolute");
    expect(partCascaded(toggle(), "inset", over)).toBe("0");
    for (const name of ["Archive", "Delete"]) {
      const command = screen.getByRole("button", { name });
      // A disabled one too: a press on it would fall through and open the card.
      expect(partCascaded(command, "pointer-events"), name).toBe("auto");
    }
  });

  // The bar clips what reaches past its end, where its last command stands (UI-626).
  it.each([
    ["a pointer", false],
    ["touch", true],
  ])(
    "keeps room for the focus ring of its last command, under %s",
    (_, touch) => {
      const tokens: Record<string, string> = {
        "--orz-focus-width": "2px",
        "--orz-focus-offset": "2px",
      };
      const { container } = drawCard({
        listActions: () => <ToolbarButton>Archive</ToolbarButton>,
      });
      const bar = container.querySelector("[data-slot=toolbar]") as Element;
      const length = (el: Element, property: string) =>
        px(
          partCascaded(el, property, { touch, focusVisible: true }) ?? "none",
          (name) => partCascaded(el, name, { touch }) ?? tokens[name],
        );
      const command = screen.getByRole("button", { name: "Archive" });
      const ring =
        length(command, "outline-width") + length(command, "outline-offset");
      expect(ring).toBe(4);
      expect(length(bar, "padding-right")).toBeGreaterThanOrEqual(ring);
      // Out of the header's own room, so the command stays where it is.
      expect(length(bar, "margin-right")).toBe(-length(bar, "padding-right"));
    },
  );

  it("lights and rings its whole header as its toggle does", () => {
    const { container } = drawCard({});
    const lid = container.querySelector("[data-slot=card-header]") as Element;
    const ring = () =>
      partCascaded(lid, "outline-width", { pseudo: "::after" });
    expect(partCascaded(lid, "background-color")).toBeUndefined();
    expect(ring()).toBeUndefined();
    toggle().setAttribute("data-hover", "");
    toggle().setAttribute("data-focus-visible", "");
    expect(partCascaded(lid, "background-color")).toBe(
      drawn("card-header", "bg-tone-2", "background-color"),
    );
    expect(ring()).toBe(
      drawn("card-header", "focus-ring-inset", "outline-width"),
    );
  });

  it("holds the paperclip in SelectionBar's own cell, so both headers share a place", () => {
    const { container } = drawCard({});
    const cell = container.querySelector("[data-slot=selection-bar-box]");
    expect(cell?.matches(sel("orz-selection-bar-box"))).toBe(true);
    expect(
      cell?.querySelector("[data-slot=attachment-list-clip]"),
    ).not.toBeNull();
    expect(partCascaded(cell as Element, "width")).toBe("2rem");
  });

  it("fills a selected row as a List fills a picked one", () => {
    drawCard({ selectable: true, defaultOpen: true });
    const box = (n: number) =>
      screen.getByRole("checkbox", { name: `select shot-${n}.png` });
    const row = (n: number) => box(n).closest("li") as HTMLElement;
    fireEvent.click(box(2));
    expect(partCascaded(row(2), "background-color")).toBe(
      "var(--orz-color-chosen)",
    );
    expect(partCascaded(row(1), "background-color")).toBe("var(--orz-card)");
  });

  it("sweeps a drag down the boxes once open", () => {
    const changes: AttachmentItem["key"][][] = [];
    const { container } = drawCard({
      selectable: true,
      defaultOpen: true,
      onSelectedChange: (keys) => changes.push(keys),
    });
    const rows = [...container.querySelectorAll("li")];
    Object.defineProperty(document, "elementsFromPoint", {
      configurable: true,
      value: (_x: number, y: number) => {
        const row = rows[Math.floor(y / 30)];
        return row ? [row] : [];
      },
    });
    fireEvent.pointerDown(
      screen.getByRole("checkbox", { name: "select shot-1.png" }),
      {
        pointerId: 1,
        pointerType: "mouse",
        button: 0,
        clientX: 5,
        clientY: 15,
      },
    );
    act(() => {
      window.dispatchEvent(
        new PointerEvent("pointermove", {
          pointerId: 1,
          clientX: 5,
          clientY: 75,
        }),
      );
      window.dispatchEvent(new PointerEvent("pointerup", { pointerId: 1 }));
    });
    Reflect.deleteProperty(document, "elementsFromPoint");
    expect(changes.at(-1)).toEqual([1, 2, 3]);
  });
});

describe("a closed card's header short of room", () => {
  // The stub's model: a letter 7px, a label's 6px in the bar's small type, an
  // icon 16px. The paperclip's cell 16; the title, the count and ten letters
  // of the names and an ellipsis 77 + 7 + 77; Download all 114 with its
  // words, 24 without.
  const WORDS = 16 + 161 + 114;
  const ICON = 16 + 161 + 24;

  async function header(pointer: "fine" | "coarse", width: number) {
    const layout = stubToolbarLayout(1000);
    render(
      <div data-pointer={pointer}>
        <ContentRenderers renderers={RENDERERS}>
          <AttachmentViewerProvider>
            <AttachmentList
              items={shots(9)}
              variant="card"
              listActions={() => (
                <ToolbarButton>
                  <DownloadIcon />
                  <ToolbarLabel>Download all</ToolbarLabel>
                </ToolbarButton>
              )}
            />
          </AttachmentViewerProvider>
        </ContentRenderers>
      </div>,
    );
    await act(async () => {});
    await layout.resize(width);
    return layout;
  }
  const download = () => screen.getByRole("button", { name: "Download all" });

  it.each(["fine", "coarse"] as const)(
    "keeps the words of its actions while the names have room, %s",
    async (pointer) => {
      const layout = await header(pointer, WORDS);
      try {
        expect(readPart(download(), "button")?.size).toBe("sm");
        expect(download().hasAttribute("data-overflowed")).toBe(false);
      } finally {
        layout.restore();
      }
    },
  );

  it.each(["fine", "coarse"] as const)(
    "hides the words of its actions before the names, its button still named Download all, %s",
    async (pointer) => {
      const layout = await header(pointer, WORDS - 1);
      try {
        expect(readPart(download(), "button")?.size).toBe("icon-sm");
        expect(download().hasAttribute("data-overflowed")).toBe(false);
        expect(download().getAttribute("aria-label")).toBe("Download all");
        await layout.resize(ICON);
        expect(readPart(download(), "button")?.size).toBe("icon-sm");
        expect(download().hasAttribute("data-overflowed")).toBe(false);
      } finally {
        layout.restore();
      }
    },
  );

  it("moves an action into the ⋯ before cutting the names past their start", async () => {
    const layout = await header("coarse", ICON - 1);
    try {
      expect(
        document
          .querySelector("[data-slot=card-header] [data-overflowed]")
          ?.getAttribute("data-slot"),
      ).toBe("toolbar-button");
    } finally {
      layout.restore();
    }
  });
});
