import { Button } from "@orz/ui/components/button";
import { Pane, type PaneResponsive } from "@orz/ui/components/pane";
import {
  Window,
  type WindowDocked,
  WindowTitleBar,
} from "@orz/ui/components/window";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { MinusIcon, SendIcon, XIcon } from "lucide-react";

/**
 * The space the window is docked in, its edges drawn and what spills over
 * them cut off, so the window reads as sitting on its foot.
 */
const withDock: Decorator = (Story) => (
  <div className="relative flex h-80 items-end justify-end overflow-hidden border px-4">
    <Story />
  </div>
);

/** Each side a window docks against, then sides that move as the width grows. */
const DOCKED: readonly (readonly [string, PaneResponsive<WindowDocked>])[] = [
  ["Docked none", "none"],
  ["Docked fill", "fill"],
  ["Docked top", "top"],
  ["Docked bottom", "bottom"],
  ["Docked start", "start"],
  ["Docked end", "end"],
  ["Docked fill, bottom from md", { initial: "fill", md: "bottom" }],
  ["Docked none from md", { md: "none" }],
  ["Docked start, end from lg", { initial: "start", lg: "end" }],
  ["Docked top, fill from xl", { initial: "top", xl: "fill" }],
];

const meta = {
  title: "ui/Primitives/Window",
  component: Window,
  parameters: { guidelines: "/guidelines/foundations/composition/" },
  args: {
    docked: "none",
    className: "flex w-80 flex-col overflow-hidden",
  },
  argTypes: {
    docked: {
      control: "inline-radio",
      options: ["none", "top", "bottom", "start", "end", "fill"],
    },
  },
  render: (args) => (
    <Window {...args}>
      <WindowTitleBar asChild>
        <header className="flex shrink-0 items-center gap-1 py-1 pr-1 pl-3">
          <h2 className="min-w-0 flex-1 truncate">New message</h2>
          <Button variant="ghost" size="icon-sm" aria-label="Minimise">
            <MinusIcon />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Close">
            <XIcon />
          </Button>
        </header>
      </WindowTitleBar>
      <Pane className="flex h-32 flex-col">
        <p className="min-h-0 flex-1 overflow-y-auto p-3 text-ui">
          Thanks for the review. I have pushed the fixes; could you take another
          look before Friday?
        </p>
      </Pane>
      <Pane edge="top" className="flex p-2">
        <Button>
          <SendIcon />
          Send
        </Button>
      </Pane>
    </Window>
  ),
} satisfies Meta<typeof Window>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** Docked against an edge, it draws no frame or rounding there. */
export const Docked: Story = {
  args: { docked: { initial: "fill", md: "bottom" } },
  decorators: [withDock],
};

/** Every side it docks against, each with its title bar, and sides that move with the width. */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="flex flex-wrap items-start gap-4">
      {DOCKED.map(([name, docked]) => (
        <Window {...args} key={name} docked={docked} asChild>
          <section aria-label={name}>
            <WindowTitleBar asChild>
              <header className="flex shrink-0 items-center gap-1 py-1 pr-1 pl-3">
                <h2 className="min-w-0 flex-1 truncate">{name}</h2>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Close ${name}`}
                >
                  <XIcon />
                </Button>
              </header>
            </WindowTitleBar>
            <p className="p-3 text-ui">
              Thanks for the review. I have pushed the fixes.
            </p>
          </section>
        </Window>
      ))}
    </div>
  ),
};

/** The matrix on a phone, below every breakpoint: each side's first value. */
export const MatrixOnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  globals: { viewport: { value: "mobile2", isRotated: false } },
  render: Matrix.render,
};

/** The matrix on a tablet, from `md` up to `lg`: `lg`'s and `xl`'s sides wait. */
export const MatrixOnATablet: Story = {
  tags: ["edge", "!autodocs"],
  globals: { viewport: { value: "tablet", isRotated: false } },
  render: Matrix.render,
};
