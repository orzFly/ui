import { Field } from "@orz/ui/components/field";
import { Frame } from "@orz/ui/components/frame";
import { Input } from "@orz/ui/components/input";
import { SaveBar } from "@orz/ui/components/save-bar";
import { Textarea } from "@orz/ui/components/textarea";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

/** A form longer than the box it scrolls in, the bar at its end. */
const withForm: Decorator = (Story) => (
  <Frame className="max-w-sm">
    <div className="h-72 overflow-y-auto">
      <form
        className="flex min-h-full flex-col"
        onSubmit={(event) => event.preventDefault()}
      >
        <div className="grid gap-4 p-3">
          <Field label="Title">
            <Input defaultValue="Retry a failed fetch once" />
          </Field>
          <Field label="Region">
            <Input defaultValue="eu-west" />
          </Field>
          <Field label="Promote when">
            <Input className="font-mono" defaultValue="error_rate < 0.5%" />
          </Field>
          <Field label="Summary">
            <Textarea
              rows={4}
              defaultValue="One retry after a short pause covers the common blip without hiding a real outage."
            />
          </Field>
        </div>
        <Story />
      </form>
    </div>
  </Frame>
);

const meta = {
  title: "ui/SaveBar",
  component: SaveBar,
  parameters: { guidelines: "/guidelines/patterns/forms/" },
  args: { dirty: true, onDiscard: fn(), saveLabel: "Save plan" },
  decorators: [withForm],
} satisfies Meta<typeof SaveBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** Nothing to save: the words go and both buttons are disabled. */
export const Clean: Story = {
  args: { dirty: false },
};

/** While a save is on its way, neither button takes a second press. */
export const Pending: Story = {
  args: { pending: true },
};

/** The row of buttons at the end of a short form, with no ground or rule of its own. */
export const NotSticky: Story = {
  args: { sticky: false, className: "px-3 pb-3" },
};
