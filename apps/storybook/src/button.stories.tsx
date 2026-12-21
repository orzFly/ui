import { Button } from "@orz/ui/components/button";
import { DropdownMenuItem } from "@orz/ui/components/dropdown-menu";
import { Frame, FrameBar } from "@orz/ui/components/frame";
import { PasswordInput } from "@orz/ui/components/password-input";
import {
  SplitButton,
  SplitButtonAction,
  SplitButtonMenu,
} from "@orz/ui/components/split-button";
import {
  Table,
  TableBody,
  TableCell,
  TableRow,
} from "@orz/ui/components/table";
import {
  ToolbarButton,
  ToolbarItem,
  ToolbarItemText,
} from "@orz/ui/components/toolbar";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  ArrowRightIcon,
  CheckIcon,
  EllipsisIcon,
  PlusIcon,
  RotateCcwIcon,
  XIcon,
} from "lucide-react";

const VARIANTS = [
  "default",
  "outline",
  "secondary",
  "ghost",
  "destructive",
  "link",
] as const;
const INTENTS = ["success", "warning", "danger"] as const;
const INTENT_ICONS = {
  success: CheckIcon,
  warning: RotateCcwIcon,
  danger: XIcon,
} as const;
const TEXT_SIZES = ["xs", "sm", "default", "lg"] as const;
const ICON_SIZES = ["icon-xs", "icon-sm", "icon", "icon-lg"] as const;

// Docgen prints the props' type as written, VariantProps<…>["variant"].
const union = (values: readonly string[]) => ({
  type: { summary: values.map((v) => `"${v}"`).join(" | ") },
});

