import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AvatarGroupCount } from "../src/components/avatar.tsx";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "../src/components/breadcrumb.tsx";
import { FileTree, FileTreeItem } from "../src/components/file-tree.tsx";
import { LinkChip } from "../src/components/link-chip.tsx";
import { MatchedText } from "../src/components/matched-text.tsx";
import { NumberInput } from "../src/components/number-input.tsx";
import { TabNav, TabNavLink } from "../src/components/tab-nav.tsx";
import { Timestamp, TimestampRange } from "../src/components/timestamp.tsx";
import {
  Toolbar,
  ToolbarItem,
  ToolbarItemText,
} from "../src/components/toolbar.tsx";
import { isolates } from "../src/lib/bidi.ts";
import { compiledFile, partCascaded } from "./part-css.ts";

// A name, a figure and a time read by themselves, whichever way the page does (UI-721): from the
// right `10 KB` was drawn `KB 10` and `.gitignore` `gitignore.`, and on an English page a name in
// Arabic had its full stop in front. A test DOM lays no text out, so what is held here is that each
// says so; the stories of mixed names show it.

const slot = (name: string) => {
  const found = document.querySelector(`[data-slot="${name}"]`);
  if (!found) throw new Error(`no ${name}`);
  return found;
};

describe("a name that is cut where it is short of room", () => {
  // `unicode-bidi: plaintext` alone loses the ellipsis in Firefox and cuts the start in WebKit.
  it.each([
    [
      "tree-label",
      <FileTree key="a" aria-label="Files" paths={["صورة!.png"]}>
        {(file) => <FileTreeItem href={`#${file.path}`} />}
      </FileTree>,
    ],
    [
      "breadcrumb-words",
      <Breadcrumb key="b">
        <BreadcrumbItem>
          <BreadcrumbLink href="#a">صورة!</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>.env</BreadcrumbPage>
        </BreadcrumbItem>
      </Breadcrumb>,
    ],
    [
      "tab-nav-link-text",
      <TabNav key="c" aria-label="Pages">
        <TabNavLink href="#a">صورة!</TabNavLink>
      </TabNav>,
    ],
    [
      "toolbar-item-text",
      <Toolbar key="d" aria-label="File">
        <ToolbarItem flex>
          <ToolbarItemText>.env</ToolbarItemText>
        </ToolbarItem>
      </Toolbar>,
    ],
    [
      "link-chip-label",
      <LinkChip key="e" href="#a">
        .env
      </LinkChip>,
    ],
  ])("takes its direction from itself: %s", (name, ui) => {
    render(ui);
    expect(slot(name).getAttribute("dir")).toBe("auto");
  });

  it("is the caller's to turn", () => {
    render(
      <Toolbar aria-label="File">
        <ToolbarItem flex>
          <ToolbarItemText dir="rtl">.env</ToolbarItemText>
        </ToolbarItem>
      </Toolbar>,
    );
    expect(slot("toolbar-item-text").getAttribute("dir")).toBe("rtl");
  });
});

describe("a text a query is marked in", () => {
  const bidi = (text: string) =>
    partCascaded(
      screen.getByText(text).closest(".orz-matched-text") as Element,
      "unicode-bidi",
    );
  const both = (
    <>
      <MatchedText text=".gitignore" query="" />
      <MatchedText text=".env.local" query="env" />
      <MatchedText text="صورة!" query="" />
    </>
  );

  it("reads by itself on a page read from the right, marked or not", () => {
    document.documentElement.dir = "rtl";
    render(both);
    for (const text of [".gitignore", "env", "صورة!"])
      expect(bidi(text), text).toBe("plaintext");
    document.documentElement.removeAttribute("dir");
  });

  // Apart, it would lose the kerning between it and the words beside it.
  it("does so on one read from the left only in a script that needs it", () => {
    render(both);
    expect(bidi("صورة!")).toBe("plaintext");
    for (const text of [".gitignore", "env"])
      expect(bidi(text), text).toBeUndefined();
  });
});

it("an instant, and a span of them as one, read by themselves", () => {
  render(
    <>
      <Timestamp value="2026-01-15T09:30:00Z" />
      <Timestamp value="some day last week" />
      <TimestampRange start="2026-01-15T09:30:00Z" end="2026-01-16T09:30:00Z" />
    </>,
  );
  for (const time of document.querySelectorAll('[data-slot="timestamp"]'))
    expect(time.getAttribute("dir")).toBe("auto");
  const range = slot("timestamp-range");
  expect(range.getAttribute("dir")).toBe("auto");
  // Its ends are words of one phrase, in its order.
  for (const time of range.querySelectorAll("time"))
    expect(time.hasAttribute("dir")).toBe(false);
});

it("a number is typed and drawn from the left, at the side its field's box starts from", () => {
  render(<NumberInput aria-label="Offset" defaultValue={-5} min={-10} />);
  const field = screen.getByRole("spinbutton");
  expect(partCascaded(field, "direction")).toBe("ltr");
  expect(partCascaded(field, "text-align")).toBe("match-parent");
});

it("what reads by itself stands where the box round it has its words", () => {
  render(<Timestamp value="2026-01-15T09:30:00Z" />);
  expect(partCascaded(slot("timestamp"), "text-align")).toBe("match-parent");
  // Chromium takes only the older name, which the look keeps before it.
  expect(compiledFile("timestamp.css")).toMatch(
    /text-align: -webkit-match-parent;\s*text-align: match-parent;/,
  );
});

it("a toolbar's count of what it put away keeps its plus after it", () => {
  const count = document.createElement("span");
  count.className = "orz-badge orz-toolbar-overflow-count";
  document.body.append(count);
  expect(partCascaded(count, "direction")).toBe("ltr");
  count.remove();
});

it("a count over a group of avatars keeps its plus before it", () => {
  render(<AvatarGroupCount>+4</AvatarGroupCount>);
  expect(partCascaded(slot("avatar-group-count"), "direction")).toBe("ltr");
});

describe("a name among other words", () => {
  it.each([
    ["ملف.", true],
    ["תוכנית", true],
    ["Renée (support)", false],
    ["文件（终稿）。", false],
    ["10 KB", false],
  ])(
    "needs an element of its own only in a script read from the right: %s",
    (text, needs) => {
      expect(isolates(text)).toBe(needs);
    },
  );
});
