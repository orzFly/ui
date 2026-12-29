import { cleanup, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { Banner } from "../src/components/banner.tsx";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../src/components/card.tsx";
import {
  DescriptionItem,
  DescriptionList,
} from "../src/components/description-list.tsx";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTitleBar,
} from "../src/components/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import { EmptyState } from "../src/components/empty-state.tsx";
import { Field } from "../src/components/field.tsx";
import { FilterMenu } from "../src/components/filter-menu.tsx";
import {
  GroupDescription,
  GroupHeading,
} from "../src/components/group-heading.tsx";
import { Input } from "../src/components/input.tsx";
import { Label } from "../src/components/label.tsx";
import {
  LinkCard,
  LinkCardDescription,
  LinkCardTitle,
} from "../src/components/link-card.tsx";
import { MatchedText } from "../src/components/matched-text.tsx";
import {
  ModalPage,
  ModalPageContent,
  ModalPageTitle,
} from "../src/components/modal-page.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../src/components/popover.tsx";
import {
  PreviewCard,
  PreviewCardDescription,
  PreviewCardTitle,
} from "../src/components/preview-card.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "../src/components/sheet.tsx";
import { rulesOf } from "./cascade.ts";
import { compiledLooks } from "./compile-looks.ts";
import { partCascaded } from "./part-css.ts";

// A title often holds a file's name or a branch's, one word that may be longer than its line. It ran
// out of the surface, which cut it (UI-742). It breaks with `break-word`, which changes no line that
// fits. `anywhere` lets a part ask for the width of one letter, and a table's cell or a row beside
// other words then takes it down to less than a word that fitted (UI-760): it is for loose words in a
// flex row alone, an item no rule reaches, and in what never stands in a cell. So a part's own layout
// has to let its words narrow, and still ask for the longest. A flex item with `min-width: 0` does, and
// a grid's column of `100%`; a grid item with `min-width: 0` and a column of `minmax(0, 1fr)` ask for
// nothing. No styles are computed here: the lines were measured in three browsers on UI-760, and the
// `LongTitle` stories of Dialog and Sheet and `InACell` of EmptyState show them.

const NAME = "a".repeat(100);

const part = (slot: string) => {
  const el = document.querySelector(`[data-slot=${slot}]`);
  if (el === null) throw new Error(`no ${slot}`);
  return el;
};

const dialog = (
  <Dialog open>
    <DialogContent>
      <DialogTitle>
        <svg aria-hidden />
        {NAME}
      </DialogTitle>
      <DialogDescription>{NAME}</DialogDescription>
    </DialogContent>
  </Dialog>
);
const sheet = (
  <Sheet open>
    <SheetContent>
      <SheetTitle>
        <svg aria-hidden />
        {NAME}
      </SheetTitle>
      <SheetDescription>{NAME}</SheetDescription>
    </SheetContent>
  </Sheet>
);
const linkCard = (
  <LinkCard href="#a" variant="row">
    <LinkCardTitle>{NAME}</LinkCardTitle>
    <LinkCardDescription>{NAME}</LinkCardDescription>
  </LinkCard>
);
const previewCard = (
  <PreviewCard>
    <PreviewCardTitle>{NAME}</PreviewCardTitle>
    <PreviewCardDescription>{NAME}</PreviewCardDescription>
  </PreviewCard>
);
const group = (
  <>
    <GroupHeading>{NAME}</GroupHeading>
    <GroupDescription>{NAME}</GroupDescription>
  </>
);

