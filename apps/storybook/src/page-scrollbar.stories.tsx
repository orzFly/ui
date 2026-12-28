import { INBOX_THREADS } from "@orz/fixtures/inbox.ts";
import { Button } from "@orz/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@orz/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@orz/ui/components/dropdown-menu";
import { List, ListItem } from "@orz/ui/components/list";
import { Masthead } from "@orz/ui/components/masthead";
import { PageScrollbar } from "@orz/ui/components/page-scrollbar";
import { Pane } from "@orz/ui/components/pane";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orz/ui/components/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@orz/ui/components/sheet";
import { useElementHeight } from "@orz/ui/hooks/use-element-height";
import { useOverlayScrollbars } from "@orz/ui/hooks/use-overlay-scrollbars";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { useRef, useState } from "react";

const THREADS = Array.from({ length: 6 }, () =>
  INBOX_THREADS.map(({ subject }) => subject),
).flat();

/** A page taller than the window, for the bar to scroll. */
const withLongPage: Decorator = (Story) => (
  <>
    <List variant="collection" className="mx-auto max-w-xl">
      {THREADS.map((subject, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static filler rows
        <ListItem key={i}>{subject}</ListItem>
      ))}
    </List>
    <Story />
  </>
);

const meta = {
  title: "ui/Primitives/PageScrollbar",
  component: PageScrollbar,
  parameters: {
    guidelines: "/guidelines/platforms/desktop-and-pointer/",
    // It is the window's own, which on a docs page is the page of docs.
    docs: { story: { inline: false, iframeHeight: 420 } },
  },
} satisfies Meta<typeof PageScrollbar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  args: { gap: 1 },
  decorators: [withLongPage],
};

export const Gap: Story = {
  args: { gap: 5, className: "top-2 bottom-2" },
  decorators: [withLongPage],
};

const AREA = `import { PageScrollbar } from "@orz/ui/components/page-scrollbar";
import { useElementHeight } from "@orz/ui/hooks/use-element-height";

function Shell() {
  const header = useRef<HTMLElement>(null);
  const main = useRef<HTMLElement>(null);
  const height = useElementHeight(() => header.current, 56);
  return (
    <>
      <Masthead asChild className="sticky top-0 z-40 print:static">
        <header ref={header}>…</header>
      </Masthead>
      <Sidebar />
      <main ref={main}>…</main>
      <PageScrollbar
        area={main}
        gap={5}
        className="bottom-2"
        style={{ top: height + 8 }}
      />
    </>
  );
}`;

const NO_SIDEWAYS = { overflow: { x: "hidden" } } as const;

/** The window's bar beside a sidebar with one of its own, below a header that grows a row. */
export const Area: Story = {
  parameters: {
    layout: "fullscreen",
    docs: { source: { code: AREA, language: "tsx" } },
  },
  render: function Render(args) {
    const header = useRef<HTMLElement>(null);
    const main = useRef<HTMLElement>(null);
    const height = useElementHeight(() => header.current, 56);
    const [tall, setTall] = useState(false);
    const { slot, viewport } = useOverlayScrollbars(true, NO_SIDEWAYS);
    return (
      <>
        <Masthead asChild className="sticky top-0 z-40 print:static">
          <header
            ref={header}
            className="flex flex-wrap items-center gap-2 px-4 py-2"
          >
            <Button size="sm" onClick={() => setTall(!tall)}>
              {tall ? "One row" : "Two rows"}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline">
                  Menu
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem>Mark all as read</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Select defaultValue="all">
              <SelectTrigger size="sm" aria-label="Show">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All threads</SelectItem>
                <SelectItem value="unread">Unread</SelectItem>
              </SelectContent>
            </Select>
            <Dialog>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline">
                  Dialog
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Archive the inbox</DialogTitle>
                  <DialogDescription>
                    Every thread moves to the archive.
                  </DialogDescription>
                </DialogHeader>
              </DialogContent>
            </Dialog>
            <Sheet>
              <SheetTrigger asChild>
                <Button size="sm" variant="outline">
                  Sheet
                </Button>
              </SheetTrigger>
              <SheetContent>
                <SheetHeader>
                  <SheetTitle>Filters</SheetTitle>
                  <SheetDescription>What the inbox shows.</SheetDescription>
                </SheetHeader>
              </SheetContent>
            </Sheet>
            {tall && <div className="h-8 basis-full" />}
          </header>
        </Masthead>
        <div className="flex">
          <Pane
            asChild
            variant="sidebar"
            edge="end"
            className="sticky w-48 shrink-0"
            style={{ top: height, height: `calc(100dvh - ${height}px)` }}
          >
            <aside ref={slot} aria-label="Mailboxes">
              <div
                ref={viewport}
                className="h-full overflow-y-auto p-2 text-ui [scrollbar-width:none]"
              >
                {Array.from({ length: 40 }, (_, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: static filler rows
                  <div key={i}>Mailbox {i + 1}</div>
                ))}
              </div>
            </aside>
          </Pane>
          <main ref={main} className="min-w-0 flex-1 p-4">
            <List variant="collection">
              {THREADS.map((subject, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: static filler rows
                <ListItem key={i}>{subject}</ListItem>
              ))}
            </List>
          </main>
        </div>
        <PageScrollbar
          {...args}
          area={main}
          gap={5}
          className="bottom-2"
          style={{ top: height + 8 }}
        />
      </>
    );
  },
};
