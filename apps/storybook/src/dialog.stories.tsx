import { Button } from "@orz/ui/components/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogCloseButton,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTitleBar,
  DialogTrigger,
} from "@orz/ui/components/dialog";
import { Input } from "@orz/ui/components/input";
import { Label } from "@orz/ui/components/label";
import { ToolbarButton, ToolbarLabel } from "@orz/ui/components/toolbar";
import { Window } from "@orz/ui/components/window";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  DownloadIcon,
  PencilIcon,
  PrinterIcon,
  Share2Icon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { fn } from "storybook/test";

const meta = {
  title: "ui/Primitives/Dialog",
  component: Dialog,
  parameters: { guidelines: "/guidelines/patterns/overlays/" },
  args: { onOpenChange: fn() },
  render: (args) => (
    <Dialog {...args}>
      <DialogTrigger asChild>
        <Button variant="outline">Rename</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rename project</DialogTitle>
          <DialogDescription>
            The slug changes with the name; old links keep working.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <Label htmlFor="dialog-name">Name</Label>
          <Input id="dialog-name" defaultValue="orzui" />
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
} satisfies Meta<typeof Dialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

export const FooterCloseButton: Story = {
  render: (args) => (
    <Dialog {...args}>
      <DialogTrigger asChild>
        <Button variant="outline">Open</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>A footer close button</DialogTitle>
          <DialogDescription>
            The footer's own close button comes from `showCloseButton`.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  ),
};

export const NoCloseButton: Story = {
  render: (args) => (
    <Dialog {...args}>
      <DialogTrigger asChild>
        <Button variant="outline">Open</Button>
      </DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>No corner button</DialogTitle>
          <DialogDescription>
            Escape or the overlay closes it.
          </DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  ),
};

/**
 * The X as the last control of a `DialogTitleBar`, sharing its centre and right edge. The row is a
 * toolbar: drag the dialog's corner to narrow it, and the commands hide their words, then go into
 * a ⋯ before the X, which always stays.
 */
export const TitleBarCloseButton: Story = {
  render: (args) => (
    <Dialog {...args}>
      <DialogTrigger asChild>
        <Button variant="outline">Open</Button>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className="min-w-56 resize-x overflow-hidden"
      >
        <DialogTitleBar aria-label="report.pdf">
          <DialogTitle>report.pdf</DialogTitle>
          <ToolbarButton>
            <DownloadIcon />
            <ToolbarLabel>Download</ToolbarLabel>
          </ToolbarButton>
          <ToolbarButton>
            <Share2Icon />
            <ToolbarLabel>Share</ToolbarLabel>
          </ToolbarButton>
          <ToolbarButton>
            <PrinterIcon />
            <ToolbarLabel>Print</ToolbarLabel>
          </ToolbarButton>
          <DialogCloseButton />
        </DialogTitleBar>
        <DialogDescription>
          Quarterly figures for the support queue, 12 pages, updated on Monday.
        </DialogDescription>
      </DialogContent>
    </Dialog>
  ),
};

export const ScrollingBody: Story = {
  render: (args) => (
    <Dialog {...args}>
      <DialogTrigger asChild>
        <Button variant="outline">Long content</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Changelog</DialogTitle>
          <DialogDescription>
            The body scrolls; the title and the footer stay.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {Array.from({ length: 40 }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static filler rows
            <p key={i}>Entry {i + 1}</p>
          ))}
        </DialogBody>
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  ),
};

const CONTAINER = `// \`pip\` is the window documentPictureInPicture.requestWindow() resolved
// to, with the page's stylesheets copied in; this part of the page is
// rendered into its body with createPortal.
<Dialog>
  <DialogTrigger asChild>
    <Button variant="outline">Rename</Button>
  </DialogTrigger>
  <DialogContent container={pip.document.body}>
    <DialogHeader>
      <DialogTitle>Rename project</DialogTitle>
    </DialogHeader>
    <div className="grid gap-2">
      <Label htmlFor="name">Name</Label>
      <Input id="name" defaultValue="orzui" />
    </div>
    <DialogFooter>
      <DialogClose asChild>
        <Button variant="outline">Cancel</Button>
      </DialogClose>
      <Button>Save</Button>
    </DialogFooter>
  </DialogContent>
</Dialog>`;

/**
 * Opens in another window's document: here a frame, standing in for a
 * Picture-in-Picture window, which the trigger is rendered into.
 */
export const Container: Story = {
  parameters: { docs: { source: { code: CONTAINER, language: "tsx" } } },
  render: function Render(args) {
    const [frame, setFrame] = useState<Document | null>(null);
    useEffect(() => {
      if (frame === null) return;
      // A new window has none of the page's styles. Copied in as a
      // Picture-in-Picture window's are, and kept in step, so the frame
      // follows the toolbar's theme; a link is cloned once rather
      // than replaced, which would flash the frame unstyled while it loads.
      const clones = new Map<Element, Element>();
      const mirror = () => {
        const sources = [
          ...document.head.querySelectorAll("style, link[rel=stylesheet]"),
        ];
        for (const [source, clone] of clones) {
          if (sources.includes(source)) continue;
          clone.remove();
          clones.delete(source);
        }
        for (const source of sources) {
          const clone = clones.get(source);
          if (clone === undefined) {
            const copy = source.cloneNode(true) as Element;
            clones.set(source, copy);
            frame.head.append(copy);
          } else if (clone.textContent !== source.textContent) {
            clone.textContent = source.textContent;
          }
        }
        const root = frame.documentElement;
        for (const name of root.getAttributeNames()) root.removeAttribute(name);
        for (const { name, value } of document.documentElement.attributes)
          root.setAttribute(name, value);
      };
      mirror();
      let pending = 0;
      const observer = new MutationObserver(() => {
        cancelAnimationFrame(pending);
        pending = requestAnimationFrame(mirror);
      });
      observer.observe(document.head, {
        childList: true,
        subtree: true,
        characterData: true,
      });
      observer.observe(document.documentElement, { attributes: true });
      return () => {
        observer.disconnect();
        cancelAnimationFrame(pending);
      };
    }, [frame]);
    return (
      <>
        <Window asChild>
          <iframe
            title="Another window"
            srcDoc="<!doctype html><title>Another window</title>"
            className="h-80 w-full"
            onLoad={(event) => setFrame(event.currentTarget.contentDocument)}
          />
        </Window>
        {frame !== null &&
          createPortal(
            <Dialog {...args}>
              <DialogTrigger asChild>
                <Button variant="outline" className="m-4">
                  Rename
                </Button>
              </DialogTrigger>
              <DialogContent container={frame.body}>
                <DialogHeader>
                  <DialogTitle>Rename project</DialogTitle>
                </DialogHeader>
                <div className="grid gap-2">
                  <Label htmlFor="frame-name">Name</Label>
                  <Input id="frame-name" defaultValue="orzui" />
                </div>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="outline">Cancel</Button>
                  </DialogClose>
                  <Button>Save</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>,
            frame.body,
          )}
      </>
    );
  },
};

/**
 * Every part, each dialog in a box of its own that holds its scrim and frame: a header, a
 * body and a footer; a header holding only its title, which the footer closes up under; and
 * a title in a title bar.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  args: { defaultOpen: true },
  parameters: { docs: { story: { inline: false } } },
  render: function Render(args) {
    const [rename, setRename] = useState<HTMLDivElement | null>(null);
    const [remove, setRemove] = useState<HTMLDivElement | null>(null);
    const [report, setReport] = useState<HTMLDivElement | null>(null);
    return (
      <div className="grid gap-4 sm:grid-cols-3">
        <div ref={setRename} className="h-[36rem] [contain:layout]">
          {rename !== null && (
            <Dialog {...args}>
              <DialogContent container={rename}>
                <DialogHeader>
                  <DialogTitle icon={<PencilIcon />}>
                    Rename project
                  </DialogTitle>
                  <DialogDescription>
                    The slug changes with the name;{" "}
                    <a href="#slug">old links</a> keep working.
                  </DialogDescription>
                </DialogHeader>
                <DialogBody>
                  <p>orzui becomes orzui-docs.</p>
                  <p>Three boards and 41 tasks move with it.</p>
                  <p>Every member keeps their role.</p>
                </DialogBody>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="outline">Cancel</Button>
                  </DialogClose>
                  <Button>Save</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>
        <div ref={setRemove} className="h-[36rem] [contain:layout]">
          {remove !== null && (
            <Dialog {...args}>
              <DialogContent container={remove} aria-describedby={undefined}>
                <DialogHeader>
                  <DialogTitle>Delete report.pdf?</DialogTitle>
                </DialogHeader>
                <DialogFooter showCloseButton>
                  <Button variant="destructive">Delete</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>
        <div ref={setReport} className="h-[36rem] [contain:layout]">
          {report !== null && (
            <Dialog {...args}>
              <DialogContent container={report} showCloseButton={false}>
                <DialogTitleBar aria-label="report.pdf">
                  <DialogTitle>report.pdf</DialogTitle>
                  <ToolbarButton>
                    <DownloadIcon />
                    <ToolbarLabel>Download</ToolbarLabel>
                  </ToolbarButton>
                  <DialogCloseButton />
                </DialogTitleBar>
                <DialogDescription>
                  Quarterly figures for the support queue, 12 pages, updated on
                  Monday.
                </DialogDescription>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>
    );
  },
};

/** The matrix below the `sm` breakpoint, where the footer stacks its buttons. */
export const MatrixOnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: false },
  },
  args: { defaultOpen: true },
  parameters: { docs: { story: { inline: false } } },
  render: Matrix.render,
};
