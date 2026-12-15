import { Button } from "@orz/ui/components/button";
import { Pane } from "@orz/ui/components/pane";
import { Window, WindowTitleBar } from "@orz/ui/components/window";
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