describe("a word longer than its line", () => {
  it.each<[string, "anywhere" | "break-word", ReactElement]>([
    ["dialog-title", "anywhere", dialog],
    ["dialog-description", "break-word", dialog],
    ["dialog-content", "break-word", dialog],
    ["sheet-title", "anywhere", sheet],
    ["sheet-description", "break-word", sheet],
    ["sheet-content", "break-word", sheet],
    [
      "card-title",
      "break-word",
      <Card key="card">
        <CardHeader>
          <CardTitle>{NAME}</CardTitle>
        </CardHeader>
      </Card>,
    ],
    ["empty-state-title", "break-word", <EmptyState key="e" title={NAME} />],
    [
      "empty-state-description",
      "break-word",
      <EmptyState key="e" title="None">
        {NAME}
      </EmptyState>,
    ],
    ["link-card-title", "break-word", linkCard],
    ["link-card-description", "break-word", linkCard],
    ["preview-card-title", "break-word", previewCard],
    ["preview-card-description", "break-word", previewCard],
    ["group-heading", "break-word", group],
    ["group-description", "break-word", group],
    [
      "popover-content",
      "break-word",
      <Popover key="popover" open>
        <PopoverTrigger>Open</PopoverTrigger>
        <PopoverContent>{NAME}</PopoverContent>
      </Popover>,
    ],
  ])("breaks inside %s", (slot, value, element) => {
    render(element);
    expect(partCascaded(part(slot), "overflow-wrap")).toBe(value);
  });

  it.each([
    ["dialog-title", dialog],
    ["sheet-title", sheet],
  ])("leaves an icon in %s its size", (slot, element) => {
    render(element);
    const icon = part(slot).querySelector("svg") as SVGElement;
    expect(partCascaded(icon, "flex-shrink")).toBe("0");
  });

  // An item of a flex row is as wide as its longest word unless its least is 0.
  it.each([
    [
      "card-title",
      <Card key="card">
        <CardHeader>
          <CardTitle>{NAME}</CardTitle>
        </CardHeader>
      </Card>,
    ],
    ["preview-card-title", previewCard],
    ["preview-card-description", previewCard],
  ])("lets %s narrow to its line", (slot, element) => {
    render(element);
    expect(partCascaded(part(slot), "min-width")).toBe("0");
  });

  // A grid's one column is as wide as its longest word unless its own width says otherwise.
  it("keeps a link card's row on a phone in the width it is given, and asks for its longest word", () => {
    render(linkCard);
    const row = part("link-card");
    expect(partCascaded(row, "grid-template-columns")).toBe("100%");
    expect(partCascaded(row, "min-width")).toBe("0");
  });

  it.each(["vertical", "horizontal"] as const)(
    "keeps the lines of a %s empty state in its width, and asks for their longest word",
    (orientation) => {
      render(
        <EmptyState orientation={orientation} title={NAME}>
          {NAME}
        </EmptyState>,
      );
      const holder = part(
        orientation === "vertical" ? "empty-state" : "empty-state-body",
      );
      expect(partCascaded(holder, "grid-template-columns")).toBe("100%");
      for (const slot of ["empty-state-title", "empty-state-description"])
        expect(partCascaded(part(slot), "max-width"), slot).toBe("100%");
      // Nothing as a caller's grid is laid out, and in a row the room of a word or two.
      expect(
        partCascaded(part("empty-state"), "min-width")?.replace(/\s/g, ""),
      ).toBe("min(100%,9rem)");
    },
  );

  // Cut to one line there, by the bar's own item.
  it("leaves the title of a title bar to the bar", () => {
    render(
      <Dialog open>
        <DialogContent showCloseButton={false}>
          <DialogTitleBar aria-label="File">
            <DialogTitle>{NAME}</DialogTitle>
          </DialogTitleBar>
        </DialogContent>
      </Dialog>,
    );
    expect(partCascaded(part("dialog-title"), "overflow-wrap")).toBeUndefined();
  });
});

