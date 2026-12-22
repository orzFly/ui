import { DropdownMenuCheckboxItem } from "@orz/ui/components/dropdown-menu";
import {
  SegmentedControl,
  SegmentedControlCount,
  SegmentedControlItem,
  SegmentedControlMenu,
} from "@orz/ui/components/segmented-control";
import { Toolbar } from "@orz/ui/components/toolbar";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  CheckIcon,
  MonitorIcon,
  MoonIcon,
  RotateCcwIcon,
  SunIcon,
  XIcon,
} from "lucide-react";
import { useState } from "react";
import { fn, within } from "storybook/test";
import { argsUpdater } from "./args.ts";

const SIZES = ["xs", "sm", "default"] as const;
const INTENTS = [
  { intent: "success", Icon: CheckIcon, words: "Approve" },
  { intent: "warning", Icon: RotateCcwIcon, words: "Changes" },
  { intent: "danger", Icon: XIcon, words: "Reject" },
] as const;
// A run at each size that collapses to a dropdown of its value, the second.
const COLLAPSED = {
  xs: ["Overwrite", "Insert", "Append", "Replace"],
  sm: ["Lines", "Words", "Characters", "Bytes"],
  default: ["List", "Board", "Calendar", "Timeline"],
} as const;

const meta = {
  title: "ui/Primitives/SegmentedControl",
  component: SegmentedControl,
  parameters: { guidelines: "/guidelines/patterns/choosing-a-control/" },
  args: {
    "aria-label": "Typing",
    value: "overwrite",
    onValueChange: fn(),
  },
  render: function Render(args, context) {
    const update = argsUpdater(context);
    return (
      <SegmentedControl
        {...args}
        onValueChange={(value) => {
          args.onValueChange?.(value);
          update({ value });
        }}
      >
        <SegmentedControlItem value="overwrite">Overwrite</SegmentedControlItem>
        <SegmentedControlItem value="insert">Insert</SegmentedControlItem>
      </SegmentedControl>
    );
  },
} satisfies Meta<typeof SegmentedControl>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** A mode the tool cannot take right now is disabled, and the rest stay pressable. */
export const Disabled: Story = {
  render: (args) => (
    <SegmentedControl {...args}>
      <SegmentedControlItem value="overwrite">Overwrite</SegmentedControlItem>
      <SegmentedControlItem value="insert" disabled>
        Insert
      </SegmentedControlItem>
    </SegmentedControl>
  ),
};

/**
 * A choice that carries a verdict gives each segment an `intent`: its icon
 * takes the status colour, and the chosen one is held in that colour's tint.
 */
export const Intents: Story = {
  args: { "aria-label": "Verdict", value: "changes" },
  render: function Render(args, context) {
    const update = argsUpdater(context);
    return (
      <SegmentedControl
        {...args}
        onValueChange={(value) => {
          args.onValueChange?.(value);
          update({ value });
        }}
      >
        <SegmentedControlItem value="approve" intent="success">
          <CheckIcon /> Approve
        </SegmentedControlItem>
        <SegmentedControlItem value="changes" intent="warning">
          <RotateCcwIcon /> Request changes
        </SegmentedControlItem>
        <SegmentedControlItem value="reject" intent="danger">
          <XIcon /> Reject
        </SegmentedControlItem>
      </SegmentedControl>
    );
  },
};

/**
 * How many each segment leads to, in a `SegmentedControlCount` after its words:
 * muted, and in the words' colour on the pressed segment.
 */
export const Counts: Story = {
  args: { "aria-label": "State", value: "open" },
  render: function Render(args, context) {
    const update = argsUpdater(context);
    return (
      <SegmentedControl
        {...args}
        onValueChange={(value) => {
          args.onValueChange?.(value);
          update({ value });
        }}
      >
        <SegmentedControlItem value="open">
          Open<SegmentedControlCount>12</SegmentedControlCount>
        </SegmentedControlItem>
        <SegmentedControlItem value="closed">
          Closed<SegmentedControlCount>340</SegmentedControlCount>
        </SegmentedControlItem>
      </SegmentedControl>
    );
  },
};

/** `size` takes a `Button`'s text sizes: each is as tall as a button of that size. */
export const Sizes: Story = {
  render: (args) => (
    <div className="flex flex-col items-start gap-3">
      {(["xs", "sm", "default"] as const).map((size) => (
        <SegmentedControl {...args} key={size} size={size}>
          <SegmentedControlItem value="overwrite">
            Overwrite
          </SegmentedControlItem>
          <SegmentedControlItem value="insert">Insert</SegmentedControlItem>
        </SegmentedControl>
      ))}
    </div>
  ),
};

