import {
  type CompiledQuerySchema,
  type CompletionValue,
  createCommandRegistry,
  defineQuerySchema,
  type ValueProviders,
} from "@orz/query";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { Window } from "happy-dom";
import { type ComponentProps, type FormEvent, useState } from "react";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { todouSchema } from "../../query/test/fixtures/todou-schema.ts";
import { Masthead } from "../src/components/masthead.tsx";
import {
  type OptionProps,
  QueryBox,
  type QuerySubmission,
  type RowSource,
  type ValueRowContent,
} from "../src/components/query-box.tsx";
import type { QueryHistoryEntry } from "../src/hooks/use-query-history.ts";
import { partClass, readPart } from "../src/names/index.ts";
import { LOOK, LOOK_PROVIDERS, type LookCommand } from "./command-fixture.ts";
import { iphone } from "./iphone.ts";
import { drawn, partCascaded } from "./part-css.ts";

const PROVIDERS: ValueProviders = {
  label: { options: [{ value: "area:web" }, { value: "kind:bug" }] },
  status: { options: [{ value: "Todo" }, { value: "In Progress" }] },
  member: { options: [{ value: "alice" }] },
};

type Past = { q: string };

/** An app's own source of whole past queries, as a box without `history` keeps. */
function pastRows(
  entries: readonly string[],
  options: Partial<RowSource<Past>> = {},
): RowSource<Past> {
  return {
    id: "past",
    matched: false,
    yields: true,
    rows: entries.map((q) => ({ q })),
    key: (row) => row.q,
    render: (row, option) => (
      <div {...option} data-row="past">
        {row.q}
      </div>
    ),
    apply: (row) => ({ value: row.q, caret: row.q.length }),
    ...options,
  };
}

function Harness({
  initial = "",
  ...props
}: {
  initial?: string;
  onSubmit?: (query: string, submission: QuerySubmission<Past>) => unknown;
  onEscape?: () => void;
  onOpenChange?: (open: boolean) => void;
  /** Given the value, for rows that answer what is typed. */
  sources?:
    | readonly RowSource<Past>[]
    | ((value: string) => readonly RowSource<Past>[]);
  /** Leave the submit row out, as a box that only jumps does. */
  noSubmitRow?: boolean;
  schema?: CompiledQuerySchema;
  limit?: number;
  providers?: ValueProviders;
  /** Load a submitted past query into the box, as an app would. */
  loadChosen?: boolean;
  onClick?: () => void;
  /** Past queries, newest first, kept as an app's history would keep them. */
  past?: readonly string[];
  onRemovePast?: (query: string) => void;
  queryHref?: (query: string) => string;
  renderValue?: (value: CompletionValue) => ValueRowContent | undefined;
  busy?: boolean;
  /** The rest of the box's props, as given. */
  extra?: Partial<ComponentProps<typeof QueryBox<Past>>>;
}) {
  const [value, setValue] = useState(initial);
  const [entries, setEntries] = useState<readonly QueryHistoryEntry[]>(() =>
    (props.past ?? []).map((q, i) => ({ q, t: -i })),
  );
  return (
    <QueryBox<Past>
      schema={props.schema ?? todouSchema}
      providers={props.providers ?? PROVIDERS}
      value={value}
      onValueChange={setValue}
      onSubmit={(query, submission) => {
        const taken = props.onSubmit?.(query, submission);
        if (props.loadChosen && submission.from === "row") {
          setValue(submission.row.q);
        }
        return taken;
      }}
      {...(props.noSubmitRow
        ? {}
        : {
            renderSubmitRow: (query: string, option: OptionProps) => (
              <div {...option} data-row="submit">
                Search for “{query}”
              </div>
            ),
          })}
      inputProps={{
        "aria-label": "Search",
        ...(props.onClick === undefined ? {} : { onClick: props.onClick }),
      }}
      {...(props.onEscape === undefined ? {} : { onEscape: props.onEscape })}
      {...(props.onOpenChange === undefined
        ? {}
        : { onOpenChange: props.onOpenChange })}
      {...(props.sources === undefined
        ? {}
        : {
            sources:
              typeof props.sources === "function"
                ? props.sources(value)
                : props.sources,
          })}
      {...(props.limit === undefined ? {} : { limit: props.limit })}
      {...(props.past === undefined
        ? {}
        : {
            history: {
              entries,
              remove: (query: string) => {
                props.onRemovePast?.(query);
                setEntries((all) => all.filter((e) => e.q !== query));
              },
            },
          })}
      {...(props.queryHref === undefined ? {} : { queryHref: props.queryHref })}
      {...(props.renderValue === undefined
        ? {}
        : { renderValue: props.renderValue })}
      {...(props.busy === undefined ? {} : { busy: props.busy })}
      {...props.extra}
    />
  );
}

function mount(props: Parameters<typeof Harness>[0] = {}) {
  const utils = render(<Harness {...props} />);
  const input = utils.getByLabelText("Search") as HTMLInputElement;
  const options = () => [
    ...utils.container.querySelectorAll('[role="option"]'),
  ];
  const texts = () => options().map((o) => o.textContent ?? "");
  const listbox = () => utils.container.querySelector('[role="listbox"]');
  /** The box only offers anything while it has focus. */
  const type = (value: string, caret = value.length) => {
    act(() => input.focus());
    fireEvent.change(input, { target: { value } });
    input.setSelectionRange(caret, caret);
    fireEvent.select(input);
  };
  const key = (k: string, init: Record<string, unknown> = {}) =>
    fireEvent.keyDown(input, { key: k, ...init });
  return { ...utils, input, options, texts, listbox, type, key };
}

describe("QueryBox · its panel", () => {
  it("hands its own colour down (UI-468)", () => {
    const box = mount();
    box.type("har");
    const panel = box.listbox();
    if (!(panel instanceof HTMLElement)) throw new Error("no panel");
    expect(partCascaded(panel, "background-color")).toBe(
      drawn("query-box-panel", "bg-popover", "background-color"),
    );
    expect(partCascaded(panel, "--orz-background")).toBe(
      drawn(
        "query-box-panel",
        "[--orz-background:var(--orz-popover)]",
        "--orz-background",
      ),
    );
  });

  it("keeps its own colour as the ground on a masthead, which hands its own down", () => {
    const utils = render(
      <Masthead>
        <div>
          <Harness />
        </div>
      </Masthead>,
    );
    const input = utils.getByLabelText("Search") as HTMLInputElement;
    act(() => input.focus());
    fireEvent.change(input, { target: { value: "har" } });
    const panel = utils.container.querySelector('[role="listbox"]');
    if (!(panel instanceof HTMLElement)) throw new Error("no panel");
    expect(partCascaded(panel, "--orz-background")).toBe("var(--orz-popover)");
    expect(partCascaded(panel, "background-color")).toBe(
      drawn("query-box-panel", "bg-popover", "background-color"),
    );
  });
});

