import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "../src/components/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "../src/components/hover-card.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../src/components/popover.tsx";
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
  SheetTrigger,
} from "../src/components/sheet.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../src/components/tooltip.tsx";
import { PortalContainerContext } from "../src/lib/portal-container.ts";

// WebKit restyles the whole page as the document or its window gains the first listener of a kind, or
// loses the last, for the kinds its scrolling asks about (UI-627). So whatever an overlay puts there as
// it opens has to find one of its kind standing already. What it cost was measured in the browsers;
// here is what a change, of Radix's too, could quietly undo.

/** The events WebKit counts, by its StyleAdjuster.cpp. */
const COUNTED =
  /^(?:pointer(?:down|enter|leave|move|out|over|up)|touch(?:start|end|cancel|move)|wheel|mousewheel)$/;
/** Passive on a document or a window unless it is said otherwise. */
const PASSIVE = /^(?:touchstart|touchmove|wheel|mousewheel)$/;

/** An event, with a "!" for a listener that is not passive, which is a kind of its own. */
const kindOf = (type: string, options: unknown) => {
  const { passive } = Object(options) as AddEventListenerOptions;
  return (passive ?? PASSIVE.test(type)) ? type : `${type}!`;
};

const standing = new Map<string, number>();
let added = new Set<string>();
const undo: (() => void)[] = [];

beforeEach(() => {
  for (const target of [document, window]) {
    const { addEventListener, removeEventListener } = target;
    target.addEventListener = (
      type: string,
      listener: EventListener,
      options?: AddEventListenerOptions | boolean,
    ) => {
      if (COUNTED.test(type)) {
        const kind = kindOf(type, options);
        added.add(kind);
        standing.set(kind, (standing.get(kind) ?? 0) + 1);
        const { signal } = Object(options) as AddEventListenerOptions;
        signal?.addEventListener("abort", () =>
          standing.set(kind, (standing.get(kind) ?? 0) - 1),
        );
        // Removed by what it was put on with, which says no more than whether it captures.
        const key = [type, listener, capture(options)] as const;
        if (!signal) kinds.push([key, kind]);
      }
      addEventListener.call(target, type, listener, options);
    };
    target.removeEventListener = (
      type: string,
      listener: EventListener,
      options?: EventListenerOptions | boolean,
    ) => {
      const at = kinds.findIndex(
        ([[was, by, captures]]) =>
          was === type && by === listener && captures === capture(options),
      );
      const [[, kind] = []] = at < 0 ? [] : kinds.splice(at, 1);
      if (kind) standing.set(kind, (standing.get(kind) ?? 0) - 1);
      removeEventListener.call(target, type, listener, options);
    };
    undo.push(() => {
      target.addEventListener = addEventListener;
      target.removeEventListener = removeEventListener;
    });
  }
});
afterEach(() => {
  for (const each of undo.splice(0)) each();
});
const kinds: [key: readonly [string, EventListener, boolean], kind: string][] =
  [];
const capture = (options: unknown) =>
  typeof options === "boolean"
    ? options
    : ((Object(options) as EventListenerOptions).capture ?? false);

const stands = () =>
  [...standing].flatMap(([kind, count]) => (count > 0 ? kind : [])).sort();

const settle = () =>
  act(async () => {
    await new Promise((done) => setTimeout(done, 5));
  });

interface Overlay {
  name: string;
  draw: () => ReactNode;
  open?: (trigger: HTMLElement) => void;
}

const press = (trigger: HTMLElement) => {
  fireEvent.pointerDown(trigger, { button: 0, pointerType: "mouse" });
  fireEvent.pointerUp(trigger, { button: 0, pointerType: "mouse" });
  fireEvent.click(trigger);
};

