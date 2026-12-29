import {
  ENCODING_SAMPLES,
  reportCopy,
  SAMPLE_PNG,
  SILENT_SOURCE,
  syntheticBytes,
  syntheticSource,
  UNREADABLE_SOURCE,
} from "@orz/fixtures/hex.ts";
import { Button } from "@orz/ui/components/button";
import { Input } from "@orz/ui/components/input";
import {
  bytesSource,
  HEX_ENCODINGS,
  type HexSelection,
  HexView,
  type HexViewHandle,
} from "@orz/ui-hex";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useMemo, useRef, useState } from "react";
import { expect, fireEvent, fn, waitFor, within } from "storybook/test";
import { argsUpdater } from "./args.ts";
import { withHeight } from "./decorators.tsx";

const PNG = bytesSource(SAMPLE_PNG);
const EMPTY = new Uint8Array(0);

// 00 is a zero byte, 0A and 0D are controls, FE and FF no ASCII character.
const KINDS = bytesSource(
  Uint8Array.of(
    ...[0x00, 0x0a, 0x41, 0xff],
    ...[0x00, 0x42, 0x0d, 0x43],
    ...[0xfe, 0x44, 0x00, 0x45],
  ),
);
const ONE_ROW = bytesSource(Uint8Array.of(0x0a, 0x4f, 0x4b, 0x00));
const SHORT_ROW = bytesSource(Uint8Array.of(0x4f, 0x4b, 0x0a, 0x00, 0x4f));
// Two three-byte characters in rows of four: one within its row, one whose first byte ends a row.
const WIDE_GLYPHS = bytesSource(new TextEncoder().encode("a世ABC界DE"));

const PLAYGROUND = `import { bytesSource, HexView } from "@orz/ui-hex";

const source = bytesSource(bytes);

<HexView source={source} rows={16} />`;

const ENCODINGS = `const [encoding, setEncoding] = useState<HexEncoding>("utf-8");

<HexView source={source} encoding={encoding} onEncodingChange={setEncoding} />`;

const CONTROLLED_SELECTION = `const [selection, setSelection] = useState<HexSelection | null>({ anchor: 0x10, focus: 0x1f, pane: "hex" });

<HexView source={source} selection={selection} onSelectionChange={setSelection} />`;

const SCROLL_TO_OFFSET = `const view = useRef<HexViewHandle>(null);

function go(offset: number) {
  setSelection({ anchor: offset, focus: offset, pane: "hex" });
  view.current?.scrollToOffset(offset, "center");
  view.current?.focus();
}

<HexView ref={view} source={source} selection={selection} onSelectionChange={setSelection} />`;

const FITS_WIDTH = `<HexView source={source} columns="auto" resizable />`;

const meta = {
  title: "ui-hex/HexView",
  component: HexView,
  args: {
    source: PNG,
    rows: 16,
    columns: 16,
    groupSize: 8,
    baseAddress: 0,
    showAddresses: true,
    showColumnLabels: true,
    showText: true,
    showStatusBar: true,
    uppercase: true,
    fadeZeroBytes: true,
    controlCodes: "abbreviations",
    encoding: "ascii",
    showEncodingPicker: true,
    onCopy: reportCopy,
  },
  argTypes: {
    source: { control: false },
    controlCodes: {
      control: "inline-radio",
      options: ["abbreviations", "dots"],
    },
    encoding: {
      control: "select",
      options: HEX_ENCODINGS.map((info) => info.id),
    },
    selection: { control: "object" },
  },
  render: function Render(args, context) {
    // The encoding arg makes the view controlled, so the picker has to write
    // back into the args or it could never change anything.
    const updateArgs = argsUpdater(context);
    return (
      <HexView
        {...args}
        onEncodingChange={(encoding) => updateArgs({ encoding })}
      />
    );
  },
} satisfies Meta<typeof HexView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  parameters: { docs: { source: { code: PLAYGROUND, language: "tsx" } } },
};

/** An encoding with no sample of its own shows the UTF-8 one, misread. */
export const Encodings: Story = {
  args: { encoding: "utf-8", rows: 6, "aria-label": "Encoding samples" },
  parameters: { docs: { source: { code: ENCODINGS, language: "tsx" } } },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    const source = useMemo(
      () =>
        bytesSource(
          ENCODING_SAMPLES[args.encoding ?? "utf-8"] ??
            ENCODING_SAMPLES["utf-8"] ??
            EMPTY,
        ),
      [args.encoding],
    );
    return (
      <HexView
        {...args}
        source={source}
        onEncodingChange={(encoding) => updateArgs({ encoding })}
      />
    );
  },
};

