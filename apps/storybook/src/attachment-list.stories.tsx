import pngDataUrl from "@orz/fixtures/attachment/gradient.png?inline";
import { dataUrlBytes, file, servedApart } from "@orz/fixtures/files.ts";
import { ENCODED_EML_BYTES } from "@orz/fixtures/mail.ts";
import { ATTACHMENT_RENDERERS } from "@orz/fixtures/renderers.ts";
import { Button } from "@orz/ui/components/button";
import { ConfirmDialog } from "@orz/ui/components/confirm-dialog";
import { TextLink } from "@orz/ui/components/text-link";
import { ToolbarButton, ToolbarLabel } from "@orz/ui/components/toolbar";
import {
  type AttachmentItem,
  AttachmentList,
} from "@orz/ui-content/attachment";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { DownloadIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { argsUpdater } from "./args.ts";
import { withRenderers, withViewer, withWidth } from "./decorators.tsx";

const LISTED: AttachmentItem[] = [
  "gradient.png",
  "demo.html",
  "paper.pdf",
  "clip.webm",
  "tone.ogg",
  "guide.md",
  "fetch-task.ts",
  "bundle.zip",
].map((name, i) => ({
  ...file(name),
  key: name,
  createdAt: `2026-09-01T0${i}:15:00Z`,
}));

// Nine: one past the frame's fold, which a card never makes.
const CARDED: AttachmentItem[] = [
  ...LISTED,
  {
    ...file("series.patch"),
    key: "series.patch",
    createdAt: "2026-09-01T09:15:00Z",
  },
];

// Served as an app with a route per use serves them: an 8bit message, and a picture.
const APART: AttachmentItem[] = [
  {
    ...servedApart(
      "letter.eml",
      "message/rfc822",
      ENCODED_EML_BYTES,
      "text/plain;charset=iso-8859-1",
    ),
    key: "letter.eml",
  },
  {
    ...servedApart("gradient.png", "image/png", dataUrlBytes(pngDataUrl)),
    key: "gradient.png",
  },
];

const ACTIONS_SNIPPET = `import { AttachmentList } from "@orz/ui-content/attachment";

// After each row's download link: the app's own controls, a delete button here.
<AttachmentList
  items={files}
  actions={(item) => (
    <Button variant="ghost" size="icon-xs" aria-label={\`delete \${item.name}\`} onClick={() => remove(item)}>
      <Trash2Icon />
    </Button>
  )}
/>`;

/** A file list, newest first. A row click opens the viewer; a modifier click is the browser's. */
const meta = {
  title: "ui-content/AttachmentList",
  component: AttachmentList,
  parameters: { guidelines: "/guidelines/patterns/actions-and-buttons/" },
  args: { items: LISTED },
  decorators: [
    withWidth("max-w-xl"),
    withViewer({}),
    withRenderers(...ATTACHMENT_RENDERERS),
  ],
} satisfies Meta<typeof AttachmentList>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Eight files: the newest five show, and the rest fold behind a toggle. */
export const Playground: Story = {};

/** Few enough files that none fold away. */
export const NoFold: Story = {
  args: { items: LISTED.slice(0, 4), title: "Files" },
};

/** `actions` draws the app's own controls at the end of each row, after the download link. */
export const Actions: Story = {
  args: {
    items: LISTED.slice(0, 4),
    actions: (item) => (
      <Button
        variant="ghost"
        size="icon-xs"
        className="mr-1.5"
        aria-label={`delete ${item.name}`}
      >
        <Trash2Icon />
      </Button>
    ),
  },
  parameters: {
    docs: { source: { code: ACTIONS_SNIPPET, language: "tsx" } },
  },
};

/** `fold={false}` keeps every row on screen, for a list whose order is the point. */
export const Unfolded: Story = {
  args: {
    items: [
      ...LISTED,
      ...["series.patch", "pause.diff"].map((name) => ({
        ...file(name),
        key: name,
      })),
    ],
    fold: false,
  },
};

/** `thumbnails` draws the images under the rows; the viewer still pages in the list's order. */
export const Thumbnails: Story = {
  args: {
    items: [
      "series.patch",
      "gradient.png",
      "guide.md",
      "sprite.png",
      "logo.svg",
    ].map((name) => ({ ...file(name), key: name })),
    thumbnails: true,
  },
};

/**
 * Each file at an address per use: a thumbnail and the viewer show it from its `url`, each Download
 * saves it from its `downloadUrl`, and the message's preview reads its bytes from its `rawUrl`,
 * which keeps its 8bit body in its own charset.
 */
export const AddressPerUse: Story = {
  args: { items: APART, thumbnails: true, title: "Files" },
};

const SELECTABLE_SNIPPET = `import { ConfirmDialog } from "@orz/ui/components/confirm-dialog";
import { ToolbarButton } from "@orz/ui/components/toolbar";
import { AttachmentList } from "@orz/ui-content/attachment";

const [deleting, setDeleting] = useState<AttachmentItem[]>([]);

<AttachmentList
  items={files}
  selectable
  // In the header while any file is selected: what the app does with them.
  selectionActions={(chosen) => (
    <ToolbarButton aria-label="Delete" onClick={() => setDeleting(chosen)}>
      <Trash2Icon />
    </ToolbarButton>
  )}
/>
<ConfirmDialog
  open={deleting.length > 0}
  onOpenChange={(open) => !open && setDeleting([])}
  title={\`Delete \${deleting.length} files?\`}
  destructive
  confirmLabel="Delete"
  onConfirm={() => {
    remove(deleting);
    setDeleting([]);
  }}
/>`;

/**
 * `selectable`: hover a row and its icon gives way to a checkbox. Shift-click selects a range,
 * a drag down the boxes selects every row it crosses, and the box in the header selects them all.
 * A selected row carries a bar down its leading edge, as a `List`'s picked row does; the header
 * counts them and holds `selectionActions`, here a delete that asks first.
 */
export const Selectable: Story = {
  args: {
    items: LISTED.slice(0, 6),
    selectable: true,
    selected: ["demo.html", "paper.pdf"],
  },
  parameters: {
    docs: { source: { code: SELECTABLE_SNIPPET, language: "tsx" } },
  },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    const [items, setItems] = useState(args.items);
    const [deleting, setDeleting] = useState<AttachmentItem[]>([]);
    // Kept apart from `deleting` so the dialog keeps its wording while it fades out.
    const [confirming, setConfirming] = useState(false);
    return (
      <>
        <AttachmentList
          {...args}
          items={items}
          onSelectedChange={(selected) => updateArgs({ selected })}
          selectionActions={(chosen) => (
            <ToolbarButton
              aria-label="Delete"
              onClick={() => {
                setDeleting(chosen);
                setConfirming(true);
              }}
            >
              <Trash2Icon />
            </ToolbarButton>
          )}
        />
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title={
            deleting.length === 1
              ? `Delete ${deleting[0]?.name}?`
              : `Delete ${deleting.length} files?`
          }
          description="They leave the list for good."
          destructive
          confirmLabel="Delete"
          onConfirm={() => {
            setItems((was) => was.filter((item) => !deleting.includes(item)));
            setConfirming(false);
          }}
        />
      </>
    );
  },
};

