import { render, screen } from "@testing-library/react";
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
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "../src/components/sheet.tsx";
import { partCascaded } from "./part-css.ts";

// A title often holds a file's name or a branch's, one word that may be longer than its line. It ran
// out of the surface, which cut it (UI-742). Where the words are a flex or a grid item of their own
// width, `break-word` is not enough: it leaves the item as wide as its longest word, and only
// `anywhere` lets it narrow. No styles are computed here, so the lines themselves are measured by the
// `LongTitle` stories of Dialog and Sheet.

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
    ["sheet-title", "anywhere", sheet],
    ["sheet-description", "break-word", sheet],
    [
      "card-title",
      "anywhere",
      <Card key="card">
        <CardHeader>
          <CardTitle>{NAME}</CardTitle>
        </CardHeader>
      </Card>,
    ],
    ["empty-state-title", "anywhere", <EmptyState key="e" title={NAME} />],
    [
      "empty-state-description",
      "anywhere",
      <EmptyState key="e" title="None">
        {NAME}
      </EmptyState>,
    ],
    ["link-card-title", "break-word", linkCard],
    ["link-card-description", "break-word", linkCard],
    ["preview-card-title", "break-word", previewCard],
    ["preview-card-description", "anywhere", previewCard],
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

  // A row's one column is as wide as its longest word unless its least is 0.
  it("keeps a link card's row in the width it is given", () => {
    render(linkCard);
    expect(
      partCascaded(part("link-card"), "grid-template-columns")?.replace(
        /\s/g,
        "",
      ),
    ).toMatch(/^minmax\(0,/);
  });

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

  it("breaks in a field's label and the lines under it, and not in any other label", () => {
    render(
      <>
        <Field label={NAME} description={NAME} error={NAME}>
          <Input />
        </Field>
        <Label data-testid="own">{NAME}</Label>
      </>,
    );
    expect(breaks(part("label"))).toBe("anywhere");
    expect(breaks(part("field-description"))).toBe("anywhere");
    expect(breaks(part("field-error"))).toBe("anywhere");
    // Beside an input as wide as the row, a label's own word would break sooner than the input narrows.
    expect(breaks(screen.getByTestId("own"))).toBeUndefined();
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
    expect(breaks(document.querySelector(".orz-matched-text") as Element)).toBe(
      "anywhere",
    );
    expect(breaks(screen.getByTestId("count"))).toBe("break-word");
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
    for (const slot of ["banner", "card-content", "modal-page-content"]) {
      expect(breaks(part(slot)), slot).toBe("break-word");
    }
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