/** Edit `selection` in Controls to move it; the Actions panel logs each change. */
export const ControlledSelection: Story = {
  args: {
    rows: 12,
    selection: { anchor: 0x10, focus: 0x1f, pane: "hex" },
    onSelectionChange: fn(),
  },
  parameters: {
    docs: { source: { code: CONTROLLED_SELECTION, language: "tsx" } },
  },
  render: function Render(args, context) {
    // The selection changes on every pointer move while dragging: a late
    // write-back into the args would reset the drag, so state holds it.
    const updateArgs = argsUpdater(context);
    const [selection, setSelection] = useState(args.selection);
    useEffect(() => setSelection(args.selection), [args.selection]);
    return (
      <HexView
        {...args}
        onEncodingChange={(encoding) => updateArgs({ encoding })}
        selection={selection}
        onSelectionChange={(next) => {
          setSelection(next);
          args.onSelectionChange?.(next);
        }}
      />
    );
  },
};

export const ScrollToOffset: Story = {
  args: { rows: 12 },
  parameters: {
    docs: { source: { code: SCROLL_TO_OFFSET, language: "tsx" } },
  },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    const view = useRef<HexViewHandle>(null);
    const [selection, setSelection] = useState<HexSelection | null>({
      anchor: 0x10,
      focus: 0x1f,
      pane: "hex",
    });
    const [target, setTarget] = useState("0x400");
    const go = () => {
      const offset = Number(target);
      if (
        !Number.isInteger(offset) ||
        offset < 0 ||
        offset >= SAMPLE_PNG.length
      )
        return;
      setSelection({ anchor: offset, focus: offset, pane: "hex" });
      view.current?.scrollToOffset(offset, "center");
      view.current?.focus();
    };
    return (
      <div className="grid gap-3">
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            go();
          }}
        >
          <Input
            className="w-40"
            aria-label="Offset"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={target}
            onChange={(event) => setTarget(event.target.value)}
          />
          <Button type="submit" variant="outline">
            Go to offset
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setSelection(null)}
          >
            Clear
          </Button>
        </form>
        <HexView
          {...args}
          ref={view}
          onEncodingChange={(encoding) => updateArgs({ encoding })}
          selection={selection}
          onSelectionChange={setSelection}
        />
      </div>
    );
  },
};

// Drag the corner: the columns follow the width, 16, 8 or 4 at a time.
export const FitsWidth: Story = {
  args: { columns: "auto", resizable: true },
  parameters: { docs: { source: { code: FITS_WIDTH, language: "tsx" } } },
};

export const LargeInMemory: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [withHeight(420)],
  render: function Render() {
    // 64 MiB at 16 columns is past the 1:1 spacer cap, so this scrolls scaled.
    const source = useMemo(() => bytesSource(syntheticBytes(64 * 2 ** 20)), []);
    return <HexView source={source} aria-label="64 MiB in memory" />;
  },
};

export const PagedSource: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [withHeight(420)],
  render: function Render() {
    const source = useMemo(
      () => syntheticSource({ size: 2 ** 32, latencyMs: 80 }),
      [],
    );
    return <HexView source={source} aria-label="4 GiB paged" />;
  },
};

export const ReadErrors: Story = {
  tags: ["edge", "!autodocs"],
  args: { rows: 8, onReadError: fn() },
  render: function Render(args, context) {
    const view = useRef<HexViewHandle>(null);
    // The view reads 64 KiB pages: the second one fails, and the view opens on
    // the boundary so both sides show.
    const source = useMemo(
      () => syntheticSource({ size: 4 * 65536, latencyMs: 120, failPage: 1 }),
      [],
    );
    const updateArgs = argsUpdater(context);
    useEffect(() => view.current?.scrollToOffset(0xffc0, "start"), []);
    return (
      <HexView
        {...args}
        ref={view}
        source={source}
        onEncodingChange={(encoding) => updateArgs({ encoding })}
      />
    );
  },
};

/**
 * In a grid whose column is `auto`, straight in it and in a box of the app's: as wide as the columns
 * where there is room for them, and no wider than the grid where there is not.
 */
