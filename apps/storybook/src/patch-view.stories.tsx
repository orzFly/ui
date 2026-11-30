import { file, PATCHES, PLAIN_DIFF } from "@orz/fixtures/files.ts";
import seriesText from "@orz/fixtures/patch/series.patch?raw";
import { Button } from "@orz/ui/components/button";
import {
  codeContent,
  LARGE_DIFF_LINES,
  PatchView,
  patchContent,
} from "@orz/ui-code";
import { useAttachmentViewer } from "@orz/ui-content/attachment";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { withRenderers, withViewer, withWidth } from "./decorators.tsx";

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
