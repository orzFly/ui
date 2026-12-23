import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  NavList,
  NavListCount,
  NavListGroup,
  NavListGroupContent,
  NavListGroupRow,
  NavListGroupToggle,
  NavListHeading,
  NavListItem,
  NavListLink,
} from "../src/components/nav-list.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded, partPx, putAway } from "./part-css.ts";
import { tokenPx } from "./touch-lengths.ts";

// What a NavList's parts draw, read from the nav-list look's CSS (part-css.ts) and held to the
// classes it was written in.

/** The element `selector` finds, which the case has rendered. */
function one(selector: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`no ${selector}`);
  return found;
}

/** A list of one place. */
function place(
  props: Omit<React.ComponentProps<typeof NavListLink>, "href"> = {},
  variant: React.ComponentProps<typeof NavList>["variant"] = "rows",
): HTMLElement {
  const { container } = render(
    <NavList variant={variant}>
      <NavListItem>
        <NavListLink href="#a" {...props}>
          A
        </NavListLink>
      </NavListItem>
    </NavList>,
  );
  const link = container.querySelector<HTMLElement>(
    "[data-slot=nav-list-link]",
  );
  if (!link) throw new Error("no link");
  return link;
}

/**
 * A group headed by a row, its place then an icon-only toggle, and one headed by a heading; each
 * holds the current place where `current`.
 */
function groups(
  group: React.ComponentProps<typeof NavListGroup> = {},
  { current = false } = {},
) {
  const { container } = render(
    <NavList>
      <NavListItem>
        <NavListGroup {...group}>
          <NavListGroupRow>
            <NavListLink href="#project">Project</NavListLink>
            <NavListGroupToggle />
          </NavListGroupRow>
          <NavListGroupContent>
            <NavList>
              <NavListItem>
                <NavListLink href="#issues" depth={1} current={current}>
                  Issues
                </NavListLink>
              </NavListItem>
            </NavList>
          </NavListGroupContent>
        </NavListGroup>
      </NavListItem>
      <NavListItem>
        <NavListGroup {...group}>
          <NavListHeading asChild>
            <h2>
              <NavListGroupToggle>Labels</NavListGroupToggle>
            </h2>
          </NavListHeading>
          <NavListGroupContent>
            <NavList>
              <NavListItem>
                <NavListLink href="#work" current={current}>
                  Work
                </NavListLink>
              </NavListItem>
            </NavList>
          </NavListGroupContent>
        </NavListGroup>
      </NavListItem>
    </NavList>,
  );
  const [inRow, inHeading] = container.querySelectorAll<HTMLElement>(
    "[data-slot=nav-list-group-toggle]",
  );
  if (!inRow || !inHeading) throw new Error("no toggles");
  return { inRow, inHeading };
}

const FOCUSED = { focusVisible: true } as const;

const chevronOf = (toggle: Element) => {
  const chevron = toggle.querySelector("[data-slot=nav-list-group-chevron]");
  if (!chevron) throw new Error("no chevron");
  return chevron;
};

