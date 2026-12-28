import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CheckboxMark } from "../src/components/checkbox/mark.tsx";
import { Checkbox, SelectSlot } from "../src/components/checkbox.tsx";
import {
  type Beside,
  List,
  ListItem,
  ListLabel,
  ListSet,
} from "../src/components/list.tsx";
import { readPart } from "../src/names/index.ts";
import {
  drawn,
  type PartQuery,
  partCascaded,
  partDeclaration,
} from "./part-css.ts";
import { drawnAs } from "./row-look.ts";

// What a list hands its rows and what each of a row's states draws, read from the list look's CSS
// (part-css.ts). A row draws in measures the nearest list sets (`--orz-list-*`), so a colour is read
// through them, as far as the token it comes to.

const read = drawnAs;
const ground = (el: Element, query: PartQuery = {}) =>
  read(el, "background-color", query);
/** What the open row is drawn on, under its own words. */
const BEHIND = { pseudo: "::before" } as const;

const CLEAR = "#0000";
const CARD = "var(--orz-card)";
const CHOSEN = "var(--orz-color-chosen)";

type RowProps = React.ComponentProps<typeof ListItem>;

function rows(
  list: Omit<React.ComponentProps<typeof List>, "children">,
  ...each: RowProps[]
): HTMLElement[] {
  const { container } = render(
    <List {...list}>
      <ul>
        {each.map((props, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list
          <ListItem key={i} asChild {...props}>
            <li>Row</li>
          </ListItem>
        ))}
      </ul>
    </List>,
  );
  return [...container.querySelectorAll<HTMLElement>("li")];
}
const row = (
  props: RowProps = {},
  list: Omit<React.ComponentProps<typeof List>, "children"> = {
    variant: "listbox",
  },
) => rows(list, props)[0] as HTMLElement;

const STATES = ["current", "selected", "highlighted"] as const;
const FRAMED = { variant: "listbox", framed: true } as const;

