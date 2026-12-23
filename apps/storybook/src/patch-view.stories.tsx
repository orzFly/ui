import { file, PATCHES, PLAIN_DIFF } from "@orz/fixtures/files.ts";
import seriesText from "@orz/fixtures/patch/series.patch?raw";
import { Button } from "@orz/ui/components/button";
import {
  codeContent,
  LARGE_DIFF_LINES,
  PatchCounts as PatchCountsView,
  PatchView,
  patchContent,
} from "@orz/ui-code";
import { useAttachmentViewer } from "@orz/ui-content/attachment";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fireEvent, within } from "storybook/test";
import { withRenderers, withViewer, withWidth } from "./decorators.tsx";
import { drawn } from "./drawn.ts";

const LOCK_LINES = Array.from(
  { length: LARGE_DIFF_LINES + 1 },
  (_, i) => `+  "node_modules/pkg-${i}": { "version": "1.0.${i}" },`,
).join("\n");

const LARGE_PATCH = `diff --git a/package.json b/package.json
index 1111111..2222222 100644
--- a/package.json
+++ b/package.json
@@ -1,3 +1,3 @@
 {
-  "version": "1.0.0"
+  "version": "1.1.0"
 }
diff --git a/package-lock.json b/package-lock.json
new file mode 100644
index 0000000..3333333
--- /dev/null
+++ b/package-lock.json
@@ -0,0 +1,${LARGE_DIFF_LINES + 1} @@
${LOCK_LINES}
`;

const VIEWER = `import { codeContent, patchContent } from "@orz/ui-code";
import { ContentRenderers } from "@orz/ui-content";
import { AttachmentViewerProvider, useAttachmentViewer } from "@orz/ui-content/attachment";

const renderers = [patchContent, codeContent];

<ContentRenderers renderers={renderers}>
  <AttachmentViewerProvider>…</AttachmentViewerProvider>
</ContentRenderers>

// below the provider
const viewer = useAttachmentViewer();
viewer?.open([seriesPatch, pauseDiff, notesPatch], 0);`;

/**
 * A unified diff drawn as one diff per file, each commit's subject, author and message above its
 * files. The files menu, Source and Copy are commands of the surface around it: a card or viewer
 * lends a spot in its title bar, and a fence, which has none, gets a frame with a header of its
 * own.
 */
const meta = {
  title: "ui-code/PatchView",
  component: PatchView,
  args: { filename: "series.patch", text: seriesText },
  argTypes: { titleBar: { control: false }, file: { control: false } },
  decorators: [withWidth("max-w-3xl")],
  parameters: { guidelines: "/guidelines/patterns/code-blocks/" },
} satisfies Meta<typeof PatchView>;

export default meta;
type Story = StoryObj<typeof meta>;

const OPENS_IN_VIEWER = `import { codeContent, PatchView, patchContent } from "@orz/ui-code";
import { ContentRenderers } from "@orz/ui-content";
import { AttachmentViewerProvider } from "@orz/ui-content/attachment";

<ContentRenderers renderers={[patchContent, codeContent]}>
  <AttachmentViewerProvider>
    <PatchView filename="series.patch" text={seriesText} />
  </AttachmentViewerProvider>
</ContentRenderers>`;

/**
 * `PatchView` on its own, with no surrounding title bar: it frames itself, named by its tag, with
 * the files menu, Source and Copy. Taller than one and a half times the shared cap, it is cut
 * there, and Show all draws the rest in place; choosing a file from the menu does too, then
 * scrolls to it.
 */
export const Playground: Story = {};

/**
 * Under an attachment viewer the frame has ⤢, and the bar of a long patch opens it in the viewer
 * rather than expanding it on the page. The files menu still lifts the cut in place, to the file
 * chosen.
 */
export const OpensInViewer: Story = {
  decorators: [withViewer(), withRenderers(patchContent, codeContent)],
  parameters: { docs: { source: { code: OPENS_IN_VIEWER, language: "tsx" } } },
};

/** A fence's filename names the frame in place of its tag, with a Download of the patch. */
export const Title: Story = { args: { title: "series.patch" } };

/**
 * The file the patch was read from names the frame, never a tag: the name links to it, its size
 * follows, and Download saves it. ⤢ and the bar open the file itself in the viewer.
 */
export const File: Story = {
  args: { file: file("series.patch") },
  decorators: [withViewer(), withRenderers(patchContent, codeContent)],
};

/** A patch of one file has no files menu; its counts follow the name. */
export const OneFile: Story = {
  args: { filename: "pause.diff", text: PLAIN_DIFF, lang: "diff" },
};

/**
 * A file diff past `LARGE_DIFF_LINES` changed lines, here a generated lockfile, starts folded
 * behind Load diff so it does not bury the files around it. Every file's chevron folds and
 * unfolds it.
 */
export const LargeFileDiff: Story = {
  args: { filename: "bump.patch", text: LARGE_PATCH },
};

/** The files in the attachment viewer, where the diffs scroll within the pane. */
export const Viewer: Story = {
  decorators: [withViewer(), withRenderers(patchContent, codeContent)],
  parameters: { docs: { source: { code: VIEWER, language: "tsx" } } },
  render: function Render() {
    const viewer = useAttachmentViewer();
    return (
      <div className="flex flex-wrap gap-2">
        {PATCHES.map((f, index) => (
          <Button
            key={f.name}
            variant="outline"
            size="sm"
            onClick={() => viewer?.open(PATCHES, index)}
          >
            {f.name}
          </Button>
        ))}
      </div>
    );
  },
};

