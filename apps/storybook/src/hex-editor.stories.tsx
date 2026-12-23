import {
  reportCopy,
  reportPaste,
  SAMPLE_PNG,
  SILENT_SOURCE,
  syntheticSource,
} from "@orz/fixtures/hex.ts";
import { Input } from "@orz/ui/components/input";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@orz/ui/components/segmented-control";
import {
  ToolbarButton,
  ToolbarItem,
  ToolbarItemText,
  ToolbarLabel,
  ToolbarSeparator,
  Toolbar as ToolbarView,
} from "@orz/ui/components/toolbar";
import {
  blobSource,
  bytesSource,
  createHexDocument,
  type HexDocument,
  type HexEditMode,
  HexEditor,
  type HexEditorProps,
  HexInspector,
  type HexSelection,
  useHexDocumentState,
} from "@orz/ui-hex";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Download, Redo2, Undo2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { withHeight } from "./decorators.tsx";

async function download(doc: HexDocument, name: string) {
  const blob = await doc.toBlob("application/octet-stream");
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
  doc.markSaved();
}

const PLAYGROUND = `import { bytesSource, createHexDocument, HexEditor } from "@orz/ui-hex";
import "@orz/ui-hex/styles.css";

const doc = useMemo(() => createHexDocument(bytesSource(bytes)), [bytes]);

<HexEditor document={doc} rows={16} onPaste={(result) => …} onCopy={(result) => …} />`;

const TOOLBAR = `const { size, dirty, canUndo, canRedo } = useHexDocumentState(doc);
const state = dirty ? "Unsaved changes" : "Saved";

<Toolbar aria-label="File" size="sm">
  <ToolbarButton disabled={!canUndo} onClick={() => doc.undo()}>
    <Undo2 />
    <ToolbarLabel>Undo</ToolbarLabel>
  </ToolbarButton>
  <ToolbarButton disabled={!canRedo} onClick={() => doc.redo()}>
    <Redo2 />
    <ToolbarLabel>Redo</ToolbarLabel>
  </ToolbarButton>
  <ToolbarSeparator />
  <SegmentedControl aria-label="Typing mode" value={mode} onValueChange={setMode} disabled={!doc.resizable}>
    <SegmentedControlItem value="overwrite">Overwrite</SegmentedControlItem>
    <SegmentedControlItem value="insert">Insert</SegmentedControlItem>
  </SegmentedControl>
  <ToolbarSeparator />
  <ToolbarButton onClick={async () => { save(await doc.toBlob()); doc.markSaved(); }}>
    <Download />
    <ToolbarLabel>Download</ToolbarLabel>
  </ToolbarButton>
  <ToolbarItem flex keepChars={state.length}>
    <ToolbarItemText>{state} · {size} bytes</ToolbarItemText>
  </ToolbarItem>
</Toolbar>
<HexEditor document={doc} mode={mode} onModeChange={setMode} />`;

const FROM_FILE = `const doc = useMemo(() => createHexDocument(blobSource(file)), [file]);

<HexEditor key={file.name} document={doc} />`;

const LOCKED_SIZE = `const doc = useMemo(() => createHexDocument(bytesSource(bytes), { resizable: false }), [bytes]);

<HexEditor document={doc} />`;

const WITH_INSPECTOR = `const [selection, setSelection] = useState<HexSelection | null>(null);

<HexEditor document={doc} selection={selection} onSelectionChange={setSelection} />
<HexInspector source={doc} selection={selection} />`;

/** Where the caret can stand in three bytes and the cell after them. */
const CARETS: Record<string, HexSelection> = {
  "first digit": { anchor: 1, focus: 1, pane: "hex", nibble: 0 },
  "second digit": { anchor: 1, focus: 1, pane: "hex", nibble: 1 },
  "text pane": { anchor: 1, focus: 1, pane: "text" },
  "after the last byte": { anchor: 3, focus: 3, pane: "hex", nibble: 0 },
};

// `document` is required, yet it cannot be an arg: each story needs its own
// instance, and a copied plain object would fail the editor's brand checks.
// So the stories take every prop but it, and each render supplies one.
type Args = Omit<HexEditorProps, "document">;

// The meta is typed against the component, not `Args`: `Meta<Args>` wants a
// `ComponentType<Args>`, which a component requiring `document` is not. Meta
// args are partial, so `document` is not demanded there.
const meta = {
  title: "ui-hex/HexEditor",
  // The document is made per story, inside its render.
  component: HexEditor,
  args: {
    rows: 16,
    columns: 16,
    groupSize: 8,
    showAddresses: true,
    showColumnLabels: true,
    showText: true,
    showStatusBar: true,
    uppercase: true,
    fadeZeroBytes: true,
    readOnly: false,
    onPaste: reportPaste,
    onCopy: reportCopy,
  },
  argTypes: {
    mode: { control: false },
    defaultMode: { control: false },
    selection: { control: false },
    defaultSelection: { control: false },
  },
} satisfies Meta<typeof HexEditor>;

export default meta;
type Story = StoryObj<Args>;

export const Playground: Story = {
  parameters: { docs: { source: { code: PLAYGROUND, language: "tsx" } } },
  render: function Render(args) {
    const doc = useMemo(() => createHexDocument(bytesSource(SAMPLE_PNG)), []);
    return <HexEditor {...args} document={doc} />;
  },
};

