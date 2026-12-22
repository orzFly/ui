import { DropdownMenuItem } from "@orz/ui/components/dropdown-menu";
import {
  SplitButton,
  SplitButtonAction,
  SplitButtonMenu,
} from "@orz/ui/components/split-button";
import { Toolbar, ToolbarLabel } from "@orz/ui/components/toolbar";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { CheckIcon, GitMergeIcon, RotateCcwIcon, XIcon } from "lucide-react";
import { fn, within } from "storybook/test";

const VARIANTS = ["outline", "default", "secondary", "ghost"] as const;
const ALL_VARIANTS = [...VARIANTS, "destructive", "link"] as const;
const SIZES = ["xs", "sm", "default", "lg"] as const;
const INTENTS = [
  { intent: "success", Icon: CheckIcon },
  { intent: "warning", Icon: RotateCcwIcon },
  { intent: "danger", Icon: XIcon },
] as const;

// The toolbar the split button stands in, which draws it flat.
const withToolbar: Decorator = (Story) => (
  <Toolbar aria-label="Pull request" edge="bottom">
    <Story />
  </Toolbar>
);

const meta = {
  title: "ui/Primitives/SplitButton",
  component: SplitButton,
  parameters: { guidelines: "/guidelines/patterns/toolbars/" },
  args: {
    children: (
      <>
        <SplitButtonAction onClick={fn()}>
          <GitMergeIcon />
          Merge
        </SplitButtonAction>
        <SplitButtonMenu triggerLabel="Merge options">
          <DropdownMenuItem>Squash and merge</DropdownMenuItem>
          <DropdownMenuItem>Rebase and merge</DropdownMenuItem>
        </SplitButtonMenu>
      </>
    ),
  },
  argTypes: {
    children: { control: false },
    variant: { control: "select", options: VARIANTS },
    size: { control: "inline-radio", options: ["xs", "sm", "default", "lg"] },
    overflow: { control: "inline-radio", options: ["sub", "group"] },
  },
} satisfies Meta<typeof SplitButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** Every variant joins its arrow on the same way: an outline's borders overlap, the rest are parted by a line in their own text colour. */
export const Variants: Story = {
  render: (args) => (
    <div className="flex flex-wrap items-center gap-3">
      {VARIANTS.map((variant) => (
        <SplitButton key={variant} {...args} variant={variant} />
      ))}
    </div>
  ),
};

/** `disabled` on the split button disables both halves; on `SplitButtonMenu`, the arrow alone. */
export const Disabled: Story = {
  args: {
    children: (
      <>
        <SplitButtonAction>
          <GitMergeIcon />
          Merge
        </SplitButtonAction>
        <SplitButtonMenu triggerLabel="Merge options" disabled>
          <DropdownMenuItem>Squash and merge</DropdownMenuItem>
        </SplitButtonMenu>
      </>
    ),
  },
};

/** A command that goes somewhere is a link, through `asChild`, beside its arrow. */
export const AsLink: Story = {
  args: {
    children: (
      <>
        <SplitButtonAction asChild>
          <a href="#review">Review changes</a>
        </SplitButtonAction>
        <SplitButtonMenu triggerLabel="More ways to review">
          <DropdownMenuItem>Review file by file</DropdownMenuItem>
          <DropdownMenuItem>Review the latest push</DropdownMenuItem>
        </SplitButtonMenu>
      </>
    ),
  },
};

/**
 * In a `Toolbar` it is flat as the bar's commands are and takes the bar's
 * size. Its words, in a `ToolbarLabel`, hide to fit as a `ToolbarButton`'s
 * do.
 */
export const InToolbar: Story = {
  args: {
    children: (
      <>
        <SplitButtonAction>
          <GitMergeIcon />
          <ToolbarLabel>Merge</ToolbarLabel>
        </SplitButtonAction>
        <SplitButtonMenu triggerLabel="Merge options">
          <DropdownMenuItem>Squash and merge</DropdownMenuItem>
          <DropdownMenuItem>Rebase and merge</DropdownMenuItem>
        </SplitButtonMenu>
      </>
    ),
  },
  decorators: [withToolbar],
};

