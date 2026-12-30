import { Button } from "@orz/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@orz/ui/components/dropdown-menu";
import { Input } from "@orz/ui/components/input";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@orz/ui/components/sheet";
import { Toaster } from "@orz/ui/components/sonner";
import { Textarea } from "@orz/ui/components/textarea";
import { copyToClipboard, offerCopy } from "@orz/ui/lib/clipboard";
import { useKeepClear } from "@orz/ui/lib/toast-clearance";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import { toast } from "sonner";

const USAGE = `import { Toaster } from "@orz/ui/components/sonner";
import { toast } from "sonner";

// Once, near the app's root, inside ThemeProvider.
<Toaster position="bottom-right" />

// Anywhere below it.
toast("Saved");
toast.success("Published");`;

/**
 * The `<Toaster />` itself is mounted once by the preview decorator. It needs
 * `ThemeProvider` above it (it follows the colour scheme); the preview mounts
 * one globally.
 */
const meta = {
  title: "ui/Primitives/Toaster",
  component: Toaster,
  parameters: { guidelines: "/guidelines/patterns/feedback/" },
} satisfies Meta<typeof Toaster>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The controls drive a second `Toaster` of the story's own: with an `id` it
 * shows only toasts sent with that `toasterId`, and the global one only toasts
 * sent without one, so no toast appears twice.
 */
export const Playground: Story = {
  args: {
    position: "bottom-right",
    richColors: false,
    closeButton: false,
    expand: false,
  },
  parameters: { docs: { source: { code: USAGE, language: "tsx" } } },
  render: (args) => (
    <>
      <Button
        variant="outline"
        onClick={() => toast("Saved", { toasterId: "playground" })}
      >
        Show a toast
      </Button>
      <Toaster {...args} id="playground" />
    </>
  ),
};

// A render that takes no args, on purpose: Storybook then shows the story as
// written, so the snippet prints the `toast.*`, `copyToClipboard` and
// `offerCopy` calls, which are the usage. `offerCopy` is what a copy whose text
// came too late for its press shows.
export const Kinds: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => toast("Saved")}>
        Default
      </Button>
      <Button variant="outline" onClick={() => toast.success("Published")}>
        Success
      </Button>
      <Button variant="outline" onClick={() => toast.info("Synced")}>
        Info
      </Button>
      <Button variant="outline" onClick={() => toast.warning("Unsaved draft")}>
        Warning
      </Button>
      <Button variant="outline" onClick={() => toast.error("Upload failed")}>
        Error
      </Button>
      <Button
        variant="outline"
        onClick={() =>
          toast.promise(new Promise((resolve) => setTimeout(resolve, 1500)), {
            loading: "Uploading…",
            success: "Uploaded",
          })
        }
      >
        Loading
      </Button>
      <Button
        variant="outline"
        onClick={() => copyToClipboard("https://app.example/", "Link copied")}
      >
        Copy (clipboard helper)
      </Button>
      <Button
        variant="outline"
        onClick={() =>
          offerCopy("https://app.example/", { copied: "Link copied" })
        }
      >
        Copy offer (clipboard helper)
      </Button>
    </div>
  ),
};

/**
 * Toasts stand clear of what is pressed in an overlay. Show one, then open the menu on a phone, whose
 * last row would lie under it, or the sheet, whose buttons would: the toast moves up over them, still
 * there to press or swipe away, and goes back down as the overlay closes.
 */
export const OverAnOverlay: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="outline"
        onClick={() =>
          toast.success("Assigned to Alice", {
            duration: 30_000,
            action: { label: "Undo", onClick: () => {} },
          })
        }
      >
        Show a toast
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline">Task actions</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Rename</DropdownMenuItem>
          <DropdownMenuItem>Copy link</DropdownMenuItem>
          <DropdownMenuItem variant="destructive">Delete…</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Sheet>
        <SheetTrigger asChild>
          <Button variant="outline">Task details</Button>
        </SheetTrigger>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Task details</SheetTitle>
            <SheetDescription>Write the release notes</SheetDescription>
          </SheetHeader>
          <SheetFooter>
            <Button>Save</Button>
            <SheetClose asChild>
              <Button variant="outline">Cancel</Button>
            </SheetClose>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  ),
};

/**
 * Toasts stand clear of a bar the page holds to its foot, given to `useKeepClear`; one that
 * `useScrollInsets` is told of, or a `SaveBar`, needs nothing more. Post a comment, and write a longer
 * one: the toast stands over the box as it grows.
 */