export const Toolbar: Story = {
  parameters: { docs: { source: { code: TOOLBAR, language: "tsx" } } },
  render: function Render(args) {
    const doc = useMemo(() => createHexDocument(bytesSource(SAMPLE_PNG)), []);
    const [mode, setMode] = useState<HexEditMode>("overwrite");
    const { size, dirty, canUndo, canRedo } = useHexDocumentState(doc);
    const state = dirty ? "Unsaved changes" : "Saved";
    return (
      <div className="grid gap-3">
        <ToolbarView aria-label="File" size="sm" className="p-1.5">
          <ToolbarButton disabled={!canUndo} onClick={() => doc.undo()}>
            <Undo2 />
            <ToolbarLabel>Undo</ToolbarLabel>
          </ToolbarButton>
          <ToolbarButton disabled={!canRedo} onClick={() => doc.redo()}>
            <Redo2 />
            <ToolbarLabel>Redo</ToolbarLabel>
          </ToolbarButton>
          <ToolbarSeparator />
          <SegmentedControl
            aria-label="Typing mode"
            value={mode}
            onValueChange={(next) => setMode(next as HexEditMode)}
            disabled={!doc.resizable}
          >
            <SegmentedControlItem value="overwrite">
              Overwrite
            </SegmentedControlItem>
            <SegmentedControlItem value="insert">Insert</SegmentedControlItem>
          </SegmentedControl>
          <ToolbarSeparator />
          <ToolbarButton
            onClick={() =>
              download(doc, "sample.png").catch((error: unknown) =>
                toast.error(`Export failed: ${String(error)}`),
              )
            }
          >
            <Download />
            <ToolbarLabel>Download</ToolbarLabel>
          </ToolbarButton>
          <ToolbarItem
            flex
            keepChars={state.length}
            className="gap-1.5 ps-2 text-muted-foreground text-ui-sm"
          >
            <span
              aria-hidden
              className={`size-2 shrink-0 rounded-full ${dirty ? "bg-destructive" : "bg-muted-foreground/30"}`}
            />
            <ToolbarItemText>
              {state} · {size} bytes
            </ToolbarItemText>
          </ToolbarItem>
        </ToolbarView>
        <HexEditor
          {...args}
          document={doc}
          mode={mode}
          onModeChange={setMode}
        />
      </div>
    );
  },
};

export const FromFile: Story = {
  parameters: { docs: { source: { code: FROM_FILE, language: "tsx" } } },
  render: function Render(args) {
    const [file, setFile] = useState<File | null>(null);
    const doc = useMemo(
      () =>
        createHexDocument(file ? blobSource(file) : bytesSource(SAMPLE_PNG)),
      [file],
    );
    return (
      <div className="grid gap-3">
        <Input
          type="file"
          aria-label="Open a file"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
        <HexEditor
          key={
            file ? `${file.name}:${file.size}:${file.lastModified}` : "sample"
          }
          {...args}
          document={doc}
        />
      </div>
    );
  },
};

export const LockedSize: Story = {
  args: {
    defaultSelection: {
      anchor: SAMPLE_PNG.length - 2,
      focus: SAMPLE_PNG.length - 2,
      pane: "hex",
    },
  },
  parameters: { docs: { source: { code: LOCKED_SIZE, language: "tsx" } } },
  render: function Render(args) {
    const doc = useMemo(
      () =>
        createHexDocument(bytesSource(SAMPLE_PNG.slice()), {
          resizable: false,
        }),
      [],
    );
    return <HexEditor {...args} document={doc} />;
  },
};

export const WithInspector: Story = {
  parameters: { docs: { source: { code: WITH_INSPECTOR, language: "tsx" } } },
  render: function Render(args) {
    const doc = useMemo(() => createHexDocument(bytesSource(SAMPLE_PNG)), []);
    const [selection, setSelection] = useState<HexSelection | null>({
      anchor: 0x10,
      focus: 0x10,
      pane: "hex",
    });
    return (
      <div className="flex flex-wrap items-start gap-6">
        <HexEditor
          {...args}
          document={doc}
          selection={selection}
          onSelectionChange={setSelection}
        />
        <HexInspector className="w-72" source={doc} selection={selection} />
      </div>
    );
  },
};

export const LargePaged: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [withHeight(460)],
  render: function Render(args) {
    const doc = useMemo(
      () =>
        createHexDocument(syntheticSource({ size: 2 ** 32, latencyMs: 80 })),
      [],
    );
    return (
      <HexEditor {...args} document={doc} aria-label="4 GiB paged editor" />
    );
  },
};

/**
 * The caret in each place it can stand, in either typing mode, over one document with a typed 00
 * and a typed 41 around a byte left alone; then a document of a locked size, and an edit among
 * bytes still on their way.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: { rows: 1, columns: 4, groupSize: 2, showEncodingPicker: false },
  render: function Render(args) {
    const { edited, locked, waiting } = useMemo(() => {
      const edited = createHexDocument(
        bytesSource(Uint8Array.of(0x30, 0x42, 0x31)),
      );
      edited.overwrite(0, Uint8Array.of(0x00));
      edited.overwrite(2, Uint8Array.of(0x41));
      const waiting = createHexDocument(SILENT_SOURCE, { resizable: false });
      waiting.overwrite(1, Uint8Array.of(0x41));
      const locked = createHexDocument(
        bytesSource(Uint8Array.of(0x4f, 0x4b, 0x0a, 0x00)),
        { resizable: false },
      );
      return { edited, locked, waiting };
    }, []);
    return (
      <div className="flex flex-wrap items-start gap-4">
        {(["overwrite", "insert"] as const).flatMap((mode) =>
          Object.entries(CARETS).map(([place, selection]) => (
            <HexEditor
              {...args}
              key={`${mode} ${place}`}
              aria-label={`${mode}, ${place}`}
              document={edited}
              defaultMode={mode}
              defaultSelection={selection}
            />
          )),
        )}
        <HexEditor {...args} aria-label="locked size" document={locked} />
        <HexEditor
          {...args}
          aria-label="edited while loading"
          document={waiting}
        />
      </div>
    );
  },
};