const meta = {
  title: "ui/Primitives/Button",
  component: Button,
  parameters: { guidelines: "/guidelines/patterns/actions-and-buttons/" },
  args: { children: "Button" },
  argTypes: {
    variant: { control: "select", options: VARIANTS, table: union(VARIANTS) },
    intent: { control: "select", options: INTENTS, table: union(INTENTS) },
    size: {
      control: "select",
      options: [...TEXT_SIZES, ...ICON_SIZES],
      table: union([...TEXT_SIZES, ...ICON_SIZES]),
    },
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

export const Variants: Story = {
  render: (args) => (
    <div className="flex flex-wrap gap-2">
      {VARIANTS.map((variant) => (
        <Button {...args} key={variant} variant={variant}>
          {variant}
        </Button>
      ))}
    </div>
  ),
};

/**
 * A status colour in the primary's place, in each look that draws the
 * primary: filled, tinted, and written; a grey key and a bare one keep their
 * own look, with the icon in the colour.
 */
export const Intents: Story = {
  render: (args) => (
    <div className="flex flex-col gap-3">
      {INTENTS.map((intent) => {
        const Icon = INTENT_ICONS[intent];
        return (
          <div key={intent} className="flex flex-wrap items-center gap-2">
            {(
              ["default", "secondary", "outline", "ghost", "link"] as const
            ).map((variant) => (
              <Button {...args} key={variant} variant={variant} intent={intent}>
                <Icon data-icon="inline-start" /> {variant}
              </Button>
            ))}
          </div>
        );
      })}
    </div>
  ),
};

export const Sizes: Story = {
  render: (args) => (
    <div className="flex flex-col gap-3">
      {VARIANTS.map((variant) => (
        <div key={variant} className="flex flex-wrap items-center gap-2">
          {TEXT_SIZES.map((size) => (
            <Button {...args} key={size} variant={variant} size={size}>
              {size}
            </Button>
          ))}
          {ICON_SIZES.map((size) => (
            <Button
              {...args}
              key={size}
              variant={variant}
              size={size}
              aria-label={`Add (${size})`}
            >
              <PlusIcon />
            </Button>
          ))}
        </div>
      ))}
    </div>
  ),
};

export const WithIcon: Story = {
  render: (args) => (
    <div className="flex gap-2">
      <Button {...args}>
        <PlusIcon data-icon="inline-start" /> New
      </Button>
      <Button {...args} variant="outline">
        Next <ArrowRightIcon data-icon="inline-end" />
      </Button>
      <Button {...args} disabled>
        Disabled
      </Button>
    </div>
  ),
};

/**
 * Every look, size, intent and state of a button, and the parts that draw
 * one, each under a name of its own, so a computed-style probe
 * (`scripts/style-probe.ts`) can pair a button before a change with the same
 * one after it.
 */
export const Matrix: Story = {
  render: (args) => (
    <div className="grid gap-4">
      {VARIANTS.map((variant) => (
        <div key={variant} className="flex flex-wrap items-center gap-2">
          {TEXT_SIZES.map((size) => (
            <Button {...args} key={size} variant={variant} size={size}>
              {`${variant} ${size}`}
            </Button>
          ))}
          {ICON_SIZES.map((size) => (
            <Button
              {...args}
              key={size}
              variant={variant}
              size={size}
              aria-label={`${variant} ${size}`}
            >
              <PlusIcon />
            </Button>
          ))}
        </div>
      ))}
      {INTENTS.map((intent) => {
        const Icon = INTENT_ICONS[intent];
        return (
          <div key={intent} className="flex flex-wrap items-center gap-2">
            {(
              ["default", "secondary", "outline", "ghost", "link"] as const
            ).map((variant) => (
              <Button {...args} key={variant} variant={variant} intent={intent}>
                <Icon data-icon="inline-start" /> {`${intent} ${variant}`}
              </Button>
            ))}
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-2">
        <Button {...args} variant="outline" aria-expanded>
          outline expanded
        </Button>
        <Button {...args} variant="ghost" aria-expanded>
          ghost expanded
        </Button>
        <Button {...args} variant="secondary" aria-expanded>
          secondary expanded
        </Button>
        <Button {...args} variant="ghost" aria-pressed>
          ghost pressed
        </Button>
        <Button {...args} disabled>
          default disabled
        </Button>
        <Button {...args} variant="outline" aria-invalid>
          outline invalid
        </Button>
        <Button {...args} variant="ghost" asChild>
          <a href="#current" aria-current="page">
            ghost current link
          </a>
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button {...args}>
          <PlusIcon data-icon="inline-start" /> default icon start
        </Button>
        <Button {...args} variant="outline">
          default icon end <ArrowRightIcon data-icon="inline-end" />
        </Button>
        <Button {...args} size="sm">
          <PlusIcon data-icon="inline-start" /> sm icon start
        </Button>
        <Button {...args} variant="outline" size="sm">
          sm icon end <ArrowRightIcon data-icon="inline-end" />
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SplitButton>
          <SplitButtonAction>Merge</SplitButtonAction>
          <SplitButtonMenu triggerLabel="More ways to merge">
            <DropdownMenuItem>Squash and merge</DropdownMenuItem>
          </SplitButtonMenu>
        </SplitButton>
        <PasswordInput aria-label="Password" className="w-48" />
      </div>
      <Frame intent="warning">
        <FrameBar aria-label="Awaiting review">
          <ToolbarItem flex>
            <ToolbarItemText>Awaiting review</ToolbarItemText>
          </ToolbarItem>
          <ToolbarButton variant="ghost">Bar ghost</ToolbarButton>
          <ToolbarButton variant="outline">Bar outline</ToolbarButton>
        </FrameBar>
        <div className="p-3 text-ui">The change waits for a review.</div>
      </Frame>
      <Table aria-label="Releases">
        <TableBody>
          <TableRow>
            <TableCell>v1.0</TableCell>
            <TableCell>
              <Button {...args} variant="outline" size="sm">
                Open v1.0
              </Button>
            </TableCell>
          </TableRow>
          <TableRow>
            <TableCell>v1.1</TableCell>
            <TableCell>
              <Button
                {...args}
                variant="ghost"
                size="icon-sm"
                aria-label="More for v1.1"
              >
                <EllipsisIcon />
              </Button>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  ),
  tags: ["edge", "!autodocs"],
};