/**
 * A setting that changes one of the choices rather than being one sits in a
 * `SegmentedControlMenu` at the end of the run: Use AMOLED turns Dark into
 * AMOLED. Its key is held while its menu is open.
 */
export const WithMenu: Story = {
  args: { "aria-label": "Mode", value: "system" },
  render: function Render(args, context) {
    const update = argsUpdater(context);
    const [amoled, setAmoled] = useState(false);
    return (
      <SegmentedControl
        {...args}
        onValueChange={(value) => {
          args.onValueChange?.(value);
          update({ value });
        }}
      >
        <SegmentedControlItem value="system">
          <MonitorIcon /> Auto
        </SegmentedControlItem>
        <SegmentedControlItem value="light">
          <SunIcon /> Light
        </SegmentedControlItem>
        <SegmentedControlItem value="dark">
          <MoonIcon className={amoled ? "fill-current" : undefined} />
          {amoled ? "AMOLED" : "Dark"}
        </SegmentedControlItem>
        <SegmentedControlMenu aria-label="Mode options">
          <DropdownMenuCheckboxItem
            checked={amoled}
            onCheckedChange={setAmoled}
          >
            Use AMOLED
          </DropdownMenuCheckboxItem>
        </SegmentedControlMenu>
      </SegmentedControl>
    );
  },
};