const LIST_ACTIONS_SNIPPET = `import { ToolbarButton } from "@orz/ui/components/toolbar";
import { AttachmentList } from "@orz/ui-content/attachment";

<AttachmentList
  items={files}
  selectable
  // In the header while no file is selected: what the app does with all of them.
  listActions={(all) => (
    <ToolbarButton size="default" onClick={() => download(all)}>
      <DownloadIcon />
      Download all
    </ToolbarButton>
  )}
  // Once any is, in their place: what it does with those.
  selectionActions={(chosen) => (
    <ToolbarButton size="default" onClick={() => download(chosen)}>
      <DownloadIcon />
      Download
    </ToolbarButton>
  )}
/>`;

/**
 * `listActions` ends the header with the app's actions on every file while none is selected,
 * here a Download all. Selecting a file swaps them for `selectionActions`, which take only the
 * files selected. Without `selectable` they stay for good.
 */
export const ListActions: Story = {
  args: { items: LISTED.slice(0, 6), selectable: true, selected: [] },
  parameters: {
    docs: { source: { code: LIST_ACTIONS_SNIPPET, language: "tsx" } },
  },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    return (
      <AttachmentList
        {...args}
        onSelectedChange={(selected) => updateArgs({ selected })}
        listActions={() => (
          <ToolbarButton size="default">
            <DownloadIcon />
            Download all
          </ToolbarButton>
        )}
        selectionActions={() => (
          <ToolbarButton size="default">
            <DownloadIcon />
            Download
          </ToolbarButton>
        )}
      />
    );
  },
};

/**
 * `variant="card"` stands the list on the page's ground as a card, closed to its header, which
 * names the files in one line. The whole header but `listActions` opens it, onto every file.
 */
export const Card: Story = {
  args: { items: CARDED, variant: "card", open: false },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    return (
      <AttachmentList
        {...args}
        onOpenChange={(open) => updateArgs({ open })}
        listActions={() => (
          <ToolbarButton>
            <DownloadIcon />
            <ToolbarLabel>Download all</ToolbarLabel>
          </ToolbarButton>
        )}
      />
    );
  },
};

/**
 * Open, a `selectable` card selects as a frame does: its paperclip selects every file, and the
 * header turns to the selection's actions. Closing it clears the selection.
 */
export const CardSelectable: Story = {
  args: {
    items: LISTED.slice(0, 4),
    variant: "card",
    open: true,
    selectable: true,
    selected: [],
  },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    return (
      <AttachmentList
        {...args}
        onOpenChange={(open) => updateArgs({ open })}
        onSelectedChange={(selected) => updateArgs({ selected })}
        listActions={() => (
          <ToolbarButton>
            <DownloadIcon />
            <ToolbarLabel>Download all</ToolbarLabel>
          </ToolbarButton>
        )}
        selectionActions={() => (
          <>
            <ToolbarButton>
              <DownloadIcon />
              <ToolbarLabel>Download</ToolbarLabel>
            </ToolbarButton>
            <ToolbarButton aria-label="Delete">
              <Trash2Icon />
            </ToolbarButton>
          </>
        )}
      />
    );
  },
};

/**
 * A link to the card's `id` opens it: on the page's first frame, when the address changes to it,
 * and when it is followed again after the reader closed the card.
 */
export const CardLinkedTo: Story = {
  args: { items: CARDED, variant: "card", id: "attachments", open: false },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    return (
      <div className="flex flex-col items-start gap-3">
        <TextLink href="#attachments">All {args.items.length} ↓</TextLink>
        <AttachmentList
          {...args}
          onOpenChange={(open) => updateArgs({ open })}
        />
      </div>
    );
  },
};