/** A patch's counts where its diffs are not drawn: a row of a list, a page's header. */
export const PatchCounts: StoryObj<typeof PatchCountsView> = {
  args: { plus: 24, minus: 5 },
  render: (args) => <PatchCountsView {...args} />,
};

const NOTES_DIFF = `diff --git a/NOTES.md b/NOTES.md
index 1111111..2222222 100644
--- a/NOTES.md
+++ b/NOTES.md
@@ -1 +1,2 @@
+# Notes
 Kept by hand.
\\ No newline at end of file
`;

const MATRIX_PATCH = `From 1a2b3c4d5e6f1a2b3c4d5e6f1a2b3c4d5e6f1a2b Mon Sep 17 00:00:00 2001
From: Alice <noreply@example.com>
Date: Mon, 5 Jan 2026 09:30:00 +0000
Subject: [PATCH 1/2] Wait longer before a retry

Half a second gives the proxy time to come back.
---
diff --git a/src/retry.ts b/src/retry.ts
index 1111111..2222222 100644
--- a/src/retry.ts
+++ b/src/retry.ts
@@ -11,3 +11,3 @@
 export async function retry(run: () => Promise<void>) {
-  await wait(250);
+  await wait(500);
 }
@@ -31,2 +31,2 @@
 export const attempts = 3;
-export const limit = 5;
\\ No newline at end of file
+export const limit = 8;
\\ No newline at end of file
${NOTES_DIFF}From 2b3c4d5e6f1a2b3c4d5e6f1a2b3c4d5e6f1a2b3c Mon Sep 17 00:00:00 2001
From: Alice <noreply@example.com>
Date: Tue, 6 Jan 2026 10:00:00 +0000
Subject: [PATCH 2/2] Lock the packages

---
diff --git a/web/package-lock.json b/web/package-lock.json
new file mode 100644
index 0000000..3333333
--- /dev/null
+++ b/web/package-lock.json
@@ -0,0 +1,${LARGE_DIFF_LINES + 1} @@
${"+{}\n".repeat(LARGE_DIFF_LINES + 1)}`;

/**
 * Two commits, one with a message, of three files, the last folded behind Load diff; a patch of
 * one file and a text that is none, in each box; then the first as it stands before pierre draws
 * it, for good: a box that clips keeps it away from the window.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  args: { filename: "matrix.patch", text: MATRIX_PATCH, eager: true },
  render: (args) => (
    <div className="flex flex-col gap-4">
      <PatchView {...args} />
      {(["flow", "pane", "clipped"] as const).map((fit) => (
        <div key={fit} className="flex flex-col gap-4">
          <PatchView
            {...args}
            text={NOTES_DIFF}
            fit={fit}
            collapsible={false}
          />
          <PatchView
            {...args}
            text={`No patch, ${fit}.`}
            invalidNote
            fit={fit}
            collapsible={false}
          />
        </div>
      ))}
      <div className="h-px overflow-clip">
        <div className="pt-2">
          <PatchView {...args} eager={false} collapsible={false} />
        </div>
      </div>
    </div>
  ),
  play: ({ canvasElement }) => drawn(canvasElement, 7),
};

/** The files menu open, one of its rows lit. */
export const MatrixMenu: Story = {
  tags: ["edge", "!autodocs"],
  args: { filename: "matrix.patch", text: MATRIX_PATCH, eager: true },
  parameters: { docs: { story: { inline: false } } },
  play: async ({ canvas, canvasElement }) => {
    fireEvent.pointerDown(
      await canvas.findByRole("button", { name: /^3 files/ }),
    );
    const menu = within(canvasElement.ownerDocument.body);
    const row = await menu.findByRole("menuitem", { name: /retry\.ts/ });
    row.focus();
  },
};

/** The same rows where no box can scroll to a file, so none can be chosen. */
export const MatrixMenuInert: Story = {
  tags: ["edge", "!autodocs"],
  args: { ...MatrixMenu.args, fit: "clipped", collapsible: false },
  parameters: { docs: { story: { inline: false } } },
  play: async ({ canvas, canvasElement }) => {
    fireEvent.pointerDown(
      await canvas.findByRole("button", { name: /^3 files/ }),
    );
    await within(canvasElement.ownerDocument.body).findByRole("menu");
  },
};

/** The same rows as a submenu of the ⋯, on a header too narrow for the menu. */
export const MatrixMenuOverflow: Story = {
  tags: ["edge", "!autodocs"],
  args: { ...MatrixMenu.args },
  decorators: [withWidth("w-32")],
  parameters: { docs: { story: { inline: false } } },
  play: async ({ canvas, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    fireEvent.pointerDown(await canvas.findByRole("button", { name: /^More/ }));
    const files = await body.findByRole("menuitem", { name: /^3 files/ });
    files.focus();
    fireEvent.keyDown(files, { key: "ArrowRight" });
    await body.findByRole("menuitem", { name: /retry\.ts/ });
  },
};
