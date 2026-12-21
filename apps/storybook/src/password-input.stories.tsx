import { FieldDescription } from "@orz/ui/components/field";
import { Label } from "@orz/ui/components/label";
import { PasswordInput } from "@orz/ui/components/password-input";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { withWidth } from "./decorators.tsx";

const meta = {
  title: "ui/Primitives/PasswordInput",
  component: PasswordInput,
  parameters: { guidelines: "/guidelines/patterns/forms/" },
  args: {
    "aria-label": "Password",
    autoComplete: "current-password",
    defaultValue: "correct horse",
  },
  decorators: [withWidth("max-w-sm")],
} satisfies Meta<typeof PasswordInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** A password being chosen: what it takes said under it, and the browser's suggestion offered. */
export const NewPassword: Story = {
  args: {
    "aria-label": undefined,
    autoComplete: "new-password",
    defaultValue: undefined,
  },
  render: (args) => (
    <div className="grid gap-2">
      <Label htmlFor="new-password">New password</Label>
      <PasswordInput
        {...args}
        id="new-password"
        aria-describedby="new-password-hint"
      />
      <FieldDescription id="new-password-hint">
        At least 8 characters.
      </FieldDescription>
    </div>
  ),
};

export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-3">
      <PasswordInput {...args} aria-label="Password at rest" />
      <PasswordInput {...args} aria-label="Invalid password" aria-invalid />
      <PasswordInput {...args} aria-label="Disabled password" disabled />
    </div>
  ),
};
