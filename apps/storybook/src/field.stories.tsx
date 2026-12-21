import { Field } from "@orz/ui/components/field";
import { Input } from "@orz/ui/components/input";
import { Label } from "@orz/ui/components/label";
import { NumberInput } from "@orz/ui/components/number-input";
import { RadioGroup, RadioGroupItem } from "@orz/ui/components/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orz/ui/components/select";
import { Separator } from "@orz/ui/components/separator";
import { Slider } from "@orz/ui/components/slider";
import { Switch } from "@orz/ui/components/switch";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { withWidth } from "./decorators.tsx";

const meta = {
  title: "ui/Primitives/Field",
  component: Field,
  parameters: { guidelines: "/guidelines/patterns/forms/" },
  args: {
    label: "Email",
    description: "Like name@example.com.",
    children: <Input type="email" autoComplete="email" />,
  },
  decorators: [withWidth("max-w-sm")],
} satisfies Meta<typeof Field>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** `error` lands under the field, which is marked invalid and read out with it. */
export const WithError: Story = {
  args: {
    description: undefined,
    error: "Enter an email address, like alice@example.com.",
    children: <Input type="email" defaultValue="alice@example" />,
  },
};

/** What the field is for, behind an (i) after its label. */
export const Info: Story = {
  args: {
    label: "Display name",
    info: "Shown beside your comments, and in mentions as you type them.",
    description: undefined,
    children: <Input autoComplete="nickname" defaultValue="Alice" />,
  },
};

/** A setting that applies as it changes: the label on the leading edge, the control on the trailing one. */
export const Setting: Story = {
  args: {
    variant: "setting",
    label: "Format on save",
    info: "Tidies indentation and trailing spaces each time a file is saved.",
    description: undefined,
    children: <Switch defaultChecked />,
  },
};

/** A list of settings: the rows take their spacing and the separators between them from the list. */
export const Settings: Story = {
  args: { variant: "setting", description: undefined },
  render: (args) => (
    <div>
      <Field {...args} label="Wrap long lines" className="py-2">
        <Switch defaultChecked />
      </Field>
      <Separator />
      <Field {...args} label="Font size" className="py-2">
        <NumberInput min={11} max={20} defaultValue={13} className="w-20" />
      </Field>
      <Separator />
      <Field {...args} label="New files open as" className="py-2">
        <Select defaultValue="markdown">
          <SelectTrigger className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="markdown">Markdown</SelectItem>
            <SelectItem value="text">Plain text</SelectItem>
          </SelectContent>
        </Select>
      </Field>
    </div>
  ),
};

/** The label greys with its control; a control disabled on its own greys it too. */
export const Disabled: Story = {
  args: { disabled: true },
};

/** A `Select` hands what names it to its trigger. */
export const WithSelect: Story = {
  args: {
    label: "Time zone",
    description: undefined,
    children: (
      <Select defaultValue="utc">
        <SelectTrigger className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="utc">UTC</SelectItem>
          <SelectItem value="berlin">Europe/Berlin</SelectItem>
          <SelectItem value="tokyo">Asia/Tokyo</SelectItem>
        </SelectContent>
      </Select>
    ),
  },
};

/** A group takes the label as its name, with no `fieldset` and `legend` of its own. */
export const Group: Story = {
  args: {
    label: "Strategy",
    description: undefined,
    children: (
      <RadioGroup defaultValue="canary" className="flex flex-wrap gap-x-4">
        {["Canary", "Rolling", "Blue-green"].map((label) => (
          <div key={label} className="flex items-center gap-2">
            <RadioGroupItem
              value={label.toLowerCase()}
              id={`field-strategy-${label.toLowerCase()}`}
            />
            <Label htmlFor={`field-strategy-${label.toLowerCase()}`}>
              {label}
            </Label>
          </div>
        ))}
      </RadioGroup>
    ),
  },
};

/** A control among other things takes the field's props from a function. */
export const FunctionChildren: Story = {
  args: {
    label: "Traffic",
    info: "The share of requests the new version takes.",
    description: undefined,
  },
  parameters: {
    docs: {
      source: {
        code: `<Field label="Traffic" info="The share of requests the new version takes.">
  {(control) => (
    <div className="flex items-center gap-3">
      <Slider aria-label="Traffic" defaultValue={[25]} className="flex-1" />
      <NumberInput {...control} defaultValue={25} className="w-20" />
      <span className="text-muted-foreground text-ui">%</span>
    </div>
  )}
</Field>`,
      },
    },
  },
  render: (args) => (
    <Field {...args}>
      {(control) => (
        <div className="flex items-center gap-3">
          <Slider
            aria-label="Traffic"
            defaultValue={[25]}
            step={5}
            className="flex-1"
          />
          <NumberInput
            {...control}
            defaultValue={25}
            step={5}
            className="w-20"
          />
          <span className="text-muted-foreground text-ui">%</span>
        </div>
      )}
    </Field>
  ),
};

// Each state a field draws, once per purpose, for the probe.
const MATRIX = [
  { state: "plain" },
  { state: "described", description: "Applies to new windows." },
  { state: "invalid", error: "Could not save; try again." },
  {
    state: "described and invalid",
    description: "Between 1 and 99.",
    error: "Enter a number of at least 1.",
  },
  { state: "disabled", disabled: true },
] as const;

/** Every purpose with a description, an error, both, and disabled. */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  args: { description: undefined },
  render: (args) => (
    <div className="grid gap-6">
      {(["form", "setting"] as const).flatMap((variant) =>
        MATRIX.map(({ state, ...shown }) => (
          <Field
            {...args}
            {...shown}
            key={`${variant} ${state}`}
            variant={variant}
            label={`${variant === "form" ? "Form" : "Setting"}, ${state}`}
          >
            {variant === "form" ? <Input /> : <Switch />}
          </Field>
        )),
      )}
    </div>
  ),
};
