import {
  ColorPicker,
  ColorPickerPopover as ColorPickerPopoverView,
} from "@orz/ui/components/color-picker";
import { Frame } from "@orz/ui/components/frame";
import { Input } from "@orz/ui/components/input";
import { Label } from "@orz/ui/components/label";
import { List, ListItem } from "@orz/ui/components/list";
import { Slider } from "@orz/ui/components/slider";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import { fn } from "storybook/test";

/** todou's status and label presets. */
const PRESETS = [
  "#6b7280",
  "#ef4444",
  "#f97316",
  "#f59e0b",
  "#eab308",
  "#22c55e",
  "#10b981",
  "#14b8a6",
  "#0ea5e9",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
];

// Per story rather than on the meta: the popover stories bring their own.
const panel: Decorator = (Story) => (
  <Frame className="w-fit p-2">
    <Story />
  </Frame>
);

const meta = {
  title: "ui/ColorPicker",
  parameters: { guidelines: "/guidelines/patterns/choosing-a-control/" },
  component: ColorPicker,
  args: {
    value: "oklch(0.623 0.214 259.815)",
    onValueChange: fn(),
    onValueCommit: fn(),
  },
  // The value lives in state, not in the args: a late `updateArgs` would
  // hand the picker a stale value mid-drag and reset it. The effect still
  // lets the `value` control drive it.
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    useEffect(() => setValue(args.value), [args.value]);
    return (
      <ColorPicker
        {...args}
        value={value}
        onValueChange={(next) => {
          setValue(next);
          args.onValueChange?.(next);
        }}
      />
    );
  },
} satisfies Meta<typeof ColorPicker>;

export default meta;
type Story = StoryObj<typeof meta>;

/** An oklch theme token against a white background. */
export const Playground: Story = {
  args: { contrastWith: "oklch(1 0 0)" },
  decorators: [panel],
};

const SURFACES = ["oklch", "absolute", "hsv"] as const;

/** The three surfaces side by side on one value; `gamut` bounds the oklch one. */
export const Surfaces: Story = {
  args: { value: "oklch(0.7 0.1 25)", gamut: "srgb" },
  argTypes: { gamut: { control: "inline-radio", options: ["srgb", "p3"] } },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    useEffect(() => setValue(args.value), [args.value]);
    return (
      <div className="flex flex-wrap gap-3">
        {SURFACES.map((s) => (
          <ColorPicker
            key={s}
            {...args}
            value={value}
            onValueChange={(next) => {
              setValue(next);
              args.onValueChange?.(next);
            }}
            surfaces={[s]}
          />
        ))}
      </div>
    );
  },
};

/** Every surface at four hues, for checking the painting. */
export const SurfacesByHue: Story = {
  tags: ["edge", "!autodocs"],
  args: { gamut: "srgb" },
  argTypes: { gamut: { control: "inline-radio", options: ["srgb", "p3"] } },
  decorators: [panel],
  render: (args) => (
    <div className="grid gap-3">
      {[25, 110, 145, 265].map((hue) => (
        <div key={hue} className="flex flex-wrap gap-3">
          {SURFACES.map((s) => (
            <ColorPicker
              key={s}
              {...args}
              value={`oklch(0.7 0.1 ${hue})`}
              surfaces={[s]}
            />
          ))}
        </div>
      ))}
    </div>
  ),
};

/** A consumer's own control in `extra`, under the swatches. */
export const Extra: Story = {
  args: { value: "oklch(0.7 0.15 300)" },
  decorators: [panel],
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    useEffect(() => setValue(args.value), [args.value]);
    const [blur, setBlur] = useState(8);
    return (
      <ColorPicker
        {...args}
        value={value}
        onValueChange={(next) => {
          setValue(next);
          args.onValueChange?.(next);
        }}
        extra={
          <div className="flex items-center gap-2">
            <Label id="color-picker-blur">Blur</Label>
            <Slider
              aria-labelledby="color-picker-blur"
              min={0}
              max={32}
              value={[blur]}
              onValueChange={([next]) => setBlur(next ?? 0)}
              className="flex-1"
            />
            <span className="w-8 text-right font-mono">{blur}px</span>
          </div>
        }
      />
    );
  },
};