// What is no title ran out of its box as well: a menu's row, a field's lines, a bar (UI-752).
describe("a word longer than its place, outside a title", () => {
  const breaks = (el: Element) => partCascaded(el, "overflow-wrap");

  it("breaks in a label, a field's or its own, and in the lines under a field", () => {
    render(
      <>
        <Field label={NAME} description={NAME} error={NAME}>
          <Input />
        </Field>
        <Label data-testid="own">{NAME}</Label>
      </>,
    );
    expect(breaks(part("label"))).toBe("break-word");
    expect(breaks(part("field-description"))).toBe("break-word");
    expect(breaks(part("field-error"))).toBe("break-word");
    // The column its lines and its input stand in is the field's width, not the longest word's.
    expect(partCascaded(part("field"), "grid-template-columns")).toBe("100%");
    expect(partCascaded(part("field"), "min-width")).toBe("0");
    // Anywhere else too. In a row a block still asks for its longest word, so beside an input as wide as
    // the row a label's own word does not break before the input narrows.
    const own = screen.getByTestId("own");
    expect(breaks(own)).toBe("break-word");
    expect(partCascaded(own, "display")).toBe("block");
  });

  it("breaks loose words beside an icon in a field's label, which no other value lets narrow", () => {
    render(
      <Field
        label={
          <>
            <svg aria-hidden />
            {NAME}
          </>
        }
      >
        <Input />
      </Field>,
    );
    expect(breaks(part("label"))).toBe("anywhere");
    expect(partCascaded(part("label"), "display")).toBe("flex");
    cleanup();
    // Beside a control it would break before the control gave way.
    render(
      <Label>
        <svg aria-hidden />
        {NAME}
      </Label>,
    );
    expect(breaks(part("label"))).toBeUndefined();
  });

  it("has a setting's words ask for their longest, and narrow beside the control", () => {
    render(
      <Field variant="setting" label={NAME} description={NAME}>
        <Input />
      </Field>,
    );
    // A column of a flex box asks for its longest word whatever its items may narrow to.
    expect(partCascaded(part("field-body"), "display")).toBe("flex");
    expect(partCascaded(part("field-body"), "flex-direction")).toBe("column");
    expect(partCascaded(part("field-body"), "min-width")).toBe("0");
  });

  it("breaks in a menu's row, and leaves what stands at the row's end its width", () => {
    render(
      <DropdownMenu open>
        <DropdownMenuTrigger>Open</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuLabel>{NAME}</DropdownMenuLabel>
          <DropdownMenuItem>
            {NAME}
            <span data-testid="count">12</span>
            <DropdownMenuShortcut>Ctrl C</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuCheckboxItem checked>{NAME}</DropdownMenuCheckboxItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    expect(breaks(part("dropdown-menu-label"))).toBe("break-word");
    expect(breaks(part("dropdown-menu-item"))).toBe("anywhere");
    expect(breaks(part("dropdown-menu-checkbox-item"))).toBe("anywhere");
    // `anywhere` would let 12 narrow to a 1 over a 2.
    expect(breaks(screen.getByTestId("count"))).toBe("break-word");
    // The rest gives way before the row's words, which a share of a few pixels would break.
    expect(partCascaded(screen.getByTestId("count"), "flex-shrink")).toBe(
      "9999",
    );
    expect(partCascaded(part("dropdown-menu-shortcut"), "flex-shrink")).toBe(
      "0",
    );
  });

  it("breaks in a filter menu's row and in the words a query found there", () => {
    render(
      <FilterMenu
        open
        onOpenChange={() => {}}
        query="a"
        onQueryChange={() => {}}
        sections={[{ id: "all", rows: [{ id: NAME }] }]}
        renderRow={(row) => (
          <>
            <MatchedText text={row.id} query="a" />
            <span data-testid="count">12</span>
          </>
        )}
        onSelect={() => {}}
        inputLabel="Filter"
        empty={() => "None"}
      >
        <button type="button">Labels</button>
      </FilterMenu>,
    );
    expect(breaks(part("filter-menu-row"))).toBe("anywhere");
    const found = document.querySelector(".orz-matched-text") as Element;
    expect(breaks(found)).toBe("anywhere");
    expect(partCascaded(found, "flex-shrink")).toBe("1");
    expect(breaks(screen.getByTestId("count"))).toBe("break-word");
    expect(partCascaded(screen.getByTestId("count"), "flex-shrink")).toBe(
      "9999",
    );
  });

  it("breaks in a select's option", () => {
    render(
      <Select open value="a">
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">{NAME}</SelectItem>
        </SelectContent>
      </Select>,
    );
    const words = [...part("select-item").children].find(
      (el) => el.textContent === NAME,
    ) as Element;
    expect(breaks(words)).toBe("anywhere");
    expect(partCascaded(words, "min-width")).toBe("0");
  });

  it("breaks in a banner, a card and a page over the page", () => {
    render(
      <>
        <Banner>{NAME}</Banner>
        <Card>
          <CardContent>{NAME}</CardContent>
        </Card>
        <ModalPage open onOpenChange={() => {}}>
          <ModalPageContent>
            <ModalPageTitle>{NAME}</ModalPageTitle>
          </ModalPageContent>
        </ModalPage>
      </>,
    );
    for (const slot of ["card-content", "modal-page-content"]) {
      expect(breaks(part(slot)), slot).toBe("break-word");
    }
  });

  it("breaks a banner's own words laid out as a row, and no short name beside them (UI-759)", () => {
    render(
      <Banner className="flex">
        {NAME}
        <span data-testid="name">Mail</span>
      </Banner>,
    );
    expect(breaks(part("banner"))).toBe("anywhere");
    expect(breaks(screen.getByTestId("name"))).toBe("break-word");
    expect(partCascaded(screen.getByTestId("name"), "max-width")).toBe("100%");
  });

  it("keeps a caller's grid in a surface to its width (UI-759)", () => {
    render(
      <>
        <Popover open>
          <PopoverTrigger>Open</PopoverTrigger>
          <PopoverContent>
            <form data-testid="in-popover" />
          </PopoverContent>
        </Popover>
        <Dialog open>
          <DialogContent>
            <DialogTitle>Rename</DialogTitle>
            <DialogBody>
              <form data-testid="in-dialog" />
            </DialogBody>
          </DialogContent>
        </Dialog>
        <Sheet open>
          <SheetContent>
            <SheetTitle>Filters</SheetTitle>
            <SheetBody>
              <form data-testid="in-sheet" />
            </SheetBody>
          </SheetContent>
        </Sheet>
        <ModalPage open onOpenChange={() => {}}>
          <ModalPageContent>
            <ModalPageTitle>{NAME}</ModalPageTitle>
            <form data-testid="in-page" />
          </ModalPageContent>
        </ModalPage>
      </>,
    );
    const columns = (el: Element) =>
      partCascaded(el, "grid-auto-columns")?.replace(/\s/g, "");
    for (const el of [
      ...[
        "popover-content",
        "dialog-content",
        "dialog-body",
        "sheet-content",
        "sheet-body",
        "modal-page-content",
      ].map(part),
      ...["in-popover", "in-dialog", "in-sheet", "in-page"].map((id) =>
        screen.getByTestId(id),
      ),
    ])
      expect(columns(el), el.outerHTML.slice(0, 60)).toBe("minmax(0,auto)");
  });

  it("leaves the values of a list of facts room for a word or two", () => {
    render(
      <DescriptionList>
        <DescriptionItem term={NAME}>Alice</DescriptionItem>
      </DescriptionList>,
    );
    expect(
      partCascaded(part("description-list"), "grid-template-columns")?.replace(
        /\s/g,
        "",
      ),
    ).toBe("autominmax(5rem,1fr)");
  });
});

/** What may break `anywhere`, each with why a table's cell or a row never takes it down to a letter. */
const ANYWHERE: Record<string, string> = {
  "banner.css": "a bar as wide as the page",
  "button.base.css":
    "the one action of a SelectionAction's bar, as wide as its words",
  "description-list.css":
    "a list of facts keeps its values room, and its terms give way",
  "dialog.css": "loose words beside an icon, in a dialog, which is in no cell",
  "dropdown-menu.css": "a menu's row",
  "filter-menu.css": "a menu's row",
  "label.css": "loose words beside an icon, in a field's label",
  "load-failure.css": "a line of an error, under what failed",
  "matched-text.css": "a menu's row by the words a query found",
  "query-box.css": "a suggestion's row, as a menu's",
  "select.css": "a menu's row",
  "sheet.css": "loose words beside an icon, in a sheet, which is in no cell",
};

describe("a word that fits", () => {
  it("is broken by no part that a caller may stand in a cell or a row", () => {
    const found = [...compiledLooks(["@orz/ui"])].flatMap(([{ file }, css]) =>
      rulesOf(css).some(
        ({ declarations }) => declarations["overflow-wrap"] === "anywhere",
      )
        ? [file]
        : [],
    );
    expect(found.sort()).toEqual(Object.keys(ANYWHERE).sort());
  });
});