export const InAnAutoColumn: Story = {
  tags: ["edge", "!autodocs"],
  args: { rows: 2 },
  render: (args) => (
    <div className="flex flex-col items-start gap-4">
      {(["w-80", "w-[50rem]"] as const).map((width) =>
        ([16, "auto"] as const).map((columns) => (
          <div key={`${width} ${columns}`} className={`grid gap-2 ${width}`}>
            <HexView {...args} columns={columns} />
            <div>
              <HexView {...args} columns={columns} />
            </div>
          </div>
        )),
      )}
    </div>
  ),
  play: async ({ canvas }) => {
    const views = await canvas.findAllByRole("application");
    const width = (el: Element | null | undefined) =>
      el?.getBoundingClientRect().width ?? 0;
    // A fitted view's columns change once it has been measured.
    await waitFor(() => {
      const [narrow, wide] = [views.slice(0, 4), views.slice(4)];
      for (const view of narrow) expect(width(view)).toBe(320);
      for (const view of wide) {
        expect(width(view)).toBeLessThan(800);
        expect(width(view)).toBeGreaterThan(
          width(view.querySelector(".orz-hex-row:not(.orz-hex-header)")),
        );
      }
    });
  },
};

/**
 * Each thing a view draws, once, in rows of four bytes: a range in either pane, glyphs of several
 * bytes, bytes on their way and bytes that failed, each handle, no frame, and each part left out.
 * The play opens the last view's encoding menu on a name that finds one row by its alias, then
 * rests a pointer on an unselected zero byte and on a glyph with one of its bytes selected.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  // Without the meta's encoding each view keeps one of its own.
  args: { rows: 1, columns: 4, groupSize: 2, encoding: undefined },
  render: (args) => (
    <div className="flex flex-wrap items-start gap-4">
      <HexView
        {...args}
        aria-label="Hex selection"
        source={KINDS}
        rows={3}
        defaultSelection={{ anchor: 1, focus: 9, pane: "hex" }}
      />
      <HexView
        {...args}
        aria-label="Glyphs"
        source={WIDE_GLYPHS}
        rows={3}
        defaultEncoding="utf-8"
        defaultSelection={{ anchor: 1, focus: 1, pane: "text" }}
      />
      <HexView
        {...args}
        aria-label="Text selection"
        source={ONE_ROW}
        defaultSelection={{ anchor: 1, focus: 2, pane: "text" }}
      />
      <HexView
        {...args}
        aria-label="Short last row"
        source={SHORT_ROW}
        rows={2}
        showAddresses={false}
        showEncodingPicker={false}
      />
      <HexView {...args} aria-label="Loading" source={SILENT_SOURCE} />
      <HexView
        {...args}
        aria-label="Hex pane alone"
        source={ONE_ROW}
        showColumnLabels={false}
        showText={false}
        showStatusBar={false}
      />
      <HexView
        {...args}
        aria-label="Fitted columns, both handles"
        source={ONE_ROW}
        columns="auto"
        maxColumns={4}
        resizable
      />
      <HexView
        {...args}
        aria-label="Horizontal handle"
        source={ONE_ROW}
        resizable="horizontal"
      />
      <HexView
        {...args}
        aria-label="Vertical handle"
        source={ONE_ROW}
        resizable="vertical"
      />
      <div className="h-28 w-80">
        <HexView
          {...args}
          aria-label="No frame"
          source={ONE_ROW}
          rows={undefined}
          frame={false}
        />
      </div>
      <div className="w-80">
        <HexView
          {...args}
          aria-label="No frame, fitted columns"
          source={ONE_ROW}
          columns="auto"
          maxColumns={4}
          frame={false}
        />
      </div>
      <HexView {...args} aria-label="Failed" source={UNREADABLE_SOURCE} />
    </div>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const view = (name: string) => canvas.getByRole("application", { name });
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      within(view("Failed")).getByRole("button", {
        name: "Text encoding: ASCII",
      }),
    );
    await userEvent.type(
      await body.findByRole("combobox", { name: "Filter encodings" }),
      "sjis",
    );
    // The count comes once the typing has rested; the menu changes no more after it.
    await body.findByText("1 result");
    // Last, and as a bare event: a pointer that moves away takes its hover along.
    for (const [name, offset] of [
      ["Hex selection", 0],
      ["Glyphs", 2],
    ] as const) {
      const cell = view(name).querySelector(`[data-offset="${offset}"]`);
      if (cell) await fireEvent.pointerMove(cell);
      // Drawn a beat after the move, as React holds back what a moving pointer changes.
      await waitFor(() => expect(cell).toHaveAttribute("data-hover"));
    }
  },
};