describe("a row's states", () => {
  it.each(STATES)("writes data-%s only when it is set", (state) => {
    expect(row({}).hasAttribute(`data-${state}`)).toBe(false);
    const el = row({ [state]: true });
    for (const each of STATES) {
      expect(el.hasAttribute(`data-${each}`), each).toBe(each === state);
    }
  });

  it("stands the open one up from the rest, on a ground of its own under its words", () => {
    for (const list of [{ variant: "listbox" }, FRAMED] as const) {
      const open = row({ current: true }, list);
      expect(ground(open)).toBe(CLEAR);
      expect(ground(open, BEHIND)).toBe(CARD);
      expect(ground(open, { ...BEHIND, dark: true })).toBe(
        "var(--orz-popover)",
      );
      expect(read(open, "box-shadow", BEHIND)).toBe(
        list === FRAMED
          ? "var(--orz-shadow-raised-hover)"
          : "var(--orz-shadow-raised)",
      );
      // Under the pointer it keeps both.
      expect(ground(open, { hover: true })).toBe(CLEAR);
      expect(ground(open, { ...BEHIND, hover: true })).toBe(CARD);
      expect(partCascaded(open, "z-index", BEHIND)).toBe("-1");
      expect(partCascaded(open, "pointer-events", BEHIND)).toBe("none");
    }
    expect(partCascaded(row({}), "content", BEHIND)).toBeUndefined();
  });

  it("takes no room and moves no other row by opening one", () => {
    // Every measure that places a row or its neighbours, open or not, in every place of a run.
    const PLACES = [
      "margin-top",
      "margin-bottom",
      "padding-top",
      "padding-left",
      "border-width",
      "border-radius",
      "min-height",
    ];
    for (const list of [{ variant: "listbox" }, FRAMED] as const) {
      const shut = rows(list, {}, {}, {});
      for (const at of [0, 1, 2]) {
        const open = rows(
          list,
          ...[0, 1, 2].map((i) => ({ current: i === at })),
        );
        for (const [i, el] of open.entries())
          for (const property of PLACES)
            expect(read(el, property), `${at} ${i} ${property}`).toBe(
              read(shut[i] as Element, property),
            );
        expect(partCascaded(open[at] as Element, "position", BEHIND)).toBe(
          "absolute",
        );
      }
    }
  });

  it("never sinks the open one but under a press", () => {
    const open = row({ current: true }, FRAMED);
    for (const look of [{}, { hover: true }, { focusVisible: true }])
      for (const query of [look, { ...look, ...BEHIND }])
        expect(read(open, "box-shadow", query)).not.toContain("shadow-pressed");
    expect(read(open, "box-shadow", { ...BEHIND, active: true })).toBe(
      "var(--orz-shadow-pressed)",
    );
    expect(ground(open, { active: true })).toBe(CLEAR);
  });

  it("fills a picked one, open or not, and tells the three states apart", () => {
    const picked = row({ selected: true }, FRAMED);
    expect(ground(picked)).toBe(CHOSEN);
    expect(ground(picked, { hover: true })).toBe(CHOSEN);
    const both = row({ selected: true, current: true }, FRAMED);
    expect(ground(both)).toBe(CLEAR);
    // One fill says picked, open or not; on dark the open one is a step lighter, as it is unpicked.
    expect(ground(both, BEHIND)).toBe(CHOSEN);
    expect(ground(both, { ...BEHIND, dark: true })).toMatch(
      /var\(--orz-selection\) 50%,\s*var\(--orz-popover\)/,
    );
    // The keyboard's place is the ring, on top of either.
    for (const props of [{}, { selected: true }, { current: true }]) {
      const el = row({ ...props, highlighted: true }, FRAMED);
      expect(partCascaded(el, "outline-width")).toBe("var(--orz-focus-width)");
      expect(partCascaded(el, "outline-color")).toBe("var(--orz-ring)");
      expect(partCascaded(row(props, FRAMED), "outline-width")).toBeUndefined();
    }
  });

  it("washes the row under the pointer and presses the one held, but no collection's", () => {
    const rest = row({}, FRAMED);
    expect(ground(rest)).toBe(CARD);
    expect(ground(rest, { hover: true })).toBe("var(--orz-color-card-hover)");
    expect(ground(rest, { hover: true, active: true })).toBe(
      "var(--orz-color-pressed)",
    );
    expect(ground(row({}))).toBe("transparent");
    expect(ground(row({}), { hover: true })).toBe("var(--orz-color-tone-1)");
    const kept = row({}, { variant: "collection", framed: true });
    expect(ground(kept, { hover: true, active: true })).toBe(CARD);
  });

  it("stacks the open row over the rows round it, and the keyboard's over that", () => {
    expect(partCascaded(row({}), "z-index")).toBeUndefined();
    const open = row({ current: true });
    expect(partCascaded(open, "position")).toBe("relative");
    expect(partCascaded(open, "z-index")).toBe("1");
    expect(partCascaded(row({ highlighted: true }), "z-index")).toBe("2");
  });
});

describe("the rows round an open one", () => {
  /** A row's looks: its ground at rest, under the pointer and held, its edge and its quiet ink. */
  const looks = (el: Element) =>
    [{}, { dark: true }].flatMap((mode) =>
      [{}, { hover: true }, { hover: true, active: true }].map((state) => ({
        ground: ground(el, { ...mode, ...state }),
        edge: read(el, "box-shadow", { ...mode, ...state }),
        quiet: read(el, "--orz-muted-foreground", { ...mode, ...state }),
      })),
    );
  const REST: RowProps[] = [
    {},
    { selected: true },
    { highlighted: true },
    { selected: true, highlighted: true },
  ];

  it.each([
    ["in a frame", FRAMED],
    ["on no groove", { variant: "listbox" }],
    ["in a frame, pointed past", { ...FRAMED, beside: true }],
  ] as const)("are drawn as they are with none open, %s", (_, list) => {
    const shut = rows(list, {}, ...REST);
    const beside = rows(list, { current: true }, ...REST);
    for (const [i, props] of REST.entries())
      expect(looks(beside[i + 1] as Element), JSON.stringify(props)).toEqual(
        looks(shut[i + 1] as Element),
      );
  });

  it("are the blocks they always are, a picked one in its own colour", () => {
    const [, rest, picked] = rows(
      FRAMED,
      { current: true },
      {},
      { selected: true },
    ) as Element[] as [Element, Element, Element];
    expect(ground(rest)).toBe(CARD);
    expect(ground(rest, { hover: true })).toBe("var(--orz-color-card-hover)");
    expect(ground(picked)).toBe(CHOSEN);
    expect(ground(picked, { hover: true })).toBe(CHOSEN);
  });

  it("are drawn so in every list of a set, and in a list of a row", () => {
    const set = (open: boolean) => {
      const { container } = render(
        <ListSet>
          <List {...FRAMED}>
            <ListItem current={open}>Open</ListItem>
          </List>
          <List {...FRAMED}>
            <ListItem data-testid="rest">Rest</ListItem>
            <ListItem data-testid="picked" selected>
              Picked
            </ListItem>
          </List>
          <List {...FRAMED}>
            <ListItem>
              <List {...FRAMED}>
                <ListItem data-testid="in-a-row">Rest</ListItem>
              </List>
            </ListItem>
          </List>
        </ListSet>,
      );
      return (id: string) =>
        container.querySelector(`[data-testid="${id}"]`) as Element;
    };
    const [shut, open] = [set(false), set(true)];
    for (const id of ["rest", "picked", "in-a-row"])
      expect(looks(open(id)), id).toEqual(looks(shut(id)));
    expect(ground(open("rest"))).toBe(CARD);
    expect(ground(open("picked"))).toBe(CHOSEN);
  });
});

