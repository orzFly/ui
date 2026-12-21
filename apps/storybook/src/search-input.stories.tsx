import { SearchInput } from "@orz/ui/components/search-input";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import { withWidth } from "./decorators.tsx";

const meta = {
  title: "ui/Primitives/SearchInput",
  component: SearchInput,
  parameters: { guidelines: "/guidelines/patterns/search/" },
  args: {
    "aria-label": "Search",
    placeholder: "Search…",
    defaultValue: "readme",
  },
  decorators: [withWidth("max-w-sm")],
} satisfies Meta<typeof SearchInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** Nothing typed yet: the button to empty the field stands only once there is something to empty. */
export const Empty: Story = { args: { defaultValue: "" } };

/** `value` with `onValueChange`, so the query lives where what it filters does. */
export const Controlled: Story = {
  args: { defaultValue: undefined, value: "readme" },
  render: function Render(args) {
    const [text, setText] = useState(args.value ?? "");
    useEffect(() => setText(args.value ?? ""), [args.value]);
    return <SearchInput {...args} value={text} onValueChange={setText} />;
  },
};

/** Nothing to search yet: the field, its text and its button all rest. */
export const Disabled: Story = { args: { disabled: true } };

export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-3">
      <SearchInput {...args} aria-label="Search with a query" />
      <SearchInput
        {...args}
        aria-label="Search with nothing typed"
        defaultValue=""
      />
      <SearchInput {...args} aria-label="Invalid search" aria-invalid />
      <SearchInput {...args} aria-label="Disabled search" disabled />
    </div>
  ),
};