/** A todou label colour: hex out, no alpha, the presets as swatches. */
export const Hex: Story = {
  args: { value: "#3b82f6", format: "hex", alpha: false, swatches: PRESETS },
  decorators: [panel],
};

/** A dark theme's border token; the hue survives dragging chroma to 0 and back. */
export const Translucent: Story = {
  args: { value: "oklch(1 0 0 / 10%)" },
  decorators: [panel],
};

/** The panel in a popover, behind the default trigger, which shows the value. */
export const ColorPickerPopover: Story = {
  args: { value: "#3b82f6", format: "hex", alpha: false, swatches: PRESETS },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    useEffect(() => setValue(args.value), [args.value]);
    return (
      <ColorPickerPopoverView
        {...args}
        value={value}
        onValueChange={(next) => {
          setValue(next);
          args.onValueChange?.(next);
        }}
      />
    );
  },
};

/**
 * The default trigger's sizes, a Button's, beside an Input: the default is as tall as the field,
 * and on touch each of them is.
 */
export const PopoverSizes: Story = {
  args: { value: "#3b82f6", format: "hex", alpha: false, swatches: PRESETS },
  render: (args) => (
    <div className="flex flex-wrap items-center gap-2">
      <Input aria-label="Name" defaultValue="bug" className="w-32" />
      {(["xs", "sm", "default", "lg"] as const).map((size) => (
        <ColorPickerPopoverView
          {...args}
          key={size}
          size={size}
          aria-label={`Colour, ${size}`}
        />
      ))}
    </div>
  ),
};

/** A round trigger of the consumer's own, which closes the popover on commit. */
export const CustomTrigger: Story = {
  args: {
    value: "#22c55e",
    format: "hex",
    alpha: false,
    swatches: PRESETS,
    surfaces: ["hsv"],
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    useEffect(() => setValue(args.value), [args.value]);
    const [open, setOpen] = useState(false);
    return (
      <ColorPickerPopoverView
        {...args}
        value={value}
        onValueChange={(next) => {
          setValue(next);
          args.onValueChange?.(next);
        }}
        open={open}
        onOpenChange={setOpen}
        // Closes on a pick, as todou's status colour does.
        onValueCommit={(next) => {
          args.onValueCommit?.(next);
          setOpen(false);
        }}
        aria-label="Status colour"
      >
        <button
          type="button"
          className="size-7 rounded-full border border-black/15"
          style={{ backgroundColor: value }}
        />
      </ColorPickerPopoverView>
    );
  },
};

const TOKENS = [
  ["primary", "oklch(0.488 0.243 264.376)", "primary-foreground"],
  ["primary-foreground", "oklch(0.97 0.014 254.604)", "primary"],
  ["destructive", "oklch(0.577 0.245 27.325)", "background"],
  ["border", "oklch(1 0 0 / 10%)", "background"],
  ["background", "oklch(0.145 0 0)", "foreground"],
  ["foreground", "oklch(0.985 0 0)", "background"],
] as const;

/**
 * A theme editor's rows: oklch tokens, each against the token it is read on, with a reset to the
 * token's original value and one chroma lock shared by every row.
 */
export const TokenList: Story = {
  // No args on purpose: the snippet then shows the story as written, with the
  // shared lock wired through every row.
  render: function Render() {
    const [values, setValues] = useState<Record<string, string>>(() =>
      Object.fromEntries(TOKENS.map(([name, value]) => [name, value])),
    );
    // One lock for every row, as a theme editor would keep it.
    const [locked, setLocked] = useState(false);
    return (
      <List variant="collection" className="w-96">
        <ul>
          {TOKENS.map(([name, original, pair]) => (
            <ListItem key={name} asChild>
              <li className="flex items-center gap-2 px-2.5 py-1.5">
                <span className="flex-1">{name}</span>
                <ColorPickerPopoverView
                  value={values[name]}
                  onValueChange={(v) =>
                    setValues((all) => ({ ...all, [name]: v }))
                  }
                  format="oklch"
                  align="end"
                  size="sm"
                  contrastWith={values[pair]}
                  contrastLabel={pair}
                  resetValue={original}
                  chromaLock={locked}
                  onChromaLockChange={setLocked}
                  swatches={[
                    { label: "This theme", colors: Object.values(values) },
                  ]}
                  aria-label={`Edit ${name}`}
                />
              </li>
            </ListItem>
          ))}
        </ul>
      </List>
    );
  },
};

