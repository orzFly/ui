import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { Card, CardHeader, CardTitle } from "../src/components/card.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTitleBar,
} from "../src/components/dialog.tsx";
import { EmptyState } from "../src/components/empty-state.tsx";
import {
  GroupDescription,
  GroupHeading,
} from "../src/components/group-heading.tsx";
import {
  LinkCard,
  LinkCardDescription,
  LinkCardTitle,
} from "../src/components/link-card.tsx";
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