describe("an open row that points at what it opened", () => {
  /** What draws the point, and fills the notch where the row shows a box. */
  const POINT = { pseudo: "::after" } as const;
  const POINTS = { ...FRAMED, beside: true } as const;
  const shape = (beside: Beside, query: PartQuery = {}, list = {}) => {
    const open = row({ current: true }, { ...FRAMED, beside, ...list });
    return {
      point: partCascaded(open, "clip-path", { ...POINT, ...query }),
      notch: partCascaded(open, "clip-path", { ...BEHIND, ...query }),
      holed: read(open, "--orz-row-holed", query),
      hole: read(open, "--orz-row-hole", query),
    };
  };
  const NONE = {
    point: undefined,
    notch: undefined,
    holed: undefined,
    hole: undefined,
  };

  it("does where its list says so, from the breakpoint it names", () => {
    const { container } = render(<List variant="listbox" beside="md" />);
    expect(
      readPart(container.firstElementChild as Element, "list")?.beside,
    ).toBe("md");
    const points = shape(true);
    expect(points.point).toContain("polygon(");
    expect(points.notch).toContain("polygon(");
    expect(points.hole).toBe("var(--orz-color-floor, var(--orz-color-groove))");
    expect(shape(false)).toEqual(NONE);
    const widths = ["sm", "md", "lg", "xl"] as const;
    for (const [i, from] of widths.entries()) {
      expect(shape(from), from).toEqual(NONE);
      for (const [j, width] of widths.entries())
        expect(shape(from, { width }), `${from} at ${width}`).toEqual(
          j >= i ? points : NONE,
        );
    }
  });

  it("does not in a list across the page, whose item is under it", () => {
    expect(shape(true, {}, { orientation: "horizontal" })).toEqual(NONE);
  });

  it("stays the block it is, a point of 90 degrees 10px out of its end", () => {
    const [open, rest] = rows(POINTS, { current: true }, {}) as [
      HTMLElement,
      HTMLElement,
    ];
    expect(partCascaded(open, "inset", BEHIND)).toBe("0");
    const at = (property: string) => partCascaded(open, property, POINT);
    expect(at("top")).toBe("calc(50% - 10px)");
    expect(at("height")).toBe("20px");
    expect(at("inset-inline")).toBe("12px -10px");
    expect(at("clip-path")?.replace(/\s+/g, " ")).toBe(
      "polygon(0 0, calc(100% - 10px) 0, 100% 50%, calc(100% - 10px) 100%, 0 100%)",
    );
    // The line runs round block and point alike. Chromium drops a blur under 0.8px where it draws
    // without a GPU, and the line with it.
    const blur = /^drop-shadow\(0 0 ([\d.]+)px /.exec(
      read(open, "filter") ?? "",
    );
    expect(Number(blur?.[1])).toBeGreaterThanOrEqual(0.8);
    // The shape under the words takes no press.
    expect(read(open, "box-shadow", BEHIND)).toBe("none");
    expect(at("z-index")).toBe("-1");
    expect(at("pointer-events")).toBe("none");
    expect(partCascaded(rest, "content", POINT)).toBeUndefined();
  });

  it("paints the point in the row's ground, held down too", () => {
    for (const props of [{}, { selected: true }]) {
      const open = row({ current: true, ...props }, POINTS);
      expect(ground(open, POINT)).toBe(ground(open, BEHIND));
      const held = (query: PartQuery) =>
        read(open, "background-image", { ...query, active: true });
      expect(held(POINT)).toContain("var(--orz-color-pressed)");
      expect(held(POINT)).toBe(held(BEHIND));
    }
  });

  it("wears the keyboard's ring round the block, not the point", () => {
    const open = row({ current: true }, POINTS);
    const ringed = row({ current: true, highlighted: true }, POINTS);
    expect(partCascaded(ringed, "outline-width")).toBe(
      "var(--orz-focus-width)",
    );
    expect(partCascaded(ringed, "outline-style")).toBe(
      "var(--orz-focus-style)",
    );
    expect(read(ringed, "filter")).toBe(read(open, "filter"));
  });

  it("gives up the height of a round corner to the point and the notch", () => {
    const [first, middle] = rows(POINTS, { current: true }, { current: true });
    const corner = (el: Element | undefined) =>
      read(el as Element, "border-top-right-radius");
    const straight = "max(0px, 50% - 10px)";
    const end = "var(--orz-radius-surface)";
    expect(corner(first)).toBe(`${end} min(${end}, ${straight})`);
    expect(corner(middle)).toBe(`2px min(2px, ${straight})`);
    expect(partCascaded(first as Element, "border-radius", BEHIND)).toBe(
      "inherit",
    );
  });

  describe("with a box to tick", () => {
    const boxed = (
      box: React.ReactNode,
      list: Omit<React.ComponentProps<typeof List>, "children"> = POINTS,
      props: RowProps = { current: true },
    ) => {
      const { container } = render(
        <List {...list}>
          <ListItem {...props}>{box}</ListItem>
        </List>,
      );
      return {
        row: container.querySelector("[data-slot=list-item]") as Element,
        box: container.querySelector("[data-slot=checkbox]") as Element,
        slot: container.querySelector("[data-slot=select-slot-box]") as Element,
      };
    };
    /** Whether the notch is filled, as it is in a row that shows a box. */
    const filled = (el: Element, query: PartQuery = {}) => {
      const start = partCascaded(el, "inset-inline-start", {
        ...POINT,
        ...query,
      });
      expect(start === undefined || start === "0", start).toBe(true);
      return start === "0";
    };

    it("fills the notch by a box that is drawn", () => {
      const open = boxed(<Checkbox aria-label="Pick" />).row;
      expect(partCascaded(open, "inset-inline", POINT)).toBe("12px -10px");
      expect(filled(open)).toBe(true);
      open.querySelector("[role=checkbox]")?.setAttribute("data-undrawn", "");
      expect(filled(open)).toBe(false);
      // Two forms of one row, by the room it has, each with a box: the one drawn counts.
      for (const [undrawn, notched] of [
        ["[data-slot=select-slot] [role=checkbox]", false],
        [":not([data-slot=select-slot-box]) > [role=checkbox]", true],
      ] as const) {
        const { row: two } = boxed(
          <>
            <SelectSlot icon={<svg />} aria-label="In a column" />
            <span>
              <Checkbox aria-label="Across the page" />
            </span>
          </>,
        );
        two.querySelector(undrawn)?.setAttribute("data-undrawn", "");
        expect(filled(two), undrawn).toBe(!notched);
      }
      expect(filled(boxed(<span>Row</span>).row)).toBe(false);
      expect(filled(boxed(<CheckboxMark state="unchecked" />).row)).toBe(true);
    });

    it("counts a box its icon stands in for only while the box is up", () => {
      const at = (
        props: Partial<React.ComponentProps<typeof SelectSlot>>,
        query: PartQuery = {},
      ) => {
        const { row: open, slot } = boxed(
          <SelectSlot icon={<svg />} aria-label="Pick" {...props} />,
        );
        const shown = filled(open, query);
        expect(partCascaded(slot, "opacity", query)).toBe(shown ? "1" : "0");
        return shown;
      };
      expect(at({})).toBe(false);
      expect(at({}, { hover: true })).toBe(true);
      expect(at({}, { hover: true, touch: true })).toBe(false);
      for (const props of [
        { revealed: true },
        { checked: true },
        { checked: "indeterminate" },
      ] as const)
        expect(at(props), JSON.stringify(props)).toBe(true);
      const { row: open } = boxed(
        <SelectSlot icon={<svg />} aria-label="Pick" />,
      );
      open.closest("[data-slot=list]")?.setAttribute("data-selecting", "");
      expect(filled(open)).toBe(false);
      expect(filled(open, { touch: true })).toBe(true);
    });

    it("shows the floor in the hole: the groove's, or the ground a list on none stands on", () => {
      const hole = (
        list: typeof POINTS | { variant: "listbox"; beside: true },
      ) => ground(boxed(<Checkbox aria-label="Pick" />, list).box, BEHIND);
      expect(hole(POINTS)).toBe(
        "var(--orz-color-floor, var(--orz-color-groove))",
      );
      expect(hole({ variant: "listbox", beside: true })).toBe(
        "var(--orz-color-floor, var(--orz-background))",
      );
    });

    it("turns no box of a list in the open row", () => {
      const { box } = boxed(
        <List variant="listbox">
          <ListItem>
            <Checkbox aria-label="Inner" />
          </ListItem>
        </List>,
      );
      expect(partCascaded(box, "rotate", BEHIND)).toBeUndefined();
    });
  });
});

describe("a list's rows", () => {
  it("carry their List's variant and orientation as classes, not attributes", () => {
    const { container } = render(
      <List variant="menu" orientation="horizontal">
        <ListItem>Row</ListItem>
      </List>,
    );
    const list = container.querySelector('[data-slot="list"]') as Element;
    const item = container.querySelector('[data-slot="list-item"]') as Element;
    expect(readPart(list, "list")).toEqual({
      variant: "menu",
      orientation: "horizontal",
    });
    expect(readPart(item, "list-item")).toEqual({
      variant: "menu",
      orientation: "horizontal",
    });
    for (const name of ["data-variant", "data-orientation"])
      expect(list.hasAttribute(name), name).toBe(false);
  });

  it("are blocks a hair apart in a frame, round at the two ends of each run", () => {
    const { container } = render(
      <List variant="collection" framed>
        <ListLabel>First</ListLabel>
        <ul>
          {/* The row itself, or an `li` that holds it. */}
          <ListItem asChild>
            <li data-testid="0">Row</li>
          </ListItem>
          <li>
            <ListItem data-testid="1">Row</ListItem>
          </li>
          <ListItem asChild>
            <li data-testid="2">Row</li>
          </ListItem>
        </ul>
        <ListLabel>Second</ListLabel>
        <ul>
          <ListItem asChild>
            <li data-testid="3">Row</li>
          </ListItem>
        </ul>
      </List>,
    );
    const ends = (id: number) => {
      const el = container.querySelector(`[data-testid="${id}"]`) as Element;
      return [
        read(el, "margin-top"),
        read(el, "border-top-left-radius"),
        read(el, "border-bottom-left-radius"),
      ];
    };
    const end = "var(--orz-radius-surface)";
    expect(ends(0)).toEqual(["0px", end, "2px"]);
    expect(ends(1)).toEqual(["1px", "2px", "2px"]);
    expect(ends(2)).toEqual(["1px", "2px", end]);
    expect(ends(3)).toEqual(["0px", end, end]);
  });

  it("picked one after another with no frame are one patch, whichever is open", () => {
    const EDGE = { pseudo: "::after" } as const;
    const [first, open, last, alone] = rows(
      { variant: "listbox" },
      { selected: true },
      { selected: true, current: true },
      { selected: true },
      {},
    ) as Element[] as [Element, Element, Element, Element];
    const edges = (el: Element) => [
      read(el, "border-top-width", EDGE),
      read(el, "border-bottom-width", EDGE),
    ];
    expect(edges(first)).toEqual(["1px", "0px"]);
    expect(edges(open)).toEqual(["0px", "0px"]);
    expect(edges(last)).toEqual(["0px", "1px"]);
    expect(partCascaded(alone, "content", EDGE)).toBeUndefined();
    // Level in the patch, a step lighter, with no light of its own.
    expect(ground(open, BEHIND)).toMatch(/orz-color-chosen\) 40%/);
    expect(read(open, "box-shadow", BEHIND)).toBe("none");
    // In a groove each stays a block of its own.
    const framed = rows(FRAMED, { selected: true }, { selected: true });
    expect(partCascaded(framed[0] as Element, "content", EDGE)).toBeUndefined();
  });

  // A row draws for the nearest List: the outer list's variant never reaches the rows of a list
  // set in one of its own rows.
  it("of a list in another list's row draw for their own list", () => {
    const { container } = render(
      <List variant="collection" framed beside>
        <ListItem data-testid="outer-first">Outer</ListItem>
        <ListItem data-testid="outer">
          <List variant="listbox">
            <ListItem data-testid="inner-first" current>
              Open
            </ListItem>
            <ListItem data-testid="inner">Rest</ListItem>
          </List>
        </ListItem>
      </List>,
    );
    const at = (id: string) =>
      container.querySelector(`[data-testid="${id}"]`) as Element;
    expect(readPart(at("outer"), "list-item")?.variant).toBe("collection");
    expect(readPart(at("inner"), "list-item")?.variant).toBe("listbox");
    // The outer rows are its blocks, whatever is open in one of them.
    expect(ground(at("outer"))).toBe(CARD);
    expect(ground(at("inner"))).toBe("transparent");
    expect(partCascaded(at("inner-first"), "clip-path", BEHIND)).toBe(
      undefined,
    );
    expect(ground(at("outer-first"), { hover: true })).toBe(CARD);
  });

  it("of a list laid straight in a framed one are one more run in its groove", () => {
    const { container } = render(
      <List variant="collection" framed>
        <List variant="collection">
          <ListItem data-testid="row">Row</ListItem>
        </List>
      </List>,
    );
    expect(
      ground(container.querySelector("[data-testid=row]") as Element),
    ).toBe(CARD);
  });
});