/**
 * Every size off a bar and on one, each with a run holding a segment at rest, the chosen one,
 * one disabled, counts in each, a segment of each intent at rest and its menu's key; a run for
 * each intent, chosen and disabled; and a run disabled whole. Then narrow bars: a run collapsed
 * to a dropdown of its value at each size, plain and in an intent, and one gone into the ⋯.
 * Each part under a name of its own, so a computed-style probe (`scripts/style-probe.ts`) pairs
 * one before a change with the same one after it.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-4">
      {(["off", "bar"] as const).flatMap((place, p) =>
        SIZES.map((size, s) => {
          const at = place === "bar" ? `${size} bar` : size;
          // Each count a number of its own, which names it.
          const n = (p * SIZES.length + s + 1) * 10;
          const plain = (
            <SegmentedControl
              {...args}
              key="plain"
              aria-label={`${at} plain`}
              size={size}
              collapse="never"
              value="chosen"
            >
              <SegmentedControlItem value="rest" aria-label={`${at} rest`}>
                <MonitorIcon /> Rest
              </SegmentedControlItem>
              <SegmentedControlItem value="chosen" aria-label={`${at} chosen`}>
                Chosen<SegmentedControlCount>{n + 1}</SegmentedControlCount>
              </SegmentedControlItem>
              <SegmentedControlItem
                value="counted"
                aria-label={`${at} counted`}
              >
                Counted<SegmentedControlCount>{n + 2}</SegmentedControlCount>
              </SegmentedControlItem>
              <SegmentedControlItem
                value="off"
                aria-label={`${at} off`}
                disabled
              >
                Off<SegmentedControlCount>{n + 3}</SegmentedControlCount>
              </SegmentedControlItem>
              {INTENTS.map(({ intent, Icon, words }) => (
                <SegmentedControlItem
                  key={intent}
                  value={intent}
                  intent={intent}
                  aria-label={`${at} ${intent} rest`}
                >
                  <Icon /> {words}
                </SegmentedControlItem>
              ))}
              <SegmentedControlMenu aria-label={`${at} plain options`}>
                <DropdownMenuCheckboxItem checked>
                  Use AMOLED
                </DropdownMenuCheckboxItem>
              </SegmentedControlMenu>
            </SegmentedControl>
          );
          const disabled = (
            <SegmentedControl
              {...args}
              key="disabled"
              aria-label={`${at} disabled`}
              size={size}
              collapse="never"
              value="chosen"
              disabled
            >
              <SegmentedControlItem
                value="chosen"
                aria-label={`${at} disabled chosen`}
              >
                Chosen<SegmentedControlCount>{n + 7}</SegmentedControlCount>
              </SegmentedControlItem>
              <SegmentedControlItem
                value="rest"
                aria-label={`${at} disabled rest`}
              >
                Rest
              </SegmentedControlItem>
              <SegmentedControlItem
                value="success"
                intent="success"
                aria-label={`${at} disabled success`}
              >
                <CheckIcon /> Approve
              </SegmentedControlItem>
              <SegmentedControlMenu aria-label={`${at} disabled options`}>
                <DropdownMenuCheckboxItem checked>
                  Use AMOLED
                </DropdownMenuCheckboxItem>
              </SegmentedControlMenu>
            </SegmentedControl>
          );
          const intents = INTENTS.map(({ intent, Icon, words }, i) => (
            <SegmentedControl
              {...args}
              key={intent}
              aria-label={`${at} ${intent}`}
              size={size}
              collapse="never"
              value="chosen"
            >
              <SegmentedControlItem
                value="chosen"
                intent={intent}
                aria-label={`${at} ${intent} chosen`}
              >
                <Icon /> {words}
                <SegmentedControlCount>{n + 4 + i}</SegmentedControlCount>
              </SegmentedControlItem>
              <SegmentedControlItem
                value="off"
                intent={intent}
                aria-label={`${at} ${intent} off`}
                disabled
              >
                <Icon /> Off
              </SegmentedControlItem>
            </SegmentedControl>
          ));
          return place === "bar" ? (
            <div key={at} className="grid gap-2">
              <Toolbar aria-label={`${size} toolbar, plain`} size={size}>
                {plain}
                {disabled}
              </Toolbar>
              <Toolbar aria-label={`${size} toolbar, intents`} size={size}>
                {intents}
              </Toolbar>
            </div>
          ) : (
            <div key={at} className="flex flex-wrap items-center gap-3">
              {plain}
              {intents}
              {disabled}
            </div>
          );
        }),
      )}
      <div className="flex flex-wrap items-start gap-3">
        {SIZES.flatMap((size, s) => [
          <div key={`${size} plain`} className="w-52">
            <Toolbar aria-label={`${size} toolbar, collapsed`} size={size}>
              <SegmentedControl
                {...args}
                aria-label={`${size} collapsed`}
                value={COLLAPSED[size][1]}
              >
                {COLLAPSED[size].map((mode) => (
                  <SegmentedControlItem key={mode} value={mode}>
                    {mode}
                  </SegmentedControlItem>
                ))}
                <SegmentedControlMenu aria-label={`${size} collapsed options`}>
                  <DropdownMenuCheckboxItem checked>
                    Use AMOLED
                  </DropdownMenuCheckboxItem>
                </SegmentedControlMenu>
              </SegmentedControl>
            </Toolbar>
          </div>,
          <div key={`${size} intent`} className="w-52">
            <Toolbar
              aria-label={`${size} toolbar, collapsed in an intent`}
              size={size}
            >
              <SegmentedControl
                {...args}
                aria-label={`${size} collapsed verdict`}
                value="warning"
              >
                {INTENTS.map(({ intent, Icon, words }) => (
                  <SegmentedControlItem
                    key={intent}
                    value={intent}
                    intent={intent}
                    aria-label={`${size} collapsed ${intent}`}
                  >
                    <Icon /> {words}
                    {intent === "warning" && (
                      <SegmentedControlCount>{70 + s}</SegmentedControlCount>
                    )}
                  </SegmentedControlItem>
                ))}
                <SegmentedControlMenu
                  aria-label={`${size} collapsed verdict options`}
                >
                  <DropdownMenuCheckboxItem checked>
                    Show resolved
                  </DropdownMenuCheckboxItem>
                </SegmentedControlMenu>
              </SegmentedControl>
            </Toolbar>
          </div>,
        ])}
        <div className="w-24">
          <Toolbar
            aria-label="toolbar, overflowed"
            overflowLabel="toolbar, overflowed, more"
          >
            <SegmentedControl
              {...args}
              aria-label="overflowed"
              value="wrap"
              collapse="overflow"
            >
              <SegmentedControlItem value="wrap">Wrap</SegmentedControlItem>
              <SegmentedControlItem value="scroll">Scroll</SegmentedControlItem>
              <SegmentedControlItem value="clip">Clip</SegmentedControlItem>
            </SegmentedControl>
          </Toolbar>
        </div>
      </div>
    </div>
  ),
};

/** A run's menu open, as a key opens it: its key held, the first setting highlighted. */
export const MatrixOpen: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: { "aria-label": "Mode", value: "system" },
  render: (args) => (
    <SegmentedControl {...args}>
      <SegmentedControlItem value="system">
        <MonitorIcon /> Auto
      </SegmentedControlItem>
      <SegmentedControlItem value="light">
        <SunIcon /> Light
      </SegmentedControlItem>
      <SegmentedControlItem value="dark">
        <MoonIcon /> Dark
      </SegmentedControlItem>
      <SegmentedControlMenu aria-label="Mode options">
        <DropdownMenuCheckboxItem checked>Use AMOLED</DropdownMenuCheckboxItem>
      </SegmentedControlMenu>
    </SegmentedControl>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    canvas.getByRole("button", { name: "Mode options" }).focus();
    await userEvent.keyboard("{Enter}");
    await within(canvasElement.ownerDocument.body).findByRole("menu");
  },
};
