import { InlineCode } from "@orz/ui/components/inline-code";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { withWidth } from "./decorators.tsx";

const meta = {
  title: "ui/Primitives/InlineCode",
  component: InlineCode,
  parameters: { guidelines: "/guidelines/foundations/typography/" },
  args: { children: "text-muted-foreground" },
  decorators: [withWidth("max-w-md")],
} satisfies Meta<typeof InlineCode>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** Inside a sentence it takes the text's size, a step smaller. */
export const InASentence: Story = {
  render: (args) => (
    <p className="text-ui">
      Put a secondary line in <InlineCode {...args} />, never a grey of your
      own.
    </p>
  ),
};

/** Its chip is laid over whatever it sits on: a picked row, a highlighted one, a groove, a card. */
export const OnAFill: Story = {
  render: (args) => (
    <div className="grid gap-2">
      <p className="rounded-item bg-chosen p-2 text-ui">
        Put a secondary line in <InlineCode {...args} />, never a grey of your
        own.
      </p>
      <p className="rounded-item bg-accent p-2 text-ui">
        Put a secondary line in <InlineCode {...args} />, never a grey of your
        own.
      </p>
      <p className="rounded-item bg-muted p-2 text-ui">
        Put a secondary line in <InlineCode {...args} />, never a grey of your
        own.
      </p>
      <p className="rounded-item border bg-card p-2 text-ui">
        Put a secondary line in <InlineCode {...args} />, never a grey of your
        own.
      </p>
    </div>
  ),
};