describe("a list's frame", () => {
  it("sets the UI's text, and is a groove only when framed", () => {
    const plain = render(
      <List variant="listbox">
        <ListItem>Row</ListItem>
      </List>,
    ).container.querySelector('[data-slot="list"]') as Element;
    expect(plain.hasAttribute("data-framed")).toBe(false);
    expect(partCascaded(plain, "font-size")).toBe(
      drawn("list", "text-ui", "font-size"),
    );
    for (const property of ["background-color", "border-radius", "--tw-shadow"])
      expect(partCascaded(plain, property), property).toBeUndefined();

    const framed = render(
      <List variant="listbox" framed>
        <ListItem>Row</ListItem>
      </List>,
    ).container.querySelector('[data-slot="list"]') as Element;
    expect(framed.hasAttribute("data-framed")).toBe(true);
    for (const [property, cls] of [
      ["padding-top", "p-lip"],
      ["--tw-shadow", "shadow-groove"],
    ] as const)
      expect(partCascaded(framed, property), property).toBe(
        drawn("list", cls, property),
      );
    expect(ground(framed)).toBe(
      "var(--orz-color-floor, var(--orz-color-groove))",
    );
    // A clip would cut the point an open row runs out in.
    expect(partCascaded(framed, "overflow")).toBeUndefined();
  });

  it("sets a heading between its groups in quiet words, and in a groove as a lid's", () => {
    const label = (framed: boolean) =>
      render(
        <List variant="menu" framed={framed}>
          <ListLabel>Folders</ListLabel>
        </List>,
      ).container.querySelector('[data-slot="list-label"]') as Element;
    for (const [framed, weight, ink] of [
      [false, "font-medium", "text-muted-foreground"],
      [true, "font-semibold", "text-foreground"],
    ] as const) {
      const el = label(framed);
      expect(readPart(el, "list-label")).toEqual({});
      for (const [property, cls] of [
        ["font-size", "text-ui-sm"],
        ["font-weight", weight],
        ["color", ink],
      ] as const)
        expect(partCascaded(el, property), `${framed} ${property}`).toBe(
          drawn("list-label", cls, property),
        );
    }
  });
});

describe("a set of lists", () => {
  it("draws nothing itself", () => {
    const { container } = render(<ListSet />);
    const set = container.firstElementChild as Element;
    expect(readPart(set, "list-set")).toEqual({});
    expect(partDeclaration(set, "background-color")).toBeUndefined();
  });
});