describe("a NavList's places", () => {
  it("carry no variant of their own: the list's class does, not an attribute", () => {
    const link = place({}, "rail");
    const list = one("[data-slot=nav-list]");
    expect(readPart(list, "nav-list")).toEqual({ variant: "rail" });
    expect(list.hasAttribute("data-variant")).toBe(false);
    expect(readPart(link, "nav-list-link")).toEqual({});
  });

  // A list of the other variant set in one, in a group's places as the Matrix story does, draws
  // its own: the outer list's rule never reaches its links.
  it.each([
    ["rows in a rail", "rail", "rows"],
    ["a rail in rows", "rows", "rail"],
  ] as const)("of %s draw for their own list", (_, outer, inner) => {
    const { container } = render(
      <NavList variant={outer}>
        <NavListItem>
          <NavListLink href="#outer">Outer</NavListLink>
        </NavListItem>
        <NavListItem>
          <NavListGroup defaultOpen>
            <NavListGroupRow>
              <NavListLink href="#group">Group</NavListLink>
              <NavListGroupToggle />
            </NavListGroupRow>
            <NavListGroupContent>
              <NavList variant={inner}>
                <NavListItem>
                  <NavListLink href="#inner" current>
                    Inner
                  </NavListLink>
                </NavListItem>
              </NavList>
            </NavListGroupContent>
          </NavListGroup>
        </NavListItem>
      </NavList>,
    );
    const link = (name: string) => {
      const found = container.querySelector(`a[href="#${name}"]`);
      if (!found) throw new Error(`no ${name}`);
      return found;
    };
    /** What a list's place draws, read by the variant it draws for. */
    const expectDrawnAs = (el: Element, variant: "rows" | "rail") => {
      const rows = variant === "rows";
      expect(partCascaded(el, "font-size"), variant).toBe(
        rows ? drawn("nav-list-link", "text-ui", "font-size") : undefined,
      );
      expect(partCascaded(el, "margin-left"), variant).toBe(
        rows ? undefined : drawn("nav-list-link", "-ml-px", "margin-left"),
      );
      expect(partCascaded(el, "width"), variant).toBe(
        rows ? "100%" : undefined,
      );
      expect(partCascaded(el, "padding-left"), variant).toBe(
        drawn("nav-list-link", rows ? "px-3" : "pl-3", "padding-left"),
      );
    };
    expectDrawnAs(link("outer"), outer);
    expectDrawnAs(link("group"), outer);
    expectDrawnAs(link("inner"), inner);
    // A current place's fill is the rows' alone.
    expect(partCascaded(link("inner"), "background-color")).toBe(
      inner === "rows"
        ? drawn("nav-list-link", "bg-tint", "background-color")
        : undefined,
    );
  });

  it("tile a row in the UI's text, filled under the pointer, the current one in the tint, its ink and the cue, under the pointer too", () => {
    const rest = place();
    expect(partCascaded(rest, "color")).toBe(
      drawn("nav-list-link", "text-muted-foreground", "color"),
    );
    expect(partCascaded(rest, "background-color")).toBeUndefined();
    expect(partCascaded(rest, "width")).toBe("100%");
    expect(partCascaded(rest, "position")).toBe("relative");
    expect(partCascaded(rest, "background-color", { hover: true })).toBe(
      drawn("nav-list-link", "bg-accent", "background-color"),
    );
    expect(partCascaded(rest, "color", { hover: true })).toBe(
      drawn("nav-list-link", "text-accent-foreground", "color"),
    );
    // Nothing hovers under a finger.
    expect(
      partCascaded(rest, "background-color", { hover: true, touch: true }),
    ).toBeUndefined();
    // Its focus ring inside its edge.
    expect(partCascaded(rest, "outline-offset", FOCUSED)).toBe(
      drawn(
        "nav-list-link",
        "focus-visible:focus-ring-inset",
        "outline-offset",
        FOCUSED,
      ),
    );

    const current = place({ current: true });
    for (const looks of [{}, { hover: true }]) {
      for (const [property, cls] of [
        ["background-color", "bg-tint"],
        ["color", "text-tint-ink"],
        ["font-weight", "font-medium"],
        ["background-image", "state-cue"],
      ] as const)
        expect(
          partCascaded(current, property, looks),
          `${property} ${JSON.stringify(looks)}`,
        ).toBe(drawn("nav-list-link", cls, property));
    }
  });

  it("hang off a rail's rule in the text round them, in the words' colour under the pointer, the current one in the ink and the cue over the rule", () => {
    const rest = place({}, "rail");
    const list = one("[data-slot=nav-list]");
    expect(partCascaded(list, "border-left-width")).toBe("1px");
    expect(partCascaded(rest, "margin-left")).toBe(
      drawn("nav-list-link", "-ml-px", "margin-left"),
    );
    // A rail sets no type: a page's contents beside the page take the page's.
    for (const property of ["font-size", "line-height"])
      expect(partCascaded(rest, property), property).toBeUndefined();
    expect(partCascaded(rest, "color", { hover: true })).toBe(
      drawn("nav-list-link", "text-foreground", "color"),
    );
    expect(
      partCascaded(rest, "background-color", { hover: true }),
    ).toBeUndefined();
    // Its focus ring outside its edge.
    expect(partCascaded(rest, "outline-offset", FOCUSED)).toBe(
      drawn(
        "nav-list-link",
        "focus-visible:focus-ring",
        "outline-offset",
        FOCUSED,
      ),
    );

    const current = place({ current: true }, "rail");
    for (const looks of [{}, { hover: true }]) {
      expect(partCascaded(current, "color", looks)).toBe(
        drawn("nav-list-link", "text-tint-ink", "color"),
      );
      expect(partCascaded(current, "background-image", looks)).toBe(
        drawn("nav-list-link", "state-cue", "background-image"),
      );
      expect(partCascaded(current, "background-color", looks)).toBeUndefined();
    }
  });

  it.each(["rows", "rail"] as const)(
    "are at least a row tall in %s, as a heading is",
    (variant) => {
      const link = place({}, variant);
      expect(partCascaded(link, "min-height")).toMatch(
        /^var\(--orz-spacing-row\b/,
      );
      expect(partPx(link, "min-height")).toBe(tokenPx("spacing-row")[0]);
      render(<NavListHeading>Folders</NavListHeading>);
      expect(partPx(one("[data-slot=nav-list-heading]"), "min-height")).toBe(
        tokenPx("spacing-row")[0],
      );
    },
  );

  it("end in a count in quiet tabular figures at the regular weight, a current place's too", () => {
    render(
      <NavList>
        <NavListItem>
          <NavListLink href="#inbox" current>
            Inbox
            <NavListCount>3</NavListCount>
          </NavListLink>
        </NavListItem>
      </NavList>,
    );
    const count = one("[data-slot=nav-list-count]");
    expect(readPart(count, "nav-list-count")).toEqual({});
    for (const [property, cls] of [
      ["font-size", "text-ui-sm"],
      ["color", "text-muted-foreground"],
      ["font-variant-numeric", "tabular-nums"],
      ["font-weight", "font-normal"],
      ["margin-left", "ml-auto"],
    ] as const)
      expect(partCascaded(count, property), property).toBe(
        drawn("nav-list-count", cls, property),
      );
  });
});

describe("a NavList's heading", () => {
  it("names its places in secondary type, a link in it underlined under the pointer", () => {
    render(
      <NavListHeading asChild>
        <h3>
          <a href="#labels">Labels</a>
        </h3>
      </NavListHeading>,
    );
    const heading = one("[data-slot=nav-list-heading]");
    for (const [property, cls] of [
      ["font-size", "text-ui-sm"],
      ["font-weight", "font-semibold"],
      ["color", "text-foreground"],
    ] as const)
      expect(partCascaded(heading, property), property).toBe(
        drawn("nav-list-heading", cls, property),
      );
    const link = screen.getByRole("link");
    expect(partCascaded(link, "text-underline-offset")).toBe(
      drawn(
        "nav-list-heading",
        "[&_a]:underline-offset-4",
        "text-underline-offset",
        { inside: "a" },
      ),
    );
    expect(partCascaded(link, "text-decoration-line")).toBe("none");
    link.setAttribute("data-hover", "");
    expect(partCascaded(link, "text-decoration-line")).toBe("underline");
  });
});

describe("a NavList group's head", () => {
  it("gives the row's place what its toggle leaves, with less room at its end", () => {
    groups();
    const project = screen.getByRole("link", { name: "Project" });
    expect(partCascaded(project, "padding-right")).toBe(
      drawn("nav-list-link", "pr-1", "padding-right"),
    );
    expect(partCascaded(project, "padding-left")).toBe(
      drawn("nav-list-link", "px-3", "padding-left"),
    );
    expect(partCascaded(project, "flex-grow")).toBe("1");
    expect(partCascaded(project, "min-width")).toBe("0");
    // A place in the group's content stands in no row.
    expect(
      partCascaded(screen.getByRole("link", { name: "Work" }), "padding-right"),
    ).toBe(drawn("nav-list-link", "px-3", "padding-right"));
  });

  it("is an icon-only toggle in a row, a quiet square filled under the pointer, and a heading's whole text reaching over its padding", () => {
    const { inRow, inHeading } = groups();
    expect(inRow.hasAttribute("data-icon-only")).toBe(true);
    expect(inHeading.hasAttribute("data-icon-only")).toBe(false);
    expect(partPx(inRow, "width")).toBe(tokenPx("spacing-row")[0]);
    expect(partCascaded(inRow, "color")).toBe(
      drawn("nav-list-group-toggle", "text-muted-foreground", "color"),
    );
    expect(partCascaded(inRow, "background-color", { hover: true })).toBe(
      drawn("nav-list-group-toggle", "bg-accent", "background-color"),
    );
    expect(partCascaded(inRow, "outline-offset", FOCUSED)).toBe(
      drawn(
        "nav-list-group-toggle",
        "focus-visible:focus-ring-inset",
        "outline-offset",
        FOCUSED,
      ),
    );

    for (const side of ["margin-left", "margin-right"])
      expect(partCascaded(inHeading, side), side).toBe(
        drawn("nav-list-group-toggle", "-mx-3", side),
      );
    expect(partCascaded(inHeading, "width")).toBeUndefined();
    expect(partCascaded(inHeading, "outline-offset", FOCUSED)).toBe(
      drawn(
        "nav-list-group-toggle",
        "focus-visible:focus-ring",
        "outline-offset",
        FOCUSED,
      ),
    );
    // Its words cut short on one line, and end in a square as wide as the row's toggle.
    const text = inHeading.querySelector(
      "[data-slot=nav-list-group-toggle-text]",
    );
    const box = inHeading.querySelector(
      "[data-slot=nav-list-group-toggle-box]",
    );
    if (!text || !box) throw new Error("no text or box");
    for (const [property, value] of [
      ["overflow", "hidden"],
      ["white-space", "nowrap"],
      ["text-overflow", "ellipsis"],
      ["min-width", "0"],
    ] as const)
      expect(partCascaded(text, property), property).toBe(value);
    expect(partPx(box, "width")).toBe(partPx(inRow, "width"));
    expect(partPx(box, "width", { touch: true })).toBe(
      partPx(inRow, "width", { touch: true }),
    );
  });

  // The probe forces a state on the element it reads, never on one round it: the marker turning
  // to the words' colour under its toggle's pointer is held here.
  it("turns its marker to the words' colour while the pointer is over its toggle", () => {
    const quiet = drawn(
      "nav-list-group-chevron",
      "text-muted-foreground",
      "color",
    );
    const lit = drawn("nav-list-group-chevron", "text-foreground", "color");
    for (const which of ["inRow", "inHeading"] as const) {
      const toggle = groups({ defaultOpen: true })[which];
      const chevron = chevronOf(toggle);
      expect(readPart(chevron, "nav-list-group-chevron"), which).toEqual({});
      expect(partPx(chevron, "width"), which).toBe(14);
      expect(partPx(chevron, "height"), which).toBe(14);
      expect(partCascaded(chevron, "color"), which).toBe(quiet);
      expect(partCascaded(chevron, "color", { hover: true }), which).toBe(lit);
      // Nothing hovers under a finger.
      expect(
        partCascaded(chevron, "color", { hover: true, touch: true }),
        which,
      ).toBe(quiet);
      // The pointer on the toggle's words or edge, not on the marker, lights it; the pointer
      // elsewhere in its head does not.
      toggle.setAttribute("data-hover", "");
      expect(partCascaded(chevron, "color"), `${which}'s toggle`).toBe(lit);
      toggle.removeAttribute("data-hover");
      toggle.parentElement?.setAttribute("data-hover", "");
      expect(partCascaded(chevron, "color"), `${which}'s head`).toBe(quiet);
    }
  });

  it.each([
    ["chosen open", { defaultOpen: true }, false, true],
    ["untouched, holding the current place", {}, true, true],
    ["untouched, with no current place", {}, false, false],
    ["closed over the current place", { defaultOpen: false }, true, false],
  ] as const)(
    "turns its marker over only while open: %s",
    (_, group, current, over) => {
      for (const toggle of Object.values(groups(group, { current })))
        expect(partCascaded(chevronOf(toggle), "rotate")).toBe(
          over
            ? drawn("nav-list-group-chevron", "rotate-180", "rotate")
            : undefined,
        );
    },
  );

  it("is drawn as the current place while closed over it, and only then", () => {
    const CURRENT = [
      ["color", "text-tint-ink"],
      ["background-image", "state-cue"],
    ] as const;
    const heads = (...given: Parameters<typeof groups>) => {
      const { inRow, inHeading } = groups(...given);
      const row = inRow.parentElement as Element;
      const link = row.querySelector("[data-slot=nav-list-link]") as Element;
      return { row, link, inHeading };
    };
    const { row, link, inHeading } = heads(
      { defaultOpen: false },
      { current: true },
    );
    expect(partCascaded(row, "background-color")).toBe(
      drawn("nav-list-group-row", "bg-tint", "background-color"),
    );
    for (const [property, cls] of [
      ...CURRENT,
      ["font-weight", "font-medium"],
    ] as const)
      expect(partCascaded(link, property), property).toBe(
        drawn("nav-list-link", cls, property),
      );
    for (const [property, cls] of CURRENT)
      expect(partCascaded(inHeading, property), property).toBe(
        drawn("nav-list-group-toggle", cls, property),
      );
    for (const [group, current] of [
      [{ defaultOpen: false }, false],
      [{ defaultOpen: true }, true],
      [{}, true],
    ] as const) {
      const other = heads(group, { current });
      const what = JSON.stringify({ ...group, current });
      expect(partCascaded(other.row, "background-color"), what).toBeUndefined();
      for (const el of [other.link, other.inHeading])
        expect(partCascaded(el, "background-image"), what).toBeUndefined();
    }
  });
});

describe("a NavList group's places", () => {
  // The base's: with the look off an untouched group still shows its places exactly while it
  // holds the current place, as its toggle's aria-expanded says.
  it.each([
    ["untouched, with no current place", {}, false, true],
    ["untouched, holding the current place", {}, true, false],
    ["chosen open, with no current place", { defaultOpen: true }, false, false],
  ] as const)("shows them %s as its state says", (_, group, current, away) => {
    render(
      <NavListGroup {...group}>
        <NavListGroupRow>
          <NavListLink href="#project">Project</NavListLink>
          <NavListGroupToggle />
        </NavListGroupRow>
        <NavListGroupContent>
          <NavList>
            <NavListItem>
              <NavListLink href="#issues" current={current}>
                Issues
              </NavListLink>
            </NavListItem>
          </NavList>
        </NavListGroupContent>
      </NavListGroup>,
    );
    const content = one("[data-slot=nav-list-group-content]");
    expect(content.hidden).toBe(false);
    expect(putAway(content)).toBe(away);
  });
});