export const OverAPagesBar: Story = {
  parameters: { docs: { story: { inline: false, height: "22rem" } } },
  render: function Render() {
    const [bar, setBar] = useState<HTMLElement | null>(null);
    useKeepClear(bar);
    return (
      <form
        ref={setBar}
        aria-label="Comment"
        className="fixed inset-x-0 bottom-0 flex items-end gap-2 border-t bg-background p-3"
        onSubmit={(event) => {
          event.preventDefault();
          toast.success("Comment posted", { duration: 30_000 });
        }}
      >
        <Textarea
          aria-label="Comment"
          defaultValue="Looks good to me."
          rows={1}
        />
        <Button type="submit">Post</Button>
      </form>
    );
  },
};

/**
 * Over the keyboard of a phone held sideways, which is told here and not drawn: 106px are left. A toast is
 * one line, and one an app draws itself (`toast.custom`) is laid out as one by `data-one-line`. It keeps off
 * the line that is typed on and the button beside it.
 */
export const OverAKeyboard: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: { id: "keyboard" },
  beforeEach: () => {
    const view = window.visualViewport;
    if (view === null) return;
    Object.defineProperty(view, "height", {
      configurable: true,
      get: () => 106,
    });
    return () => {
      Reflect.deleteProperty(view, "height");
    };
  },
  render: function Render(args) {
    useEffect(() => {
      const kept = {
        toasterId: "keyboard",
        duration: Number.POSITIVE_INFINITY,
      } as const;
      const onClick = () => {};
      const ids = [
        toast.error("Couldn't save the title", {
          ...kept,
          description: "The server did not answer in time.",
          closeButton: true,
          action: { label: "Retry", onClick },
        }),
        toast("Conversation archived", {
          ...kept,
          position: "bottom-left",
          action: { label: "Undo", onClick },
        }),
        toast.custom(
          () => (
            <div className="in-data-one-line:flex in-data-one-line:h-8.5 in-data-one-line:items-center rounded-lg bg-popover px-3 py-2 text-ui shadow-overlay">
              A newer version is ready
              <p className="in-data-one-line:sr-only text-muted-foreground">
                It was published while this page was open.
              </p>
            </div>
          ),
          { ...kept, position: "bottom-center" },
        ),
      ];
      return () => {
        for (const id of ids) toast.dismiss(id);
      };
    }, []);
    return (
      <>
        <form className="flex gap-2">
          <Input aria-label="Title" autoFocus defaultValue="Release notes" />
          <Button type="button">Save title</Button>
        </form>
        <Toaster {...args} />
      </>
    );
  },
};

/**
 * Every kind of toast at once, shown on load and kept until the story leaves,
 * on a `Toaster` of the story's own. Expanded and with room for all of them:
 * sonner shows three by default and hides the content of those behind. The
 * toasts take three corners, so all of them fit a desktop window.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: { position: "top-right", expand: true, visibleToasts: 14 },
  render: function Render(args) {
    useEffect(() => {
      const kept = {
        toasterId: "matrix",
        duration: Number.POSITIVE_INFINITY,
      } as const;
      const right = { ...kept, position: "bottom-right" } as const;
      const left = { ...kept, position: "bottom-left" } as const;
      const onClick = () => {};
      const ids = [
        toast("Saved", kept),
        toast.success("Published", kept),
        toast.info("Synced", kept),
        toast.warning("Unsaved draft", kept),
        toast.error("Upload failed", kept),
        toast.loading("Uploading…", kept),
        toast("Conversation archived", {
          ...right,
          action: { label: "Undo", onClick },
        }),
        toast("Draft discarded", {
          ...right,
          description: "Its text stays in the history for a day.",
          cancel: { label: "Dismiss", onClick },
        }),
        toast("Link copied", { ...right, closeButton: true }),
        toast.success("Backup complete", { ...left, richColors: true }),
        toast.info("Sync paused", { ...left, richColors: true }),
        toast.warning("Storage almost full", { ...left, richColors: true }),
        toast.error("Build failed", { ...left, richColors: true }),
        toast("Reconnected", { ...left, invert: true }),
      ];
      return () => {
        for (const id of ids) toast.dismiss(id);
      };
    }, []);
    return <Toaster {...args} id="matrix" />;
  },
};