/**
 * A panel for each state it draws: oklch inside sRGB with its swatch pressed, a reset to go back
 * to and the chroma lock on; a P3 colour pinned at the sRGB edge, its map button shown; a colour
 * outside P3 on the absolute surface, in hex; the HSV surface alone, in hsl without alpha, at its
 * reset value; text that is no colour, in rgb, with two groups of swatches; and a disabled panel.
 * Across them the contrast chip passes, passes for large text and fails. A panel's own controls
 * carry the same names in each, so a computed-style probe (`scripts/style-probe.ts`) pairs them
 * by their order, which a change to the looks leaves as it is.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [panel],
  render: (args) => (
    <div className="flex flex-wrap items-start gap-4">
      <ColorPicker
        {...args}
        value="oklch(0.5 0.15 260)"
        gamut="p3"
        contrastWith="#ffffff"
        resetValue="#3b82f6"
        defaultChromaLock
        swatches={["oklch(0.5 0.15 260)", ...PRESETS.slice(0, 9)]}
      />
      <ColorPicker
        {...args}
        value="oklch(0.6 0.24 145)"
        contrastWith="#ffffff"
      />
      <ColorPicker
        {...args}
        value="oklch(0.7 0.37 145)"
        format="hex"
        defaultSurface="absolute"
        contrastWith="#ffffff"
      />
      <ColorPicker
        {...args}
        value="#ef4444"
        resetValue="#ef4444"
        format="hsl"
        alpha={false}
        surfaces={["hsv"]}
      />
      <ColorPicker
        {...args}
        value="not a colour"
        format="rgb"
        contrastWith={TOKENS[0][1]}
        contrastLabel={TOKENS[0][0]}
        swatches={[
          { label: "This theme", colors: TOKENS.map(([, value]) => value) },
          { label: "Presets", colors: PRESETS },
        ]}
      />
      <ColorPicker
        {...args}
        value="oklch(0.7 0.25 145)"
        contrastWith="#000000"
        resetValue="#3b82f6"
        swatches={["oklch(0.7 0.25 145)", "#3b82f6", "#ef4444"]}
        disabled
      />
    </div>
  ),
};

/**
 * The default trigger with a value, with none, and disabled, then one open on its panel, last in
 * the row so the panel covers none of the others.
 */
export const MatrixPopover: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  render: (args) => (
    <div className="flex flex-wrap items-start gap-3">
      <ColorPickerPopoverView
        {...args}
        value="#3b82f6"
        format="hex"
        alpha={false}
        aria-label="Label colour"
      />
      <ColorPickerPopoverView {...args} value="" aria-label="No colour" />
      <ColorPickerPopoverView
        {...args}
        value="oklch(0.7 0.15 145)"
        disabled
        aria-label="Disabled colour"
      />
      <ColorPickerPopoverView
        {...args}
        value="#22c55e"
        format="hex"
        alpha={false}
        swatches={PRESETS}
        defaultOpen
        aria-label="Open colour"
      />
    </div>
  ),
};

/**
 * The matrix on a phone, under a finger: the bars and the gamut line the touch spacing tall, the
 * fields a field's touch height in the text a phone does not zoom, six swatches a row, each with
 * a hit area.
 */
export const MatrixOnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: false },
  },
  parameters: { docs: { story: { inline: false } } },
  decorators: [panel],
  render: Matrix.render,
};