/**
 * Every variant at every size; an action of its icon alone; disabled whole, and at its arrow
 * alone; an action that is a link, and one in each intent; on a bar of each size, flat and
 * outline; and one gone into a narrow bar's ⋯, kept out of sight. Each half under a name of
 * its own, so a computed-style probe (`scripts/style-probe.ts`) pairs one before a change
 * with the same one after it, at rest and focused.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-4">
      {ALL_VARIANTS.map((variant) => (
        <div key={variant} className="flex flex-wrap items-center gap-2">
          {SIZES.map((size) => (
            <SplitButton
              {...args}
              key={size}
              variant={variant}
              size={size}
              aria-label={`${variant} ${size} split`}
            >
              <SplitButtonAction>
                <GitMergeIcon />
                {`${variant} ${size}`}
              </SplitButtonAction>
              <SplitButtonMenu triggerLabel={`${variant} ${size} options`}>
                <DropdownMenuItem>Squash and merge</DropdownMenuItem>
              </SplitButtonMenu>
            </SplitButton>
          ))}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        {(["outline", "ghost"] as const).flatMap((variant) =>
          SIZES.map((size) => (
            <SplitButton
              {...args}
              key={`${variant} ${size}`}
              variant={variant}
              size={size}
              aria-label={`${variant} ${size} icon split`}
            >
              <SplitButtonAction aria-label={`${variant} ${size} icon`}>
                <GitMergeIcon />
              </SplitButtonAction>
              <SplitButtonMenu triggerLabel={`${variant} ${size} icon options`}>
                <DropdownMenuItem>Squash and merge</DropdownMenuItem>
              </SplitButtonMenu>
            </SplitButton>
          )),
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {(["outline", "default", "ghost"] as const).map((variant) => (
          <SplitButton
            {...args}
            key={variant}
            variant={variant}
            disabled
            aria-label={`${variant} disabled split`}
          >
            <SplitButtonAction>
              <GitMergeIcon />
              {`${variant} disabled`}
            </SplitButtonAction>
            <SplitButtonMenu triggerLabel={`${variant} disabled options`}>
              <DropdownMenuItem>Squash and merge</DropdownMenuItem>
            </SplitButtonMenu>
          </SplitButton>
        ))}
        <SplitButton {...args} aria-label="arrow disabled split">
          <SplitButtonAction>
            <GitMergeIcon />
            arrow disabled
          </SplitButtonAction>
          <SplitButtonMenu triggerLabel="arrow disabled options" disabled>
            <DropdownMenuItem>Squash and merge</DropdownMenuItem>
          </SplitButtonMenu>
        </SplitButton>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {(["outline", "ghost"] as const).map((variant) => (
          <SplitButton
            {...args}
            key={variant}
            variant={variant}
            aria-label={`${variant} link split`}
          >
            <SplitButtonAction asChild>
              <a href={`#${variant}-review`}>{`${variant} link`}</a>
            </SplitButtonAction>
            <SplitButtonMenu triggerLabel={`${variant} link options`}>
              <DropdownMenuItem>Review file by file</DropdownMenuItem>
            </SplitButtonMenu>
          </SplitButton>
        ))}
        {INTENTS.map(({ intent, Icon }) => (
          <SplitButton {...args} key={intent} aria-label={`${intent} split`}>
            <SplitButtonAction intent={intent}>
              <Icon />
              {intent}
            </SplitButtonAction>
            <SplitButtonMenu triggerLabel={`${intent} options`}>
              <DropdownMenuItem>Squash and merge</DropdownMenuItem>
            </SplitButtonMenu>
          </SplitButton>
        ))}
      </div>
      {(["xs", "sm", "default"] as const).map((size) => (
        <Toolbar key={size} aria-label={`${size} bar`} size={size}>
          {([undefined, "outline"] as const).map((variant) => {
            const name = `${size} bar ${variant ?? "flat"}`;
            return (
              <SplitButton
                {...args}
                key={name}
                variant={variant}
                aria-label={`${name} split`}
              >
                <SplitButtonAction>
                  <GitMergeIcon />
                  <ToolbarLabel>{name}</ToolbarLabel>
                </SplitButtonAction>
                <SplitButtonMenu triggerLabel={`${name} options`}>
                  <DropdownMenuItem>Squash and merge</DropdownMenuItem>
                </SplitButtonMenu>
              </SplitButton>
            );
          })}
        </Toolbar>
      ))}
      <div className="w-24">
        <Toolbar aria-label="narrow bar" overflowLabel="narrow bar, more">
          <SplitButton {...args} aria-label="overflowed split">
            <SplitButtonAction>overflowed merge</SplitButtonAction>
            <SplitButtonMenu triggerLabel="overflowed merge options">
              <DropdownMenuItem>Squash and merge</DropdownMenuItem>
            </SplitButtonMenu>
          </SplitButton>
        </Toolbar>
      </div>
    </div>
  ),
};

/** The arrow's menu open, as a key opens it: the arrow held, the first variant highlighted. */
export const MatrixOpen: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  play: async ({ canvas, canvasElement, userEvent }) => {
    canvas.getByRole("button", { name: "Merge options" }).focus();
    await userEvent.keyboard("{Enter}");
    await within(canvasElement.ownerDocument.body).findByRole("menu");
  },
};
