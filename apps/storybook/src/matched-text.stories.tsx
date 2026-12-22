import { MatchedText } from "@orz/ui/components/matched-text";
import type { Meta, StoryObj } from "@storybook/react-vite";

const meta = {
  title: "ui/Primitives/MatchedText",
  component: MatchedText,
  parameters: { guidelines: "/guidelines/patterns/overlays/" },
  args: { text: "Frappé latte", query: "frappe" },
} satisfies Meta<typeof MatchedText>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** The mark takes the colour of the words it stands in, so it reads on a row in any state. */
export const InAnyColour: Story = {
  args: { text: "Pineapple juice", query: "apple" },
  render: (args) => (
    <div className="grid gap-1 text-ui">
      <p>
        <MatchedText {...args} />
      </p>
      <p className="text-muted-foreground">
        <MatchedText {...args} />
      </p>
      <p className="rounded-item bg-accent px-2 py-1 text-accent-foreground">
        <MatchedText {...args} />
      </p>
    </div>
  ),
};