describe("QueryBox · its rows", () => {
  // A menu's row (css/shared/rows.css): its states are held where the menus' are (menu-look.test.tsx).
  it("lights the highlighted row, and only it, rings it from the keys, and sinks one while it is held", () => {
    const box = mount();
    box.type("har");
    box.key("ArrowDown");
    const [lit, other] = box.options() as HTMLElement[];
    if (!lit || !other) throw new Error("two rows wanted");
    expect(lit.getAttribute("aria-selected")).toBe("true");
    expect(other.getAttribute("aria-selected")).toBe("false");
    expect(partCascaded(lit, "background-color")).toBe(
      "var(--orz-menu-row-lit)",
    );
    expect(partCascaded(lit, "background-image")).toBeUndefined();
    expect(partCascaded(other, "background-color")).toBeUndefined();
    const ring = "var(--orz-focus-width)";
    expect(partCascaded(lit, "outline-width")).toBe(ring);
    expect(partCascaded(other, "outline-width")).not.toBe(ring);
    fireEvent.mouseMove(other);
    expect(partCascaded(other, "background-color")).toBe(
      "var(--orz-menu-row-lit)",
    );
    expect(partCascaded(other, "outline-width")).not.toBe(ring);
    for (const row of [lit, other]) {
      const held = { active: true } as const;
      expect(partCascaded(row, "background-color", held)).toBe(
        "var(--orz-menu-row-held)",
      );
      expect(partCascaded(row, "--tw-shadow", held)).toBe(
        "var(--orz-shadow-pressed)",
      );
    }
  });

  it("writes its coloured words in the plain ink while it is held, on the deeper fill", () => {
    const box = mount({ past: ["state:open"] });
    act(() => box.input.focus());
    const row = box.options()[0] as HTMLElement;
    for (const ink of ["--orz-primary-ink", "--orz-warning-ink"]) {
      expect(partCascaded(row, ink), ink).toBeUndefined();
      expect(partCascaded(row, ink, { active: true }), ink).toBe(
        "var(--orz-foreground)",
      );
    }
  });

  it("is as wide as the panel, a row tall at least, its icon 14px and kept whole", () => {
    const box = mount();
    box.type("har");
    const row = box.options()[0] as HTMLElement;
    expect(row.dataset.slot).toBe("query-box-option");
    expect(partCascaded(row, "width")).toBe("100%");
    expect(partCascaded(row, "min-height")).toMatch(
      /^var\(--orz-spacing-row\b/,
    );
    const icon = row.querySelector(
      "[data-slot=query-box-option-icon]",
    ) as Element;
    for (const [property, classes] of [
      ["width", "size-3.5"],
      ["height", "size-3.5"],
      ["flex-shrink", "shrink-0"],
      ["color", "text-muted-foreground"],
    ])
      expect(partCascaded(icon, property), property).toBe(
        drawn("query-box-option-icon", classes, property),
      );
  });

  it("keeps an app's own class on its row over the row's look", () => {
    const box = mount({
      noSubmitRow: true,
      sources: [
        {
          ...pastRows(["one", "two"]),
          matched: true,
          render: (row, option) => (
            <div
              {...option}
              className={`${option.className} items-start`}
              data-row="past"
            >
              {row.q}
            </div>
          ),
        },
      ],
    });
    box.type("o");
    const row = box.options()[0] as HTMLElement;
    expect(partCascaded(row, "align-items")).toBe("flex-start");
    expect(partCascaded(row, "display")).toBe(
      drawn("query-box-option", "flex", "display"),
    );
  });
});

describe("QueryBox · keyboard model", () => {
  it("preselects nothing, so Enter submits what was typed", () => {
    const onSubmit = vi.fn();
    const box = mount({ onSubmit });
    box.type("har");
    expect(box.texts()[0]).toContain("harness:");
    expect(
      box.options().map((o) => o.getAttribute("aria-selected")),
    ).not.toContain("true");
    expect(box.input.getAttribute("aria-activedescendant")).toBeNull();
    box.key("Enter");
    expect(onSubmit).toHaveBeenCalledWith("har", {
      from: "input",
      panelOpen: true,
    });
  });

  it("submits the query trimmed, and an empty one not at all", () => {
    const onSubmit = vi.fn();
    const box = mount({ onSubmit });
    box.type("   ");
    box.key("Enter");
    expect(onSubmit).not.toHaveBeenCalled();
    box.type("  部署  ");
    box.key("Enter");
    expect(onSubmit).toHaveBeenCalledWith("部署", {
      from: "input",
      panelOpen: true,
    });
  });

  it("submits an empty box from its submit row, aimed at or clicked", () => {
    // Where an empty query goes, a search page say, is the app's to decide.
    const onSubmit = vi.fn();
    const box = mount({ onSubmit });
    box.type("  ");
    const submit = box
      .options()
      .findIndex((o) => o.matches("[data-row=submit]"));
    for (let i = 0; i <= submit; i += 1) box.key("ArrowDown");
    box.key("Enter");
    expect(onSubmit).toHaveBeenCalledWith("", { from: "submit-row" });
    expect(box.listbox()).toBeNull();
    box.type("");
    fireEvent.click(
      box.container.querySelector("[data-row=submit]") as HTMLElement,
    );
    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(onSubmit).toHaveBeenLastCalledWith("", { from: "submit-row" });
    expect(box.listbox()).toBeNull();
  });

  it("takes the first completion on Tab with nothing highlighted", () => {
    const box = mount();
    box.type("部署 har");
    box.key("Tab");
    expect(box.input.value).toBe("部署 harness:");
  });

  it("takes the highlighted completion on Tab", () => {
    const box = mount();
    box.type("label:");
    expect(box.texts().slice(0, 2)).toEqual(["area:web", "kind:bug"]);
    box.key("ArrowDown");
    box.key("ArrowDown");
    box.key("Tab");
    expect(box.input.value).toBe("label:kind:bug ");
  });

  it("never falls back to the submit row or an app row on Tab", () => {
    // An unaimed Tab means "finish the word I am typing"; a whole past query
    // is a long way from that, and the submit row is not an offer at all.
    const box = mount({ sources: [pastRows(["plain words before"])] });
    box.type("plain words");
    expect(box.texts()).toEqual([
      "Search for “plain words”",
      "plain words before",
    ]);
    const tab = box.key("Tab");
    expect(box.input.value).toBe("plain words");
    // Not prevented: Tab moves focus on as it always does.
    expect(tab).toBe(true);
  });

  it("leaves the key table under an empty word to be read, not taken on Tab", () => {
    // Taking it unaimed made a held Tab write one key after another and kept
    // focus in the box for good.
    const box = mount();
    box.type("");
    expect(box.texts()).toContain("Search for “”");
    const tab = box.key("Tab");
    expect(box.input.value).toBe("");
    expect(tab).toBe(true);
  });

  it("takes an app row's `apply` on Tab when it is highlighted", () => {
    const box = mount({ sources: [pastRows(["label:kind:bug 部署"])] });
    box.type("部");
    box.key("ArrowDown");
    box.key("ArrowDown");
    expect(box.options()[1]?.getAttribute("aria-selected")).toBe("true");
    box.key("Tab");
    expect(box.input.value).toBe("label:kind:bug 部署");
    expect(box.input.selectionStart).toBe("label:kind:bug 部署".length);
  });

  it("falls back to the first completion when an app row cannot apply", () => {
    const box = mount({
      sources: [
        pastRows(["harness:x"], {
          apply: () => null,
          matched: true,
          yields: false,
        }),
      ],
    });
    box.type("har");
    expect(box.texts()[0]).toBe("harness:x");
    box.key("ArrowDown");
    box.key("Tab");
    expect(box.input.value).toBe("harness:");
  });

  it("takes a completion on Enter and does not submit", () => {
    const onSubmit = vi.fn();
    const box = mount({ onSubmit });
    box.type("har");
    box.key("ArrowDown");
    box.key("Enter");
    expect(box.input.value).toBe("harness:");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits the highlighted app row as chosen", () => {
    const onSubmit = vi.fn();
    const box = mount({ onSubmit, sources: [pastRows(["部署 失败"])] });
    box.type("部署");
    box.key("ArrowDown");
    box.key("ArrowDown");
    box.key("Enter");
    expect(onSubmit).toHaveBeenCalledWith("部署", {
      from: "row",
      row: { q: "部署 失败" },
    });
    // Submitting closes the panel.
    expect(box.listbox()).toBeNull();
  });

  it("closes on Escape, and hands the second Escape to the app", () => {
    const onEscape = vi.fn();
    const box = mount({ onEscape });
    box.type("plain words");
    expect(box.listbox()).not.toBeNull();
    box.key("Escape");
    expect(box.listbox()).toBeNull();
    expect(onEscape).not.toHaveBeenCalled();
    box.key("Escape");
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it("reopens once the query changes after Escape", () => {
    const box = mount();
    box.type("plain");
    box.key("Escape");
    expect(box.listbox()).toBeNull();
    fireEvent.change(box.input, { target: { value: "plain words" } });
    expect(box.listbox()).not.toBeNull();
  });

  it("tells an unaimed Enter from the submit row and from Enter after Escape", () => {
    const onSubmit = vi.fn();
    const box = mount({ onSubmit });
    box.type("ABC-141");
    box.key("Enter");
    expect(onSubmit).toHaveBeenLastCalledWith("ABC-141", {
      from: "input",
      panelOpen: true,
    });
    box.type("ABC-142");
    fireEvent.click(
      box.container.querySelector("[data-row=submit]") as HTMLElement,
    );
    expect(onSubmit).toHaveBeenLastCalledWith("ABC-142", {
      from: "submit-row",
    });
    box.type("ABC-143");
    box.key("Escape");
    box.key("Enter");
    expect(onSubmit).toHaveBeenLastCalledWith("ABC-143", {
      from: "input",
      panelOpen: false,
    });
    // Enter again: the submit hid the panel as Escape does.
    box.key("Enter");
    expect(onSubmit).toHaveBeenLastCalledWith("ABC-143", {
      from: "input",
      panelOpen: false,
    });
  });

  it("submits the plain query after Escape, not an invisible highlight", () => {
    const onSubmit = vi.fn();
    const box = mount({ onSubmit, sources: [pastRows(["部署 失败"])] });
    box.type("部署");
    box.key("ArrowDown");
    box.key("ArrowDown");
    box.key("Escape");
    box.key("Enter");
    expect(onSubmit).toHaveBeenCalledWith("部署", {
      from: "input",
      panelOpen: false,
    });
  });

  it.each(["submit", "Escape"])(
    "preselects nothing again after %s, blur and refocus",
    (how) => {
      const onSubmit = vi.fn();
      const box = mount({
        onSubmit,
        loadChosen: true,
        sources: [pastRows(["foo bar"])],
      });
      box.type("foo");
      box.key("ArrowDown");
      box.key("ArrowDown");
      if (how === "submit") {
        box.key("Enter");
        expect(onSubmit).toHaveBeenCalledWith("foo", {
          from: "row",
          row: { q: "foo bar" },
        });
        expect(box.input.value).toBe("foo bar");
      } else {
        box.key("Escape");
      }
      act(() => box.input.blur());
      act(() => box.input.focus());
      expect(box.listbox()).not.toBeNull();
      expect(box.input.getAttribute("aria-activedescendant")).toBeNull();
      expect(
        box.options().map((o) => o.getAttribute("aria-selected")),
      ).not.toContain("true");
    },
  );

  it("keeps the highlight on its row when a search answer lands above it", async () => {
    vi.useFakeTimers();
    try {
      let answer: (rows: { value: string }[]) => void = () => {};
      const search = vi.fn(
        () =>
          new Promise<{ value: string }[]>((resolve) => {
            answer = resolve;
          }),
      );
      const onSubmit = vi.fn();
      const box = mount({ onSubmit, providers: { member: { search } } });
      box.type("assignee:");
      const submitRow = () =>
        box.container.querySelector('[data-row="submit"]')?.id;
      box.key("End");
      expect(box.input.getAttribute("aria-activedescendant")).toBe(submitRow());
      await act(() => vi.advanceTimersByTimeAsync(150));
      expect(search).toHaveBeenCalledOnce();
      await act(async () => answer([{ value: "alice" }]));
      expect(box.texts()).toContain("alice");
      expect(box.input.getAttribute("aria-activedescendant")).toBe(submitRow());
      box.key("Enter");
      expect(onSubmit).toHaveBeenCalledWith("assignee:", {
        from: "submit-row",
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("returns to nothing highlighted when ArrowUp leaves the first row", () => {
    const box = mount();
    box.type("label:");
    box.key("ArrowDown");
    expect(box.input.getAttribute("aria-activedescendant")).toBe(
      box.options()[0]?.id,
    );
    box.key("ArrowUp");
    expect(box.input.getAttribute("aria-activedescendant")).toBeNull();
    // And no further: another ArrowUp does not wrap to the bottom.
    box.key("ArrowUp");
    expect(box.input.getAttribute("aria-activedescendant")).toBeNull();
  });

  it("jumps to the ends on Home and End", () => {
    const box = mount();
    box.type("label:");
    const last = box.options().at(-1);
    box.key("End");
    expect(box.input.getAttribute("aria-activedescendant")).toBe(last?.id);
    box.key("Home");
    expect(box.input.getAttribute("aria-activedescendant")).toBe(
      box.options()[0]?.id,
    );
  });
});

describe("QueryBox · focus stays in the input", () => {
  it("walks the rows with aria-activedescendant", () => {
    const box = mount();
    box.type("label:");
    box.key("ArrowDown");
    box.key("ArrowDown");
    const second = box.options()[1] as HTMLElement;
    expect(box.input.getAttribute("aria-activedescendant")).toBe(second.id);
    expect(second.getAttribute("aria-selected")).toBe("true");
    expect(second.tabIndex).toBe(-1);
    expect(document.activeElement).toBe(box.input);
  });

  it("cancels the mousedown that would blur the input", () => {
    const box = mount();
    box.type("label:");
    const row = box.options()[0] as HTMLElement;
    expect(fireEvent.mouseDown(row)).toBe(false);
  });

  it("ignores a blur into the panel, and closes on any other", () => {
    const box = mount();
    box.type("label:");
    fireEvent.blur(box.input, { relatedTarget: box.options()[0] });
    expect(box.listbox()).not.toBeNull();
    fireEvent.blur(box.input, { relatedTarget: document.body });
    expect(box.listbox()).toBeNull();
  });

  it("rewrites the query when a completion is clicked, caret after it", () => {
    const box = mount();
    box.type("label:kind");
    expect(box.texts()[0]).toBe("kind:bug");
    fireEvent.click(box.options()[0] as Element);
    // With the space that ends the word, so the next term can just be typed.
    expect(box.input.value).toBe("label:kind:bug ");
    expect(box.input.selectionStart).toBe(15);
    expect(document.activeElement).toBe(box.input);
  });

  it("places the caret where the completion says, mid-query", () => {
    const box = mount();
    box.type("har 部署", 3);
    box.key("Tab");
    expect(box.input.value).toBe("harness: 部署");
    expect(box.input.selectionStart).toBe(8);
  });
});

describe("QueryBox · the panel", () => {
  it("measures its height against the viewport before paint", () => {
    const box = mount();
    box.type("label:");
    const panel = box.listbox() as HTMLElement;
    const top = panel.getBoundingClientRect().top;
    expect(panel.style.maxHeight).toBe(`${window.innerHeight - top - 8}px`);
  });

  // A skin with its bar at the window's foot opens the panel up. It stands on its foot there, so
  // its head moves with what it holds: measured from the head down, one row's panel left the rows
  // that came after it the room of one row, and none stopped at the window's top.
  it("measures up to the window's top where it opens up, whatever it held before", () => {
    const FOOT = 700;
    let height = 40;
    const rects = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        const at = (top: number, tall: number) =>
          new DOMRect(0, top, 300, tall);
        if (this.getAttribute("role") === "listbox")
          return at(FOOT - height, height);
        if (this.dataset.slot === "query-box") return at(FOOT + 6, 28);
        return at(0, 0);
      });
    try {
      const box = mount();
      box.type("label:kind:bug");
      const capped = () => (box.listbox() as HTMLElement).style.maxHeight;
      expect(capped()).toBe(`${FOOT - 8}px`);
      height = 300;
      box.type("label:");
      expect(capped()).toBe(`${FOOT - 8}px`);
    } finally {
      rects.mockRestore();
    }
  });

  it("ends at an on-screen keyboard, and follows it (UI-735)", () => {
    const phone = iphone();
    const heights = vi
      .spyOn(HTMLElement.prototype, "scrollHeight", "get")
      .mockReturnValue(400);
    try {
      const box = mount();
      box.type("label:");
      const panel = box.listbox() as HTMLElement;
      expect(panel.style.maxHeight).toBe("706px");
      expect(panel.hasAttribute("data-scrolls")).toBe(false);
      act(() => phone({ innerHeight: 441, height: 376 }, "resize"));
      expect(panel.style.maxHeight).toBe("368px");
      // Under a finger it scrolls by itself, where some of it does not show.
      expect(panel.hasAttribute("data-scrolls")).toBe(true);
    } finally {
      heights.mockRestore();
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    }
  });

  it("measures its height against its own window in another (UI-466)", async () => {
    const view = new Window({ height: 365 });
    const other = view.document as unknown as Document;
    try {
      render(createPortal(<Harness />, other.body));
      const input = other.querySelector("input") as HTMLInputElement;
      act(() => input.focus());
      fireEvent.change(input, { target: { value: "label:" } });
      input.setSelectionRange(6, 6);
      fireEvent.select(input);
      const panel = other.querySelector('[role="listbox"]') as HTMLElement;
      const top = panel.getBoundingClientRect().top;
      expect(window.innerHeight).not.toBe(365);
      expect(panel.style.maxHeight).toBe(`${365 - top - 8}px`);
    } finally {
      cleanup();
      await view.happyDOM.close();
    }
  });

  it("scrolls the highlighted row into view", () => {
    const scroll = vi.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scroll;
    try {
      const box = mount();
      box.type("label:");
      box.key("End");
      expect(scroll).toHaveBeenCalledWith({ block: "nearest" });
      expect(scroll.mock.contexts.at(-1)).toBe(box.options().at(-1));
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it("scrolls the highlighted row into view in another window's document (UI-463)", async () => {
    const view = new Window();
    const other = view.document as unknown as Document;
    try {
      render(createPortal(<Harness />, other.body));
      const input = other.querySelector("input") as HTMLInputElement;
      act(() => input.focus());
      fireEvent.change(input, { target: { value: "label:" } });
      input.setSelectionRange(6, 6);
      fireEvent.select(input);
      const last = [...other.querySelectorAll('[role="option"]')].at(-1);
      const scroll = vi.fn();
      if (last) (last as HTMLElement).scrollIntoView = scroll;

      fireEvent.keyDown(input, { key: "End" });

      expect(scroll).toHaveBeenCalledWith({ block: "nearest" });
    } finally {
      // Unmounted first: a closed window's document no longer gives the
      // portal back.
      cleanup();
      await view.happyDOM.close();
    }
  });

  it("is a combobox with no browser drop-down of its own", () => {
    const box = mount();
    expect(box.input.getAttribute("autocomplete")).toBe("off");
    expect(box.input.getAttribute("role")).toBe("combobox");
    expect(box.input.getAttribute("aria-autocomplete")).toBe("list");
    expect(box.input.getAttribute("aria-expanded")).toBe("false");
    box.type("label:");
    expect(box.input.getAttribute("aria-expanded")).toBe("true");
    expect(box.input.getAttribute("aria-controls")).toBe(box.listbox()?.id);
  });

  it("gives two boxes listboxes of their own", () => {
    const { getAllByLabelText } = render(
      <>
        <Harness />
        <Harness />
      </>,
    );
    const ids = getAllByLabelText("Search").map((i) =>
      i.getAttribute("aria-controls"),
    );
    expect(new Set(ids).size).toBe(2);
  });

  it("keeps the submit row first when nothing is being completed", () => {
    const box = mount();
    box.type("部署 ");
    expect(box.texts()[0]).toBe("Search for “部署”");
    // The keys are still listed below, which is how the syntax is found.
    expect(box.texts()).toContain("harness:which agent wrote it");
  });

  it("lifts a real completion above the submit row", () => {
    const box = mount();
    box.type("label:");
    expect(box.texts()).toEqual([
      "area:web",
      "kind:bug",
      "Search for “label:”",
    ]);
  });

  it("spends the limit on matched rows first and lets yielding rows take the rest", () => {
    const box = mount({
      limit: 3,
      sources: [pastRows(["label:old", "label:older", "label:oldest"])],
    });
    box.type("label:");
    expect(box.texts()).toEqual([
      "area:web",
      "kind:bug",
      "Search for “label:”",
      "label:old",
    ]);
  });

  it("removes the highlighted app row on Shift+Delete, panel still open", () => {
    const remove = vi.fn();
    const box = mount({ sources: [pastRows(["部署 失败"], { remove })] });
    box.type("部署");
    box.key("ArrowDown");
    box.key("ArrowDown");
    const event = box.key("Delete", { shiftKey: true });
    expect(remove).toHaveBeenCalledWith({ q: "部署 失败" });
    expect(event).toBe(false);
    expect(box.listbox()).not.toBeNull();
  });

  it("leaves Shift+Delete alone on a row that cannot be removed", () => {
    const box = mount();
    box.type("label:");
    box.key("ArrowDown");
    expect(box.key("Delete", { shiftKey: true })).toBe(true);
  });

  it("submits a clicked app row as chosen", () => {
    const onSubmit = vi.fn();
    const box = mount({ onSubmit, sources: [pastRows(["部署 失败"])] });
    box.type("部署");
    fireEvent.click(box.options()[1] as Element);
    expect(onSubmit).toHaveBeenCalledWith("部署", {
      from: "row",
      row: { q: "部署 失败" },
    });
  });

  it("paints the query behind the input through the schema", () => {
    const box = mount();
    box.type("label:nope");
    const mirror = box.container.querySelector("[aria-hidden]") as HTMLElement;
    expect(mirror.textContent).toBe("label:nope");
    const value = mirror.querySelector("[data-slot=query-highlight-value]");
    expect(value?.textContent).toBe("nope");
    expect(value?.getAttribute("data-verdict")).toBe("invalid");
  });
});

describe("QueryBox · inputProps", () => {
  it("calls the app's own click handler on the input", () => {
    const onClick = vi.fn();
    const box = mount({ onClick });
    fireEvent.click(box.input);
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe("QueryBox · onOpenChange", () => {
  it("reports each transition once", () => {
    const onOpenChange = vi.fn();
    const box = mount({ onOpenChange });
    expect(onOpenChange).not.toHaveBeenCalled();
    box.type("部署");
    expect(onOpenChange.mock.calls).toEqual([[true]]);
    fireEvent.change(box.input, { target: { value: "部署 失败" } });
    expect(onOpenChange.mock.calls).toEqual([[true]]);
    box.key("Escape");
    expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
    fireEvent.change(box.input, { target: { value: "部署" } });
    expect(onOpenChange.mock.calls).toEqual([[true], [false], [true]]);
    fireEvent.blur(box.input, { relatedTarget: document.body });
    expect(onOpenChange.mock.calls).toEqual([[true], [false], [true], [false]]);
  });
});

describe("QueryBox · IME", () => {
  it("does not submit on the Enter that commits a composition", () => {
    const onSubmit = vi.fn();
    const box = mount({ onSubmit });
    box.type("bu");
    fireEvent.compositionStart(box.input);
    box.key("Enter", { isComposing: true });
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.compositionEnd(box.input);

    // Safari ends the composition first and reports the key as 229.
    box.key("Enter", { keyCode: 229 });
    expect(onSubmit).not.toHaveBeenCalled();

    box.key("Enter");
    expect(onSubmit).toHaveBeenCalledWith("bu", {
      from: "input",
      panelOpen: true,
    });
  });

  it("leaves every key to the IME while it composes", () => {
    const onEscape = vi.fn();
    const box = mount({ onEscape });
    box.type("plain");
    box.key("Escape", { isComposing: true });
    box.key("Escape", { isComposing: true });
    expect(box.listbox()).not.toBeNull();
    expect(onEscape).not.toHaveBeenCalled();
    box.type("har");
    box.key("Tab", { isComposing: true });
    expect(box.input.value).toBe("har");
    box.key("ArrowDown", { keyCode: 229 });
    expect(box.input.getAttribute("aria-activedescendant")).toBeNull();
  });

  it("shows the input's own text while composing", () => {
    const box = mount();
    box.type("部");
    const color = (classes: string) =>
      drawn("highlighted-input-field", classes, "color");
    fireEvent.compositionStart(box.input);
    expect(partCascaded(box.input, "color")).toBe(color("text-foreground"));
    fireEvent.compositionEnd(box.input);
    expect(partCascaded(box.input, "color")).toBe(color("text-transparent"));
  });
});

describe("QueryBox · in a form", () => {
  it("is a field of the enclosing form, which Enter does not submit", () => {
    const onSubmit = vi.fn();
    const outer = vi.fn((e: FormEvent) => e.preventDefault());
    const utils = render(
      <form onSubmit={outer}>
        <Harness onSubmit={onSubmit} />
      </form>,
    );
    expect(utils.container.querySelectorAll("form")).toHaveLength(1);
    const input = utils.getByLabelText("Search");
    act(() => input.focus());
    fireEvent.change(input, { target: { value: "部署" } });
    // `false` is a prevented default, so no implicit submission follows.
    expect(fireEvent.keyDown(input, { key: "Enter" })).toBe(false);
    expect(onSubmit).toHaveBeenCalledWith("部署", {
      from: "input",
      panelOpen: true,
    });
    expect(outer).not.toHaveBeenCalled();
  });
});

describe("QueryBox · history", () => {
  const PAST = ["flaky test", "Flaky tests on CI", "a flaky test", "is:open"];
  const option = (box: ReturnType<typeof mount>, text: string) =>
    box.options().find((o) => o.textContent === text) as HTMLElement;
  const removeOf = (row: Element) =>
    row.querySelector("[data-slot=query-history-remove]") as HTMLElement;
  const highlighted = (box: ReturnType<typeof mount>) =>
    document.getElementById(
      box.input.getAttribute("aria-activedescendant") ?? "",
    )?.textContent;

  it("shows a past query's × on the highlighted row and the row under the pointer, on every row on touch", () => {
    const box = mount({ past: PAST });
    act(() => box.input.focus());
    box.key("ArrowDown");
    const [lit, pointed, rest] = box.options() as HTMLElement[];
    if (!lit || !pointed || !rest) throw new Error("three rows wanted");
    expect(lit.getAttribute("aria-selected")).toBe("true");
    // Under the pointer, as a test marks it.
    pointed.setAttribute("data-hover", "");
    expect(rest.getAttribute("aria-selected")).toBe("false");
    expect(partCascaded(removeOf(lit), "visibility")).toBe("visible");
    expect(partCascaded(removeOf(pointed), "visibility")).toBe("visible");
    expect(partCascaded(removeOf(rest), "visibility")).toBe("hidden");
    for (const row of [lit, pointed, rest])
      expect(
        partCascaded(removeOf(row), "visibility", { touch: true }),
      ).toBeUndefined();
    // Muted, and kept to the row's height, as a ghost button's look would not.
    const remove = removeOf(rest);
    expect(readPart(remove, "button")).toEqual({
      variant: "ghost",
      size: "icon-xs",
    });
    expect(partCascaded(remove, "color")).toBe(
      drawn("query-history-remove", "text-muted-foreground", "color"),
    );
    expect(partCascaded(remove, "margin-top")).toBe(
      drawn("query-history-remove", "-my-1", "margin-top"),
    );
    expect(partCascaded(remove, "color", { hover: true })).toBe(
      drawn("query-history-remove", "hover:text-foreground", "color", {
        hover: true,
      }),
    );
  });

  it("puts past queries the value begins above the submit row, those it is only part of below", () => {
    const box = mount({ past: PAST });
    box.type("flaky");
    expect(box.texts()).toEqual([
      "flaky test",
      "Flaky tests on CI",
      "Search for “flaky”",
      "a flaky test",
    ]);
  });

  it("leaves out the past query the value already is, whatever its case", () => {
    const box = mount({ past: PAST });
    box.type("Flaky Test");
    expect(box.texts()).toEqual([
      "Flaky tests on CI",
      "Search for “Flaky Test”",
      "a flaky test",
    ]);
  });

  it("lists every past query when the box is empty, open on focus", () => {
    const box = mount({ past: PAST });
    act(() => box.input.focus());
    expect(box.listbox()).not.toBeNull();
    expect(box.texts().slice(0, PAST.length + 1)).toEqual([
      ...PAST,
      "Search for “”",
    ]);
  });

  it("gives completions and the app's rows the limit first", () => {
    const past = ["label:area:web is:open", "label:kind:bug"];
    const tight = mount({ past, limit: 2 });
    tight.type("label:");
    expect(tight.texts()).toEqual([
      "area:web",
      "kind:bug",
      "Search for “label:”",
    ]);
    tight.unmount();
    const box = mount({
      past,
      limit: 4,
      sources: [pastRows(["label:mine"], { matched: true, yields: false })],
    });
    box.type("label:");
    expect(box.texts()).toEqual([
      "label:mine",
      "area:web",
      "kind:bug",
      "label:area:web is:open",
      "Search for “label:”",
    ]);
  });

  it("loads the highlighted past query whole on Tab, caret at its end", () => {
    const onSubmit = vi.fn();
    const box = mount({ past: PAST, onSubmit });
    box.type("fla");
    box.key("ArrowDown");
    box.key("Tab");
    expect(box.input.value).toBe("flaky test");
    expect(box.input.selectionStart).toBe("flaky test".length);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits the highlighted past query on Enter, in place of the value", () => {
    const onSubmit = vi.fn();
    const box = mount({ past: PAST, onSubmit });
    box.type("fla");
    box.key("ArrowDown");
    box.key("ArrowDown");
    box.key("Enter");
    expect(onSubmit).toHaveBeenCalledWith("Flaky tests on CI", {
      from: "history",
    });
    expect(box.input.value).toBe("Flaky tests on CI");
    expect(box.listbox()).toBeNull();
  });

  it("submits a past query from an empty box", () => {
    const onSubmit = vi.fn();
    const box = mount({ past: PAST, onSubmit });
    act(() => box.input.focus());
    box.key("ArrowDown");
    box.key("Enter");
    expect(onSubmit).toHaveBeenCalledWith("flaky test", { from: "history" });
  });

  it("submits a clicked past query", () => {
    const onSubmit = vi.fn();
    const box = mount({ past: PAST, onSubmit });
    box.type("open");
    fireEvent.click(option(box, "is:open"));
    expect(onSubmit).toHaveBeenCalledWith("is:open", { from: "history" });
    expect(box.input.value).toBe("is:open");
  });

  it("forgets the highlighted past query on Shift+Delete, the highlight passing to the next", () => {
    const onRemovePast = vi.fn();
    const box = mount({ past: ["one a", "one b", "one c"], onRemovePast });
    box.type("one");
    box.key("ArrowDown");
    expect(box.key("Delete", { shiftKey: true })).toBe(false);
    expect(onRemovePast).toHaveBeenLastCalledWith("one a");
    expect(box.texts()).toEqual(["one b", "one c", "Search for “one”"]);
    expect(highlighted(box)).toBe("one b");
    box.key("Delete", { shiftKey: true });
    expect(highlighted(box)).toBe("one c");
    expect(box.listbox()).not.toBeNull();
  });

  it("passes the highlight back up when the last row goes", () => {
    const box = mount({ past: ["one x9", "two x9"] });
    // Neither begins with the value, so both stand below the submit row.
    box.type("x9");
    expect(box.texts()).toEqual(["Search for “x9”", "one x9", "two x9"]);
    box.key("End");
    box.key("Delete", { shiftKey: true });
    expect(box.texts()).toEqual(["Search for “x9”", "one x9"]);
    expect(highlighted(box)).toBe("one x9");
  });

  it("passes the highlight to the next row after an app row's remove too", () => {
    const remove = vi.fn();
    const box = mount({
      sources: [pastRows(["部署 a", "部署 b"], { remove })],
    });
    box.type("部署");
    box.key("ArrowDown");
    box.key("ArrowDown");
    expect(highlighted(box)).toBe("部署 a");
    box.key("Delete", { shiftKey: true });
    expect(remove).toHaveBeenCalledWith({ q: "部署 a" });
    // The app's remove is a spy that keeps the row, so the next row is
    // still the one after it.
    expect(highlighted(box)).toBe("部署 b");
  });

  it("forgets a past query from its ×, submitting nothing and highlighting nothing", () => {
    const onSubmit = vi.fn();
    const onRemovePast = vi.fn();
    const box = mount({ past: PAST, onSubmit, onRemovePast });
    box.type("flaky");
    const row = option(box, "flaky test");
    fireEvent.mouseMove(row);
    expect(row.getAttribute("aria-selected")).toBe("true");
    expect(fireEvent.click(removeOf(row))).toBe(false);
    expect(onRemovePast).toHaveBeenCalledWith("flaky test");
    expect(onSubmit).not.toHaveBeenCalled();
    expect(box.texts()).not.toContain("flaky test");
    expect(box.input.getAttribute("aria-activedescendant")).toBeNull();
    expect(box.listbox()).not.toBeNull();
  });

  it("draws a past query in the schema's colours, its × hidden from the tree", () => {
    const box = mount({ past: ["is:open flaky"] });
    act(() => box.input.focus());
    const row = option(box, "is:open flaky");
    expect(row.tagName).toBe("DIV");
    // Painted as the input paints it: the key in a span of its own.
    expect(row.querySelector("span span")).not.toBeNull();
    expect(removeOf(row).getAttribute("aria-hidden")).toBe("true");
    // The option's name is the query alone: no control nested in it, and
    // no label laid over it.
    expect(row.querySelector("button, a, [tabindex='0']")).toBeNull();
    expect(row.hasAttribute("aria-label")).toBe(false);
    const named = row.cloneNode(true) as HTMLElement;
    for (const hidden of named.querySelectorAll("[aria-hidden]")) {
      hidden.remove();
    }
    expect(named.textContent).toBe("is:open flaky");
  });

  it("makes each past query a link to its results, given `queryHref`", () => {
    const onSubmit = vi.fn();
    const box = mount({
      past: PAST,
      onSubmit,
      queryHref: (q) => `/search?q=${encodeURIComponent(q)}`,
    });
    box.type("open");
    const row = option(box, "is:open");
    expect(row.tagName).toBe("A");
    expect(row.getAttribute("role")).toBe("option");
    expect(row.getAttribute("href")).toBe("/search?q=is%3Aopen");
    // A modified click is the browser's: a new tab, the box still open.
    expect(fireEvent.click(row, { ctrlKey: true })).toBe(true);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(box.listbox()).not.toBeNull();
    // A plain one is the app's, which decides where the query goes.
    expect(fireEvent.click(row)).toBe(false);
    expect(onSubmit).toHaveBeenCalledWith("is:open", { from: "history" });
  });

  it("keeps a click on a link row's × from going anywhere", () => {
    const onSubmit = vi.fn();
    const box = mount({ past: PAST, onSubmit, queryHref: (q) => `#${q}` });
    box.type("open");
    const remove = removeOf(option(box, "is:open"));
    const middle = new MouseEvent("auxclick", {
      bubbles: true,
      cancelable: true,
      button: 1,
    });
    expect(fireEvent(remove, middle)).toBe(false);
    expect(fireEvent.click(remove, { metaKey: true })).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(box.texts()).not.toContain("is:open");
  });
});

describe("QueryBox · value rows the app draws", () => {
  type Member = { value: string; hint?: string; login: string };
  const members: Member[] = [
    { value: "alice", hint: "Alice", login: "alice" },
    // The schema's own `@me`, restated with who that is.
    { value: "@ME", hint: "Alice", login: "alice" },
  ];
  const MEMBERS: ValueProviders = {
    ...PROVIDERS,
    member: { options: members },
  };

  it("draws the app's mark and words for a value, its hint still after them", () => {
    const renderValue = vi.fn(
      ({ option, spec }: CompletionValue): ValueRowContent | undefined => {
        if (spec.kind !== "named") return undefined;
        if (spec.source === "label")
          return { body: <b data-chip>{option.value}</b> };
        if (spec.source === "member")
          return {
            leading: (
              <span data-slot="avatar">{(option as Member).login[0]}</span>
            ),
          };
        return undefined;
      },
    );
    const box = mount({ providers: MEMBERS, renderValue });
    box.type("label:");
    const chip = box.options()[0]?.querySelector("[data-chip]");
    expect(chip?.textContent).toBe("area:web");
    // The words take the monospace text's place; nothing else is drawn.
    expect(
      box.options()[0]?.querySelector("[data-slot=query-box-option-value]"),
    ).toBeNull();
    expect(box.options()[0]?.querySelector("svg")).not.toBeNull();

    box.type("assignee:");
    const row = box.options()[0] as HTMLElement;
    const lead = row.querySelector("[data-slot=query-value-leading]");
    expect(lead?.getAttribute("aria-hidden")).toBe("true");
    expect(lead?.textContent).toBe("a");
    // In the icon's place, and the value and hint as ever after it.
    expect(row.querySelector("svg")).toBeNull();
    expect(row.textContent).toBe("a@MEAlice");
    expect(renderValue).toHaveBeenCalledWith({
      option: { value: "@ME", hint: "Alice", login: "alice" },
      key: "assignee",
      spec: todouSchema.qualifiers.assignee?.value,
    });
  });

  it("sizes the app's avatar however deep it put it, a badged one a step up", () => {
    const box = mount({
      providers: MEMBERS,
      renderValue: () => ({ leading: <span data-slot="avatar" /> }),
    });
    box.type("assignee:");
    const lead = box
      .options()[0]
      ?.querySelector("[data-slot=query-value-leading]");
    if (!lead) throw new Error("no leading");
    // However deep the app put it, not only as a direct child.
    const deep = lead.appendChild(document.createElement("span"));
    const avatar = deep.appendChild(document.createElement("span"));
    avatar.className = partClass("avatar");
    for (const property of ["width", "height"])
      expect(partCascaded(avatar, property), property).toBe(
        drawn("avatar", "size-4.5", property),
      );
    const badge = avatar.appendChild(document.createElement("span"));
    badge.className = partClass("avatar-badge");
    for (const property of ["width", "height"])
      expect(partCascaded(avatar, property), property).toBe(
        drawn("avatar", "size-5", property),
      );
    // No taller row for it: it reaches past the line instead.
    expect(partCascaded(avatar, "margin-top")).toBe(
      drawn("avatar", "-my-px", "margin-top"),
    );
  });

  it("offers a value its provider restates once, in the schema's place", () => {
    const box = mount({ providers: MEMBERS });
    box.type("assignee:");
    expect(box.texts()).toEqual([
      "@MEAlice",
      "aliceAlice",
      "Search for “assignee:”",
    ]);
  });

  it("draws the box's own row for what the app leaves, and asks nothing for a key", () => {
    const renderValue = vi.fn(() => undefined);
    const box = mount({ renderValue });
    box.type("har");
    expect(renderValue).not.toHaveBeenCalled();
    box.type("state:");
    expect(renderValue).toHaveBeenCalled();
    const row = box.options()[0] as HTMLElement;
    const text = row.querySelector(
      "[data-slot=query-box-option-value]",
    ) as HTMLElement;
    expect(text.textContent).toBe("open");
    // A value is a word of the query like the rest of the row's, not code.
    expect(partCascaded(text, "font-family")).toBeUndefined();
    expect(row.querySelector("[data-slot=query-value-leading]")).toBeNull();
  });

  it("ends the row with what the app draws after the hint, read as part of it", () => {
    const box = mount({
      renderValue: ({ option }) =>
        option.value === "closed"
          ? { trailing: <svg role="img" aria-label="current" /> }
          : undefined,
    });
    box.type("state:");
    const [open, closed] = box.options() as HTMLElement[];
    expect(open?.querySelector("[data-slot=query-value-trailing]")).toBeNull();
    const trailing = closed?.querySelector("[data-slot=query-value-trailing]");
    expect(trailing?.previousElementSibling?.textContent).not.toBe("");
    expect(closed?.lastElementChild).toBe(trailing);
    const mark = trailing?.querySelector("[aria-label=current]") as Element;
    expect(mark).not.toBeNull();
    // At the row's end, its icon as large as the row's own.
    expect(partCascaded(trailing as Element, "margin-left")).toBe(
      drawn("query-value-trailing", "ml-auto", "margin-left"),
    );
    for (const property of ["width", "height"])
      expect(partCascaded(mark, property), property).toBe(
        drawn("query-value-trailing", "size-3.5", property),
      );
  });
});

describe("QueryBox · app rows that complete", () => {
  /** A word the schema cannot complete: a project's prefix, as todou's are. */
  const prefixes = (options: Partial<RowSource<Past>> = {}) =>
    pastRows([], {
      id: "prefix",
      matched: true,
      yields: false,
      completes: true,
      rows: [{ q: "ACC-" }],
      apply: () => ({ value: "ACC-", caret: 4 }),
      ...options,
    });

  it("takes the highlighted row on Enter, stays open and submits nothing", () => {
    const onSubmit = vi.fn();
    const box = mount({ onSubmit, sources: [prefixes()] });
    box.type("ac");
    expect(box.texts()).toEqual(["ACC-", "Search for “ac”"]);
    box.key("ArrowDown");
    box.key("Enter");
    expect(box.input.value).toBe("ACC-");
    expect(box.input.selectionStart).toBe(4);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(box.listbox()).not.toBeNull();
  });

  it("takes a clicked row the same way", () => {
    const onSubmit = vi.fn();
    const box = mount({ onSubmit, sources: [prefixes()] });
    box.type("ac");
    fireEvent.click(box.options()[0] as Element);
    expect(box.input.value).toBe("ACC-");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("is what Tab takes with nothing highlighted, above the submit row only", () => {
    const box = mount({ sources: [prefixes()] });
    box.type("ac");
    box.key("Tab");
    expect(box.input.value).toBe("ACC-");
    box.unmount();
    // Below the submit row it is only there to be read, as the key table is.
    const below = mount({ sources: [prefixes({ matched: false })] });
    below.type("ac");
    expect(below.texts()).toEqual(["Search for “ac”", "ACC-"]);
    expect(below.key("Tab")).toBe(true);
    expect(below.input.value).toBe("ac");
  });

  it("submits a row whose `apply` gives nothing, as any app row", () => {
    const onSubmit = vi.fn();
    const box = mount({
      onSubmit,
      sources: [prefixes({ apply: () => null })],
    });
    box.type("ac");
    box.key("ArrowDown");
    box.key("Enter");
    expect(onSubmit).toHaveBeenCalledWith("ac", {
      from: "row",
      row: { q: "ACC-" },
    });
  });
});

describe("QueryBox · busy", () => {
  it("marks the input busy while the app waits on what it was given", () => {
    const idle = mount();
    expect(idle.input.hasAttribute("aria-busy")).toBe(false);
    idle.unmount();
    const box = mount({ busy: true });
    expect(box.input.getAttribute("aria-busy")).toBe("true");
  });
});

describe("QueryBox · without a submit row", () => {
  /**
   * A box that only jumps, as todou's outside a project: a project's prefix
   * it finishes, and the cards a whole reference names it goes to.
   */
  const jumps = (value: string): RowSource<Past>[] => {
    const word = value.trim().toLowerCase();
    const finishing =
      word !== "" && "todou/".startsWith(word) && word !== "todou/";
    return [
      pastRows([], {
        id: "prefix",
        matched: finishing,
        yields: false,
        completes: true,
        rows: finishing ? [{ q: "todou/" }] : [],
        apply: () => ({ value: "todou/", caret: 6 }),
      }),
      pastRows([], {
        id: "card",
        matched: word.startsWith("tod"),
        yields: false,
        rows: word.startsWith("tod")
          ? [{ q: "todou/12" }, { q: "todou/7" }]
          : [],
      }),
    ];
  };
  /** Nothing to search, so no keys either. */
  const noSyntax = defineQuerySchema({ qualifiers: {} });
  const mountJumps = (props: Parameters<typeof Harness>[0] = {}) =>
    mount({ noSubmitRow: true, schema: noSyntax, sources: jumps, ...props });

  it("draws none, and opens only with rows to show", () => {
    const box = mountJumps();
    act(() => box.input.focus());
    expect(box.listbox()).toBeNull();
    expect(box.input.getAttribute("aria-expanded")).toBe("false");
    box.type("zz");
    expect(box.listbox()).toBeNull();
    expect(box.input.getAttribute("aria-expanded")).toBe("false");
    box.type("tod");
    expect(box.texts()).toEqual(["todou/", "todou/12", "todou/7"]);
    expect(box.input.getAttribute("aria-expanded")).toBe("true");
  });

  it("still opens on focus for past queries", () => {
    const box = mountJumps({ past: ["todou/12"] });
    act(() => box.input.focus());
    expect(box.texts()).toEqual(["todou/12"]);
  });

  it("takes the first matched completion on Tab with nothing highlighted", () => {
    const box = mountJumps();
    box.type("tod");
    box.key("Tab");
    expect(box.input.value).toBe("todou/");
    expect(box.input.selectionStart).toBe(6);
    box.unmount();
    const keys = mountJumps({ schema: todouSchema });
    keys.type("ass");
    keys.key("Tab");
    expect(keys.input.value).toBe("assignee:");
  });

  it("leaves the key table under an empty word to be read, not taken on Tab", () => {
    const box = mountJumps({ schema: todouSchema });
    box.type("x ");
    expect(box.listbox()).not.toBeNull();
    expect(box.key("Tab")).toBe(true);
    expect(box.input.value).toBe("x ");
  });

  it("walks only the rows it draws, aria-activedescendant following", () => {
    const box = mountJumps();
    box.type("tod");
    const ids = box.options().map((o) => o.id);
    box.key("ArrowDown");
    expect(box.input.getAttribute("aria-activedescendant")).toBe(ids[0]);
    box.key("End");
    expect(box.input.getAttribute("aria-activedescendant")).toBe(ids[2]);
    box.key("ArrowDown");
    expect(box.input.getAttribute("aria-activedescendant")).toBe(ids[2]);
    box.key("Home");
    box.key("ArrowUp");
    expect(box.input.hasAttribute("aria-activedescendant")).toBe(false);
  });

  it("hands Enter on nothing to onSubmit, and stays as it was when refused", () => {
    const onSubmit = vi.fn(() => false);
    const onOpenChange = vi.fn();
    const box = mountJumps({ onSubmit, onOpenChange });
    box.type("tod");
    box.key("Enter");
    expect(onSubmit).toHaveBeenCalledWith("tod", {
      from: "input",
      panelOpen: true,
    });
    expect(box.listbox()).not.toBeNull();
    expect(box.input.getAttribute("aria-expanded")).toBe("true");
    expect(onOpenChange.mock.calls).toEqual([[true]]);
  });

  it("keeps the highlight on a refused row", () => {
    const onSubmit = vi.fn(() => false);
    const box = mountJumps({ onSubmit });
    box.type("tod");
    box.key("ArrowDown");
    box.key("ArrowDown");
    const id = box.options()[1]?.id;
    box.key("Enter");
    expect(onSubmit).toHaveBeenCalledWith("tod", {
      from: "row",
      row: { q: "todou/12" },
    });
    expect(box.input.getAttribute("aria-activedescendant")).toBe(id);
    expect(box.options()[1]?.getAttribute("aria-selected")).toBe("true");
  });

  it("closes once the app takes a row", () => {
    const onSubmit = vi.fn();
    const box = mountJumps({ onSubmit });
    box.type("tod");
    box.key("ArrowDown");
    box.key("ArrowDown");
    box.key("Enter");
    expect(onSubmit).toHaveBeenCalledWith("tod", {
      from: "row",
      row: { q: "todou/12" },
    });
    expect(box.listbox()).toBeNull();
    expect(box.input.hasAttribute("aria-activedescendant")).toBe(false);
  });

  it("submits a reference no row names, for the app to look up", () => {
    const onSubmit = vi.fn();
    const box = mountJumps({ onSubmit });
    box.type("BILL-12");
    expect(box.listbox()).toBeNull();
    box.key("Enter");
    expect(onSubmit).toHaveBeenCalledWith("BILL-12", {
      from: "input",
      panelOpen: false,
    });
  });
});

describe("QueryBox · a submission the app refuses", () => {
  it("leaves the panel open and the query as typed, from the submit row too", () => {
    const onSubmit = vi.fn(() => false);
    const box = mount({ onSubmit });
    box.type("flaky");
    box.key("Enter");
    expect(box.listbox()).not.toBeNull();
    box.key("ArrowDown");
    box.key("Enter");
    expect(onSubmit).toHaveBeenLastCalledWith("flaky", { from: "submit-row" });
    expect(box.options()[0]?.getAttribute("aria-selected")).toBe("true");
    expect(box.input.value).toBe("flaky");
  });

  it("takes a refused past query back out of the box", () => {
    const onSubmit = vi.fn(() => false);
    const box = mount({ onSubmit, past: ["is:open", "flaky test"] });
    box.type("fl");
    box.key("ArrowDown");
    box.key("Enter");
    expect(onSubmit).toHaveBeenCalledWith("flaky test", { from: "history" });
    expect(box.input.value).toBe("fl");
    expect(box.options()[0]?.getAttribute("aria-selected")).toBe("true");
  });

  it("takes anything else returned, a navigation's promise say", () => {
    const box = mount({ onSubmit: () => Promise.resolve() });
    box.type("flaky");
    box.key("Enter");
    expect(box.listbox()).toBeNull();
  });
});

// It narrows what is under it and keeps no value, as a SearchInput does.
describe("QueryBox · its field", () => {
  it("is a groove with no rim, in the fields' own states", () => {
    const box = mount();
    const field = box.input.closest(
      "[data-slot=highlighted-input]",
    ) as HTMLElement;
    expect(partCascaded(field, "background-color")).toBe(
      drawn("highlighted-input", "bg-groove", "background-color"),
    );
    expect(partCascaded(field, "--tw-shadow")).toBe("var(--orz-shadow-groove)");
    for (const looks of [{}, { hover: true }] as const)
      expect(partCascaded(field, "--tw-inset-ring-color", looks)).toBe(
        drawn(
          "highlighted-input",
          "inset-ring-transparent",
          "--tw-inset-ring-color",
        ),
      );
    // Invalid, it has the destructive rim any field has.
    box.input.setAttribute("aria-invalid", "true");
    expect(partCascaded(field, "--tw-inset-ring-color")).toBe(
      drawn(
        "highlighted-input",
        "inset-ring-destructive",
        "--tw-inset-ring-color",
      ),
    );
  });
});

describe("QueryBox · leading", () => {
  it("draws what leads the field on the well's lit middle, not the box's", () => {
    const utils = render(
      <QueryBox<Past>
        schema={todouSchema}
        providers={PROVIDERS}
        value=""
        onValueChange={() => {}}
        onSubmit={() => {}}
        inputProps={{ "aria-label": "Search" }}
        leading={<svg data-glass="" />}
      />,
    );
    const glass = utils.container.querySelector("[data-glass]") as Element;
    const place = glass.parentElement as HTMLElement;
    expect(place.dataset.slot).toBe("query-box-leading");
    expect(partCascaded(place, "position")).toBe("absolute");
    expect(partCascaded(place, "top")).toMatch(
      /^calc\(50% \+ var\(--orz-sunken-centre\b/,
    );
    expect(partCascaded(place, "translate")).toBe("0 -50%");
    expect(partCascaded(place, "pointer-events")).toBe("none");
    for (const property of ["width", "height"])
      expect(partCascaded(glass, property), property).toBe(
        drawn("query-box-leading", "size-3.5", property),
      );
    // Faded only with a disabled field.
    expect(partCascaded(place, "opacity")).toBeUndefined();
  });

  it("fades what leads the field with a disabled field, which it sits outside", () => {
    const utils = render(
      <QueryBox<Past>
        schema={todouSchema}
        providers={PROVIDERS}
        value=""
        onValueChange={() => {}}
        onSubmit={() => {}}
        inputProps={{ "aria-label": "Search", disabled: true }}
        leading={<svg data-glass="" />}
      />,
    );
    const place = utils.container.querySelector("[data-glass]")
      ?.parentElement as HTMLElement;
    const root = place.closest("search") as HTMLElement;
    expect(root.contains(utils.getByLabelText("Search"))).toBe(true);
    expect(root.dataset.slot).toBe("query-box");
    expect(partCascaded(place, "opacity")).toBe(
      drawn("query-box-leading", "opacity-50", "opacity"),
    );
  });

  it("starts the field's text past what leads it, on both of its layers", () => {
    const layers = (leading: boolean) => {
      const utils = render(
        <QueryBox<Past>
          schema={todouSchema}
          providers={PROVIDERS}
          value=""
          onValueChange={() => {}}
          onSubmit={() => {}}
          inputProps={{ "aria-label": "Search" }}
          {...(leading ? { leading: <svg data-glass="" /> } : {})}
        />,
      );
      const found = [
        utils.container.querySelector("[data-slot=highlighted-input-mirror]"),
        utils.getByLabelText("Search"),
      ] as Element[];
      return { utils, found };
    };
    const led = layers(true);
    for (const layer of led.found)
      expect(partCascaded(layer, "padding-left")).toBe(
        drawn("highlighted-input-field", "pl-[29px]", "padding-left"),
      );
    led.utils.unmount();
    for (const layer of layers(false).found)
      expect(partCascaded(layer, "padding-left")).toBe(
        drawn("highlighted-input-field", "px-2.5", "padding-left"),
      );
  });
});

/** An app's rows under a heading: each a page whose title holds the value. */
function pages(
  id: string,
  label: string | undefined,
  titles: readonly string[],
): (value: string) => RowSource<Past> {
  return (value) => {
    const rows = value.trim() === "" ? [] : titles.map((q): Past => ({ q }));
    return {
      id,
      ...(label === undefined ? {} : { label }),
      matched: rows.length > 0,
      rows,
      key: (row) => row.q,
      render: (row, option) => (
        <div {...option} data-row={id}>
          {row.q}
        </div>
      ),
    };
  };
}

const both =
  (...each: ((value: string) => RowSource<Past>)[]) =>
  (value: string) =>
    each.map((source) => source(value));

describe("QueryBox · groups", () => {
  const nameOf = (group: Element, root: HTMLElement) =>
    root.querySelector(`[id="${group.getAttribute("aria-labelledby")}"]`)
      ?.textContent;

  it("heads each labelled source's rows, and names the group by it", () => {
    const box = mount({
      noSubmitRow: true,
      sources: both(
        pages("pages", "Pages", ["Theming", "Themes"]),
        pages("text", "In the text", ["Styles"]),
      ),
    });
    box.type("them");
    const groups = [...box.container.querySelectorAll('[role="group"]')];
    expect(groups.map((g) => nameOf(g, box.container))).toEqual([
      "Pages",
      "In the text",
    ]);
    expect(
      groups.map((g) => [...g.querySelectorAll('[role="option"]')].length),
    ).toEqual([2, 1]);
    const headings = box.container.querySelectorAll(
      "[data-slot=query-group-heading]",
    );
    expect([...headings].map((h) => h.getAttribute("role"))).toEqual([
      "presentation",
      "presentation",
    ]);
  });

  it("sets a heading as a menu's group heading, in as far as the rows' words", () => {
    const box = mount({
      noSubmitRow: true,
      sources: both(pages("pages", "Pages", ["Theming"])),
    });
    box.type("them");
    const heading = box.container.querySelector(
      "[data-slot=query-group-heading]",
    ) as HTMLElement;
    for (const [property, classes] of [
      ["font-size", "text-ui-sm"],
      ["font-weight", "font-normal"],
      ["color", "text-muted-foreground"],
      ["padding-left", "px-[9px]"],
      ["padding-top", "pt-[5px]"],
      ["padding-bottom", "pb-1"],
    ])
      expect(partCascaded(heading, property), property).toBe(
        drawn("query-group-heading", classes, property),
      );
    expect(partCascaded(heading, "padding-left")).toBe(
      partCascaded(box.options()[0] as Element, "padding-left"),
    );
  });

  it("draws a heading even for the only group, and none for a group with no rows", () => {
    const box = mount({
      noSubmitRow: true,
      sources: both(pages("pages", "Pages", ["Theming"]), () => ({
        ...pages("text", "In the text", [])("x"),
        rows: [],
      })),
    });
    box.type("them");
    const headings = [
      ...box.container.querySelectorAll("[data-slot=query-group-heading]"),
    ].map((h) => h.textContent);
    expect(headings).toEqual(["Pages"]);
  });

  it("heads the history only after a labelled group", () => {
    const empty = mount({
      noSubmitRow: true,
      past: ["theming", "nord"],
      extra: { historyLabel: "Recent" },
    });
    empty.type("");
    expect(empty.texts().slice(0, 2)).toEqual(["theming", "nord"]);
    expect(empty.container.querySelector('[role="group"]')).toBeNull();
    empty.unmount();

    const box = mount({
      noSubmitRow: true,
      past: ["theming tokens"],
      sources: both(pages("pages", "Pages", ["Theming"])),
      extra: { historyLabel: "Recent" },
    });
    box.type("them");
    const groups = [...box.container.querySelectorAll('[role="group"]')];
    expect(groups.map((g) => nameOf(g, box.container))).toEqual([
      "Pages",
      "Recent",
    ]);
    expect(groups[1]?.textContent).toContain("theming tokens");
  });

  it("scrolls a row in a group into view, its heading along with the first", () => {
    const scroll = vi.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scroll;
    try {
      const box = mount({
        noSubmitRow: true,
        sources: both(
          pages("pages", "Pages", ["Theming"]),
          pages("text", "In the text", ["Styles", "Surfaces"]),
        ),
      });
      box.type("s");
      box.key("ArrowDown");
      box.key("ArrowDown");
      const second = box.options()[1] as HTMLElement;
      expect(second.parentElement?.getAttribute("role")).toBe("group");
      const heading = second.previousElementSibling;
      expect(scroll.mock.contexts.slice(-2)).toEqual([heading, second]);
      box.key("ArrowDown");
      expect(scroll.mock.contexts.at(-1)).toBe(box.options()[2]);
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });
});

describe("QueryBox · status", () => {
  it("opens the panel on its words alone, and puts them after any rows", () => {
    const status = (value: string) =>
      value.trim() === "" ? undefined : `Nothing matches “${value}”.`;
    function Box({ titles }: { titles: string[] }) {
      const [value, setValue] = useState("");
      return (
        <QueryBox<Past>
          schema={todouSchema}
          providers={PROVIDERS}
          value={value}
          onValueChange={setValue}
          onSubmit={() => {}}
          sources={[pages("pages", "Pages", titles)(value)]}
          status={status(value)}
          inputProps={{ "aria-label": "Search" }}
        />
      );
    }
    const utils = render(<Box titles={[]} />);
    const input = utils.getByLabelText("Search") as HTMLInputElement;
    act(() => input.focus());
    fireEvent.change(input, { target: { value: "xyzzy" } });
    const listbox = utils.container.querySelector('[role="listbox"]');
    expect(listbox?.textContent).toBe("Nothing matches “xyzzy”.");
    utils.rerender(<Box titles={["Theming"]} />);
    const last = utils.container.querySelector('[role="listbox"]')
      ?.lastElementChild as HTMLElement;
    expect(last.getAttribute("data-slot")).toBe("query-status");
    expect(last.previousElementSibling?.getAttribute("role")).toBe("group");
  });

  it("draws its words alone as the panel's whole answer, and after rows as one more line", () => {
    const alone = mount({
      noSubmitRow: true,
      extra: { status: "Searching…" },
    });
    alone.type("xyzzy");
    const only = alone.container.querySelector(
      "[data-slot=query-status]",
    ) as HTMLElement;
    expect(alone.options()).toEqual([]);
    expect(partCascaded(only, "padding-top")).toBe(
      drawn("query-status", "py-4", "padding-top"),
    );
    expect(partCascaded(only, "text-align")).toBe("center");
    alone.unmount();

    const after = mount({ extra: { status: "Searching…" } });
    after.type("har");
    const last = after.container.querySelector(
      "[data-slot=query-status]",
    ) as HTMLElement;
    expect(after.options().length).toBeGreaterThan(0);
    expect(partCascaded(last, "padding-top")).toBe(
      drawn("query-status", "py-1.5", "padding-top"),
    );
    expect(partCascaded(last, "text-align")).toBeUndefined();
    for (const el of [only, last])
      expect(partCascaded(el, "color")).toBe(
        drawn("query-status", "text-muted-foreground", "color"),
      );
  });

  it("speaks the count and its words from a region kept outside the panel", () => {
    vi.useFakeTimers();
    try {
      const box = mount({
        noSubmitRow: true,
        sources: both(pages("pages", "Pages", ["Theming", "Themes"])),
        extra: {
          countLabel: (n) => `${n} results`,
          status: "Search is unavailable right now.",
        },
      });
      const regions = () => [
        ...box.container.querySelectorAll('[role="status"]'),
      ];
      expect(regions().length).toBe(2);
      expect(regions().every((r) => !box.listbox()?.contains(r))).toBe(true);
      box.type("them");
      act(() => vi.advanceTimersByTime(500));
      expect(
        regions()
          .map((r) => r.textContent)
          .join(""),
      ).toBe("2 results. Search is unavailable right now.");
      box.key("Escape");
      expect(box.listbox()).toBeNull();
      expect(regions().length).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("speaks its words alone when there are no rows", () => {
    vi.useFakeTimers();
    try {
      const box = mount({
        noSubmitRow: true,
        extra: { status: "Searching…", countLabel: (n) => `${n} results` },
      });
      box.type("xyzzy");
      act(() => vi.advanceTimersByTime(500));
      expect(
        [...box.container.querySelectorAll('[role="status"]')]
          .map((r) => r.textContent)
          .join(""),
      ).toBe("Searching…");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("QueryBox · how many suggestions typing left", () => {
  const said = (box: ReturnType<typeof mount>) =>
    [...box.container.querySelectorAll('[role="status"]')]
      .map((r) => r.textContent)
      .join("");
  const rest = (ms = 500) => act(() => vi.advanceTimersByTime(ms));
  /** Every row but the one that submits what is typed. */
  const offered = (box: ReturnType<typeof mount>) =>
    box.options().filter((o) => o.getAttribute("data-row") !== "submit").length;

  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("says it by itself, once the typing rests, and leaves the submit row out (UI-286)", () => {
    const box = mount();
    box.type("label:");
    rest(300);
    box.type("label:a");
    rest(499);
    expect(said(box)).toBe("");
    rest(1);
    expect(box.texts()).toEqual(["area:web", "Search for “label:a”"]);
    expect(said(box)).toBe("1 suggestion");
    box.type("label:");
    rest();
    expect(offered(box)).toBe(2);
    expect(said(box)).toBe("2 suggestions");
  });

  it("says there are none at every rest, in words a reader hears again (UI-286)", () => {
    const box = mount();
    const regions = () =>
      [...box.container.querySelectorAll('[role="status"]')].map(
        (r) => r.textContent,
      );
    box.type("xyzzy");
    rest();
    expect(box.texts()).toEqual(["Search for “xyzzy”"]);
    expect(said(box)).toBe("No suggestions");
    const first = regions();
    box.type("xyzzy plugh");
    rest();
    expect(said(box)).toBe("No suggestions");
    expect(regions()).toEqual([...first].reverse());
  });

  it("says so where the panel closed for want of rows, but not of a box emptied again", () => {
    const box = mount({ noSubmitRow: true });
    box.type("lab");
    expect(box.listbox()).not.toBeNull();
    box.type("xyzzy");
    rest();
    expect(box.listbox()).toBeNull();
    expect(said(box)).toBe("No suggestions");
    act(() => box.input.blur());
    expect(said(box)).toBe("");
    box.unmount();

    const jump = mount({
      noSubmitRow: true,
      schema: defineQuerySchema({ qualifiers: {} }),
    });
    jump.type("x");
    jump.type("");
    rest();
    expect(jump.listbox()).toBeNull();
    expect(said(jump)).toBe("");
  });

  it("is silent until the box is typed in, and over a row the arrows went on to", () => {
    const box = mount({ past: ["label:kind:bug", "is:open"] });
    act(() => box.input.focus());
    box.key("ArrowDown");
    rest();
    expect(offered(box)).toBeGreaterThan(0);
    expect(said(box)).toBe("");
    box.type("label:");
    rest(200);
    box.key("ArrowDown");
    rest();
    expect(said(box)).toBe("");
  });

  it("counts what a row written into the box leads to, untyped", () => {
    const box = mount();
    act(() => box.input.focus());
    const at = box.texts().findIndex((text) => text.startsWith("label:"));
    expect(at).toBeGreaterThanOrEqual(0);
    for (let i = 0; i <= at; i++) box.key("ArrowDown");
    box.key("Enter");
    expect(box.input.value).toBe("label:");
    rest();
    expect(said(box)).toBe("2 suggestions");
  });

  it("waits for a value list on its way, and counts it once", async () => {
    let answer = (_: { value: string }[]) => {};
    const box = mount({
      providers: {
        ...PROVIDERS,
        member: {
          search: () =>
            new Promise<{ value: string }[]>((resolve) => {
              answer = resolve;
            }),
        },
      },
    });
    box.type("assignee:");
    rest(2000);
    const before = offered(box);
    expect(said(box)).toBe("");
    await act(async () => answer([{ value: "alice" }, { value: "bot-one" }]));
    expect(offered(box)).toBe(before + 2);
    rest();
    expect(said(box)).toBe(`${before + 2} suggestions`);
  });

  it("leaves the count out for a countLabel of no words, at none as well", () => {
    const box = mount({ extra: { countLabel: () => "" } });
    box.type("label:");
    rest();
    expect(said(box)).toBe("");
    box.type("xyzzy");
    rest();
    expect(said(box)).toBe("");
  });
});

describe("QueryBox · highlightFirst", () => {
  const box = () =>
    mount({
      noSubmitRow: true,
      sources: both(pages("pages", "Pages", ["Theming", "Themes"])),
      extra: { highlightFirst: true },
    });
  const selected = (b: ReturnType<typeof mount>) =>
    b.options().map((o) => o.getAttribute("aria-selected"));

  it("highlights the first row while a word is typed, and Enter takes it", () => {
    const onSubmit = vi.fn();
    const b = mount({
      onSubmit,
      noSubmitRow: true,
      sources: both(pages("pages", "Pages", ["Theming", "Themes"])),
      extra: { highlightFirst: true },
    });
    b.type("them");
    expect(selected(b)).toEqual(["true", "false"]);
    expect(b.input.getAttribute("aria-activedescendant")).toBe(
      b.options()[0]?.id,
    );
    b.key("Enter");
    expect(onSubmit).toHaveBeenCalledWith("them", {
      from: "row",
      row: { q: "Theming" },
    });
  });

  it("stays on the first row on Up", () => {
    const b = box();
    b.type("them");
    b.key("ArrowUp");
    expect(selected(b)).toEqual(["true", "false"]);
    b.key("ArrowDown");
    b.key("ArrowUp");
    b.key("ArrowUp");
    expect(selected(b)).toEqual(["true", "false"]);
  });

  it("highlights nothing in an empty box or after a space", () => {
    const b = mount({
      noSubmitRow: true,
      past: ["theming"],
      sources: both(pages("pages", "Pages", ["Theming", "Themes"])),
      extra: { highlightFirst: true },
    });
    b.type("");
    expect(b.texts()[0]).toBe("theming");
    expect(selected(b)).not.toContain("true");
    b.type("them ");
    expect(selected(b)).not.toContain("true");
  });
});

describe("QueryBox · opening again", () => {
  it("opens on Down after Escape closed it", () => {
    const box = mount();
    box.type("label:");
    box.key("Escape");
    expect(box.listbox()).toBeNull();
    box.key("ArrowDown");
    expect(box.listbox()).not.toBeNull();
    expect(
      box.options().map((o) => o.getAttribute("aria-selected")),
    ).not.toContain("true");
  });

  it("opens on a click in the box after a submit closed it", () => {
    const box = mount();
    box.type("部署");
    box.key("Enter");
    expect(box.listbox()).toBeNull();
    fireEvent.click(box.input);
    expect(box.listbox()).not.toBeNull();
  });
});

describe("QueryBox · where the panel goes", () => {
  const placed = (box: ReturnType<typeof mount>) => {
    const panel = box.listbox() as HTMLElement;
    return Object.fromEntries(
      [
        "position",
        "top",
        "left",
        "inset-inline-start",
        "inset-inline-end",
        "width",
        "min-width",
        "translate",
      ]
        .map((property) => [property, partCascaded(panel, property)])
        .filter(([, value]) => value !== undefined),
    );
  };

  it("drops over the page centred on the box, by default", () => {
    const box = mount();
    box.type("label:");
    const root = box.container.querySelector("search") as HTMLElement;
    expect(readPart(root, "query-box")).toEqual({
      panel: "float",
      "list-align": "centered",
    });
    expect(placed(box)).toEqual({
      position: "absolute",
      top: "100%",
      left: "50%",
      width: "28rem",
      translate: "var(--tw-translate-x) var(--tw-translate-y)",
    });
    expect(partCascaded(box.listbox() as Element, "--tw-translate-x")).toBe(
      "calc(calc(1 / 2 * 100%) * -1)",
    );
  });

  it("grows back from the box's end with listAlign end", () => {
    const box = mount({ extra: { listAlign: "end" } });
    box.type("label:");
    const root = box.container.querySelector("search") as HTMLElement;
    expect(readPart(root, "query-box")).toEqual({
      panel: "float",
      "list-align": "end",
    });
    expect(placed(box)).toEqual({
      position: "absolute",
      top: "100%",
      "inset-inline-end": "0",
      width: "28rem",
    });
  });

  it("grows from the box's start as wide as the box with listAlign start, never too narrow for a row", () => {
    const box = mount({ extra: { listAlign: "start" } });
    box.type("label:");
    expect(placed(box)).toEqual({
      position: "absolute",
      top: "100%",
      "inset-inline-start": "0",
      width: "100%",
      "min-width": "min(20rem, 100vw - 2rem)",
    });
  });

  it("takes the caller's width over its own", () => {
    const box = mount({
      extra: { listAlign: "end", panelClassName: "w-[30rem]" },
    });
    box.type("label:");
    expect(partCascaded(box.listbox() as Element, "width")).toBe("30rem");
  });

  it("sits in the flow with no measured height when inline", () => {
    const box = mount({ extra: { panel: "inline" } });
    box.type("label:");
    const panel = box.listbox() as HTMLElement;
    expect(panel.style.maxHeight).toBe("");
    const root = box.container.querySelector("search") as HTMLElement;
    expect(readPart(root, "query-box")?.panel).toBe("inline");
    // As wide as the box, wherever a floating one would grow from, and framed by what holds it.
    expect(placed(box)).toEqual({});
    expect(partCascaded(panel, "background-color")).toBeUndefined();
    expect(partCascaded(panel, "margin-top")).toBe(
      drawn("query-box-panel", "mt-2", "margin-top"),
    );
  });

  it("stands the leading icon against the input, not the whole box", () => {
    const box = mount({
      extra: { panel: "inline", leading: <svg data-glass="" /> },
    });
    box.type("label:");
    const place = box.container.querySelector("[data-glass]")
      ?.parentElement as HTMLElement;
    const field = place.parentElement as HTMLElement;
    expect(field.contains(box.input)).toBe(true);
    expect(field.contains(box.listbox())).toBe(false);
    expect(field.dataset.slot).toBe("query-box-field");
    expect(partCascaded(field, "position")).toBe("relative");
  });

  it("hands the app its input through inputProps' ref", () => {
    let held: HTMLInputElement | null = null;
    const box = mount({
      extra: {
        inputProps: {
          "aria-label": "Search",
          ref: (el: HTMLInputElement | null) => {
            held = el;
          },
        },
      },
    });
    expect(held).toBe(box.input);
  });
});

/** A box that runs commands, as a site's header box does. */
function CommandBox({
  onCommand,
  onSubmit = () => {},
  past = [],
  withCommands = true,
}: {
  onCommand?: (command: LookCommand, line: string) => unknown;
  onSubmit?: (query: string) => unknown;
  past?: readonly string[];
  withCommands?: boolean;
}) {
  const [value, setValue] = useState("");
  return (
    <QueryBox<Past, LookCommand>
      schema={todouSchema}
      providers={LOOK_PROVIDERS}
      value={value}
      onValueChange={setValue}
      onSubmit={onSubmit}
      highlightFirst
      {...(withCommands ? { commands: LOOK, commandsLabel: "Commands" } : {})}
      {...(onCommand === undefined ? {} : { onCommand })}
      history={{
        entries: past.map((q, i) => ({ q, t: -i })),
        remove: () => {},
      }}
      inputProps={{ "aria-label": "Search" }}
    />
  );
}

function mountCommands(props: Parameters<typeof CommandBox>[0] = {}) {
  const utils = render(<CommandBox {...props} />);
  const input = utils.getByLabelText("Search") as HTMLInputElement;
  const options = () => [
    ...utils.container.querySelectorAll('[role="option"]'),
  ];
  const type = (value: string) => {
    act(() => input.focus());
    fireEvent.change(input, { target: { value } });
    input.setSelectionRange(value.length, value.length);
    fireEvent.select(input);
  };
  const key = (k: string) => fireEvent.keyDown(input, { key: k });
  const status = () =>
    utils.container.querySelector("[data-slot=query-status]")?.textContent;
  return { ...utils, input, options, type, key, status };
}

describe("QueryBox · commands", () => {
  it("lists the commands on a slash, and highlights none", () => {
    const box = mountCommands();
    box.type("/");
    expect(box.options().map((o) => o.textContent)).toEqual([
      "/theme <theme>Current",
      "/mode <mode>Auto",
      "/note <text>",
      "/dark" + "Dark mode",
      "/light" + "Light mode",
    ]);
    expect(
      box.options().map((o) => o.getAttribute("aria-selected")),
    ).not.toContain("true");
  });

  it("writes in a command that waits for an argument, and runs none", () => {
    const onCommand = vi.fn();
    const box = mountCommands({ onCommand });
    box.type("/th");
    box.key("Enter");
    expect(box.input.value).toBe("/theme ");
    expect(onCommand).not.toHaveBeenCalled();
  });

  it("runs a whole command on Enter, and empties the box", () => {
    const onCommand = vi.fn();
    const box = mountCommands({ onCommand });
    box.type("/dark");
    box.key("Enter");
    expect(onCommand).toHaveBeenCalledWith(
      { kind: "mode", mode: "dark" },
      "/dark",
    );
    expect(box.input.value).toBe("");
    expect(box.container.querySelector('[role="listbox"]')).toBeNull();
  });

  it("runs the value Enter takes, and only writes in the one Tab takes", () => {
    const onCommand = vi.fn();
    const box = mountCommands({ onCommand });
    box.type("/theme dra");
    box.key("Tab");
    expect(box.input.value).toBe("/theme dracula");
    expect(onCommand).not.toHaveBeenCalled();
    box.type("/theme dra");
    box.key("Enter");
    expect(onCommand).toHaveBeenCalledWith(
      { kind: "theme", theme: "dracula" },
      "/theme dracula",
    );
  });

  it("picks no value after the command's space, and says what is missing", () => {
    const onCommand = vi.fn();
    const box = mountCommands({ onCommand });
    box.type("/theme ");
    expect(
      box.options().map((o) => o.getAttribute("aria-selected")),
    ).not.toContain("true");
    box.key("Enter");
    expect(onCommand).not.toHaveBeenCalled();
    expect(box.input.value).toBe("/theme ");
    expect(box.status()).toBe("Type a <theme> after /theme.");
  });

  it("says why an argument that names nothing cannot run", () => {
    const onCommand = vi.fn();
    const box = mountCommands({ onCommand });
    box.type("/theme zzz");
    box.key("Enter");
    expect(onCommand).not.toHaveBeenCalled();
    expect(box.input.value).toBe("/theme zzz");
    expect(box.status()).toBe('/theme: nothing named "zzz".');
    box.type("/theme zzzz");
    expect(box.status()).toBeUndefined();
  });

  it("says a command would change nothing, from its own reason", () => {
    const onCommand = vi.fn();
    const box = mountCommands({ onCommand });
    box.type("/theme current");
    box.key("Enter");
    expect(onCommand).not.toHaveBeenCalled();
    expect(box.status()).toBe("Theme is already current.");
  });

  it("speaks why it did not run, with no count of the rows ahead of it (UI-286)", () => {
    vi.useFakeTimers();
    try {
      const box = mountCommands({ onCommand: vi.fn() });
      const said = () =>
        [...box.container.querySelectorAll('[role="status"]')]
          .map((r) => r.textContent)
          .join("");
      box.type("/theme current");
      act(() => vi.advanceTimersByTime(500));
      expect(said()).toBe("1 suggestion");
      box.key("Enter");
      act(() => vi.advanceTimersByTime(500));
      expect(said()).toBe("Theme is already current.");
    } finally {
      vi.useRealTimers();
    }
  });

  it("names the nearest command for one that does not exist", () => {
    const box = mountCommands({ onCommand: vi.fn() });
    box.type("/thme");
    box.key("Enter");
    expect(box.status()).toBe("No command /thme. Did you mean /theme?");
  });

  it("does nothing for a bare slash", () => {
    const onCommand = vi.fn();
    const box = mountCommands({ onCommand });
    box.type("/");
    box.key("Enter");
    expect(onCommand).not.toHaveBeenCalled();
    expect(box.status()).toBeUndefined();
    expect(box.input.value).toBe("/");
  });

  it("leaves the box as it was when onCommand refuses", () => {
    const box = mountCommands({ onCommand: () => false });
    box.type("/dark");
    box.key("Enter");
    expect(box.input.value).toBe("/dark");
  });

  it("draws a past command as a command, and runs it when picked", () => {
    const onCommand = vi.fn();
    const onSubmit = vi.fn();
    const box = mountCommands({ onCommand, onSubmit, past: ["/theme nord"] });
    box.type("");
    const row = box.options()[0] as HTMLElement;
    const name = [...row.querySelectorAll("span")].find(
      (s) => s.textContent === "/theme",
    );
    expect(name?.className).toBe(partClass("query-highlight-key"));
    fireEvent.click(row);
    expect(onCommand).toHaveBeenCalledWith(
      { kind: "theme", theme: "nord" },
      "/theme nord",
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("offers the commands a word names, under their heading, and runs one picked", () => {
    const onCommand = vi.fn();
    const box = mountCommands({ onCommand });
    box.type("drac");
    const group = box.container.querySelector('[role="group"]');
    const heading = group?.querySelector("[data-slot=query-group-heading]");
    expect(heading?.textContent).toBe("Commands");
    expect(group?.querySelector('[role="option"]')?.textContent).toBe(
      "/theme draculatheme dracula",
    );
    // Not preselected: a word typed is no aim at a command.
    expect(
      box.options().map((o) => o.getAttribute("aria-selected")),
    ).not.toContain("true");
    box.key("ArrowDown");
    box.key("Enter");
    expect(onCommand).toHaveBeenCalledWith(
      { kind: "theme", theme: "dracula" },
      "/theme dracula",
    );
  });

  it("offers the commands the word after the slash finds by a value, below the names", () => {
    const onCommand = vi.fn();
    const box = mountCommands({ onCommand });
    box.type("/dar");
    expect(box.options().map((o) => o.textContent)).toEqual([
      "/dark" + "Dark mode",
      "/mode darkmode dark",
    ]);
    box.type("/drac");
    const group = box.container.querySelector('[role="group"]');
    expect(
      group?.querySelector("[data-slot=query-group-heading]")?.textContent,
    ).toBe("Commands");
    const row = group?.querySelector('[role="option"]') as HTMLElement;
    expect(row.textContent).toBe("/theme draculatheme dracula");
    fireEvent.click(row);
    expect(onCommand).toHaveBeenCalledWith(
      { kind: "theme", theme: "dracula" },
      "/theme dracula",
    );
    expect(box.input.value).toBe("");
  });

  it("offers no line after the slash that does what a name above it does", () => {
    const registry = createCommandRegistry<LookCommand>(
      LOOK.commands.map((c) =>
        c.name === "dark" ? { ...c, summarize: () => "mode dark" } : c,
      ),
    );
    function Box() {
      const [value, setValue] = useState("");
      return (
        <QueryBox<Past, LookCommand>
          schema={todouSchema}
          providers={LOOK_PROVIDERS}
          value={value}
          onValueChange={setValue}
          onSubmit={() => {}}
          commands={registry}
          inputProps={{ "aria-label": "Search" }}
        />
      );
    }
    const utils = render(<Box />);
    const input = utils.getByLabelText("Search") as HTMLInputElement;
    act(() => input.focus());
    fireEvent.change(input, { target: { value: "/dar" } });
    // `/mode dark` says it does what `/dark` does: only the name is offered.
    expect(
      [...utils.container.querySelectorAll('[role="option"]')].map(
        (o) => o.textContent,
      ),
    ).toEqual(["/dark" + "Dark mode"]);
  });

  it("writes a command a word names into the box on Tab", () => {
    const onCommand = vi.fn();
    const box = mountCommands({ onCommand });
    box.type("dark");
    box.key("ArrowDown");
    box.key("Tab");
    expect(box.input.value).toBe("/dark");
    expect(onCommand).not.toHaveBeenCalled();
  });

  it("runs a whole command on a click, as on Enter", () => {
    const onCommand = vi.fn();
    const box = mountCommands({ onCommand });
    box.type("/");
    const dark = box
      .options()
      .find((o) => o.textContent?.startsWith("/dark")) as HTMLElement;
    fireEvent.click(dark);
    expect(onCommand).toHaveBeenCalledWith(
      { kind: "mode", mode: "dark" },
      "/dark",
    );
    box.type("/theme ");
    const nord = box
      .options()
      .find((o) => o.textContent?.startsWith("nord")) as HTMLElement;
    fireEvent.click(nord);
    expect(onCommand).toHaveBeenLastCalledWith(
      { kind: "theme", theme: "nord" },
      "/theme nord",
    );
  });

  it("says beside a command that takes nothing why it would run nothing", () => {
    const registry = createCommandRegistry<LookCommand>([
      ...LOOK.commands.filter((c) => c.name !== "dark"),
      {
        name: "dark",
        detail: "Dark mode",
        args: [],
        summarize: () => "dark",
        compile: () => null,
        invalidReason: () => "This theme has no dark palette.",
      },
    ]);
    const utils = render(
      <QueryBox<Past, LookCommand>
        schema={todouSchema}
        providers={LOOK_PROVIDERS}
        value="/da"
        onValueChange={() => {}}
        onSubmit={() => {}}
        commands={registry}
        inputProps={{ "aria-label": "Search" }}
      />,
    );
    act(() => (utils.getByLabelText("Search") as HTMLInputElement).focus());
    const row = utils.container.querySelector('[role="option"]');
    expect(row?.textContent).toBe("/darkThis theme has no dark palette.");
    expect(row?.getAttribute("aria-disabled")).toBe("true");
    // Taken, it runs nothing and says nothing more than the row does.
    const input = utils.getByLabelText("Search");
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(
      utils.container.querySelector("[data-slot=query-status]"),
    ).toBeNull();
  });

  it("offers two lines that do the same once", () => {
    const registry = createCommandRegistry<LookCommand>([
      ...LOOK.commands,
      {
        name: "dark-mode",
        detail: "Dark mode",
        args: [],
        summarize: () => "dark",
        compile: () => ({ kind: "mode", mode: "dark" }),
      },
    ]);
    function Box() {
      const [value, setValue] = useState("");
      return (
        <QueryBox<Past, LookCommand>
          schema={todouSchema}
          providers={LOOK_PROVIDERS}
          value={value}
          onValueChange={setValue}
          onSubmit={() => {}}
          commands={registry}
          inputProps={{ "aria-label": "Search" }}
        />
      );
    }
    const utils = render(<Box />);
    const input = utils.getByLabelText("Search") as HTMLInputElement;
    act(() => input.focus());
    fireEvent.change(input, { target: { value: "dark" } });
    const lines = [...utils.container.querySelectorAll('[role="option"]')].map(
      (o) => o.textContent,
    );
    // `/dark` and `/dark-mode` both summarize as "dark": one is offered.
    expect(lines).toEqual(["/darkdark", "/mode darkmode dark"]);
  });

  it("offers no command that would change nothing", () => {
    const box = mountCommands();
    box.type("curr");
    expect(box.container.querySelector('[role="group"]')).toBeNull();
  });

  it("draws a command line in the input as its command reads it", () => {
    const box = mountCommands();
    box.type("/theme drakula");
    const mirror = box.container.querySelector(
      "[data-slot=highlighted-input] [aria-hidden]",
    ) as HTMLElement;
    const spans = [...mirror.querySelectorAll("span span")];
    expect(spans.map((s) => s.textContent)).toEqual(["/theme", " ", "drakula"]);
    expect(spans[2]?.getAttribute("data-verdict")).toBe("invalid");
  });

  it("reads a slash as a query without commands", () => {
    const onSubmit = vi.fn();
    const box = mountCommands({ onSubmit, withCommands: false });
    box.type("/th");
    box.key("Enter");
    expect(onSubmit).toHaveBeenCalledWith("/th", expect.anything());
  });
});
