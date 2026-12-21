import { Input } from "@orz/ui/components/input";
import { Label } from "@orz/ui/components/label";
import { Masthead } from "@orz/ui/components/masthead";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { withWidth } from "./decorators.tsx";

const meta = {
  title: "ui/Primitives/Input",
  component: Input,
  parameters: { guidelines: "/guidelines/patterns/forms/" },
  decorators: [withWidth("max-w-sm")],
} satisfies Meta<typeof Input>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  args: { placeholder: "Search…", "aria-label": "Search" },
};

export const States: Story = {
  render: (args) => (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="input-default">Default</Label>
        <Input {...args} id="input-default" placeholder="Type here" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="input-invalid">Invalid</Label>
        <Input
          {...args}
          id="input-invalid"
          aria-invalid
          defaultValue="not an email"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="input-disabled">Disabled</Label>
        <Input
          {...args}
          id="input-disabled"
          disabled
          defaultValue="read only"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="input-file">File</Label>
        <Input {...args} id="input-file" type="file" />
      </div>
    </div>
  ),
};

export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-3">
      {[false, true].map((flush) => {
        const name = flush ? "Flush" : "Framed";
        return (
          <div key={name} className="grid gap-2">
            <Input
              {...args}
              flush={flush}
              aria-label={`${name} empty`}
              placeholder="Placeholder"
            />
            <Input
              {...args}
              flush={flush}
              aria-label={`${name} filled`}
              defaultValue="Filled"
            />
            <Input
              {...args}
              flush={flush}
              aria-label={`${name} invalid`}
              aria-invalid
              defaultValue="Invalid"
            />
            <Input
              {...args}
              flush={flush}
              aria-label={`${name} disabled`}
              disabled
              defaultValue="Disabled"
            />
            <Input
              {...args}
              flush={flush}
              aria-label={`${name} invalid and disabled`}
              aria-invalid
              disabled
              defaultValue="Invalid and disabled"
            />
          </div>
        );
      })}
      <Input
        {...args}
        type="search"
        aria-label="Search field"
        defaultValue="Search"
      />
      <Input {...args} type="file" aria-label="File field" />
      <Masthead className="grid gap-2 p-3">
        <Input
          {...args}
          aria-label="Masthead child"
          defaultValue="A masthead's child"
        />
        <div className="grid gap-2">
          <Input
            {...args}
            aria-label="On a masthead"
            defaultValue="On a masthead"
          />
          <Input
            {...args}
            aria-label="On a masthead, invalid"
            aria-invalid
            defaultValue="Invalid"
          />
        </div>
      </Masthead>
    </div>
  ),
};