const LIGHT: Overlay[] = [
  {
    name: "Popover",
    draw: () => (
      <Popover>
        <PopoverTrigger>Open</PopoverTrigger>
        <PopoverContent aria-label="Filters">Inside</PopoverContent>
      </Popover>
    ),
  },
  {
    name: "Tooltip",
    draw: () => (
      <TooltipProvider delayDuration={0}>
        <Tooltip>
          <TooltipTrigger>Open</TooltipTrigger>
          <TooltipContent>Inside</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    ),
    open: (trigger) => fireEvent.pointerMove(trigger, { pointerType: "mouse" }),
  },
  {
    name: "HoverCard",
    draw: () => (
      <HoverCard openDelay={0} closeDelay={0}>
        <HoverCardTrigger href="#x">Open</HoverCardTrigger>
        <HoverCardContent>Inside</HoverCardContent>
      </HoverCard>
    ),
    open: (trigger) =>
      fireEvent.pointerEnter(trigger, { pointerType: "mouse" }),
  },
];
const MODAL: Overlay[] = [
  {
    name: "DropdownMenu",
    draw: () => (
      <DropdownMenu>
        <DropdownMenuTrigger>Open</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Inside</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ),
  },
  {
    name: "Select",
    draw: () => (
      <Select>
        <SelectTrigger aria-label="Stage">
          <SelectValue placeholder="Open" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">Inside</SelectItem>
        </SelectContent>
      </Select>
    ),
  },
  {
    name: "Dialog",
    draw: () => (
      <Dialog>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent>
          <DialogTitle>Rename</DialogTitle>
          <DialogDescription>Inside</DialogDescription>
        </DialogContent>
      </Dialog>
    ),
  },
  {
    name: "Sheet",
    draw: () => (
      <Sheet>
        <SheetTrigger>Open</SheetTrigger>
        <SheetContent>
          <SheetTitle>Panel</SheetTitle>
          <SheetDescription>Inside</SheetDescription>
        </SheetContent>
      </Sheet>
    ),
  },
];

/** The kinds an overlay brings, open and shut again, of which the page had none. */
async function brought({ draw, open = press }: Overlay): Promise<string[]> {
  const { unmount } = render(draw());
  await settle();
  const before = stands();
  added = new Set();
  open(screen.getByText("Open").closest("button, a") as HTMLElement);
  await settle();
  expect(screen.getAllByText("Inside").length).toBeGreaterThan(0);
  // It listens there for something, or this reads nothing.
  expect(added.size).toBeGreaterThan(0);
  unmount();
  await settle();
  expect(stands()).toEqual(before);
  return [...added].filter((kind) => !before.includes(kind)).sort();
}

describe("the listeners that stand on the document (UI-627)", () => {
  // First, as they stay once they are there.
  it("leaves a page alone whose overlay is in a container of its own", () => {
    const own = document.body.appendChild(document.createElement("div"));
    const { unmount } = render(
      <PortalContainerContext value={own}>
        {LIGHT[0]?.draw()}
      </PortalContainerContext>,
    );
    expect(stands()).toEqual([]);
    unmount();
    own.remove();
  });

  it("comes with the page's first overlay, closed, once for all of them", () => {
    const { unmount } = render(
      <>
        {LIGHT.map(({ name, draw }) => (
          <div key={name}>{draw()}</div>
        ))}
      </>,
    );
    const each = [
      "pointerdown!",
      "pointerenter!",
      "pointermove!",
      "pointerout!",
      "pointerover!",
      "pointerup!",
      "touchcancel!",
      "touchend!",
      "touchstart",
      "wheel",
    ];
    expect(stands()).toEqual(each);
    expect(each.map((kind) => standing.get(kind))).toEqual(each.map(() => 1));
    unmount();
    expect(stands()).toEqual(each);
  });

  it.each(LIGHT)(
    "spares the page any more as a $name opens and closes",
    async (overlay) => {
      expect(await brought(overlay)).toEqual([]);
    },
  );

  // What holds the page still under a modal overlay (react-remove-scroll) has to be able to turn a
  // scroll down. Standing, the like would have every scroll on the page wait for it.
  it.each(MODAL)(
    "and all but the scroll's own as a $name does",
    async (overlay) => {
      const scroll = /^(?:touchstart|touchmove|wheel)/;
      const more = await brought(overlay);
      expect(more.filter((kind) => !scroll.test(kind))).toEqual([]);
    },
  );
});
