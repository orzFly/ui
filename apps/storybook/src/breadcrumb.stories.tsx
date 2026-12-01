import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbMenu,
  BreadcrumbMenuLink,
  BreadcrumbMenuSub,
  BreadcrumbPage,
  BreadcrumbSeparator,
  BreadcrumbText,
} from "@orz/ui/components/breadcrumb";
import {
  Toolbar,
  ToolbarButton,
  ToolbarItem,
  ToolbarLabel,
} from "@orz/ui/components/toolbar";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { DownloadIcon } from "lucide-react";
import { withWidth } from "./decorators.tsx";

/** The pages under Guidelines, Patterns a folder the path goes through. */
const GUIDELINES = (
  <>
    <BreadcrumbMenuLink href="#principles">Principles</BreadcrumbMenuLink>
    <BreadcrumbMenuLink href="#writing">Writing</BreadcrumbMenuLink>
    <BreadcrumbMenuSub label="Patterns" current>
      <BreadcrumbMenuLink href="#forms">Forms</BreadcrumbMenuLink>
      <BreadcrumbMenuLink href="#navigation" current>
        Navigation
      </BreadcrumbMenuLink>
      <BreadcrumbMenuLink href="#tables">Tables</BreadcrumbMenuLink>
    </BreadcrumbMenuSub>
    <BreadcrumbMenuLink href="#platforms">Platforms</BreadcrumbMenuLink>
  </>
);

/** The pages under Patterns, Navigation the one on screen. */
const PATTERNS = (
  <>
    <BreadcrumbMenuLink href="#forms">Forms</BreadcrumbMenuLink>
    <BreadcrumbMenuLink href="#navigation" current>
      Navigation
    </BreadcrumbMenuLink>
    <BreadcrumbMenuLink href="#tables">Tables</BreadcrumbMenuLink>
  </>
);

const meta = {
  title: "ui/Primitives/Breadcrumb",
  component: Breadcrumb,
  parameters: { guidelines: "/guidelines/patterns/navigation/" },
  args: {
    size: "default",
    flush: false,
    overflowLabel: "More levels",
    "aria-label": "Breadcrumb",
  },
  argTypes: {
    size: { control: "inline-radio", options: ["xs", "sm", "default"] },
  },
  render: (args) => (
    <Breadcrumb {...args}>
      <BreadcrumbItem>
        <BreadcrumbLink href="#guidelines">Guidelines</BreadcrumbLink>
        <BreadcrumbMenu label="Pages in Guidelines">
          {GUIDELINES}
        </BreadcrumbMenu>
      </BreadcrumbItem>
      <BreadcrumbItem>
        <BreadcrumbText>Patterns</BreadcrumbText>
        <BreadcrumbMenu label="Pages in Patterns">{PATTERNS}</BreadcrumbMenu>
      </BreadcrumbItem>
      <BreadcrumbItem>
        <BreadcrumbPage>Navigation</BreadcrumbPage>
      </BreadcrumbItem>
    </Breadcrumb>
  ),
} satisfies Meta<typeof Breadcrumb>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** A level with nothing to list under it: a plain › after it, which opens nothing. */
export const LevelWithoutMenu: Story = {
  render: (args) => (
    <Breadcrumb {...args}>
      <BreadcrumbItem>
        <BreadcrumbLink href="#fetch-kit">fetch-kit</BreadcrumbLink>
        <BreadcrumbSeparator />
      </BreadcrumbItem>
      <BreadcrumbItem>
        <BreadcrumbLink href="#releases">Releases</BreadcrumbLink>
        <BreadcrumbMenu label="Pages in Releases">
          <BreadcrumbMenuLink href="#v2" current>
            v2.0.0
          </BreadcrumbMenuLink>
          <BreadcrumbMenuLink href="#v1">v1.4.2</BreadcrumbMenuLink>
        </BreadcrumbMenu>
      </BreadcrumbItem>
      <BreadcrumbItem>
        <BreadcrumbPage>v2.0.0</BreadcrumbPage>
      </BreadcrumbItem>
    </Breadcrumb>
  ),
};

/** Too narrow for every level: the second goes into the …, its separator staying after it. */
export const Narrow: Story = {
  decorators: [withWidth("w-64")],
};

/**
 * In a toolbar it takes the bar's size, and its links and separators join the bar's arrow
 * keys: one Tab stop for the whole bar.
 */
export const InToolbar: Story = {
  args: { size: undefined, "aria-label": "Path" },
  parameters: {
    docs: {
      source: {
        code: `<Toolbar aria-label="File" size="sm">
  <ToolbarItem flex minWidth={96}>
    <Breadcrumb aria-label="Path">
      <BreadcrumbItem>
        <BreadcrumbLink href="#fetch-kit">fetch-kit</BreadcrumbLink>
        <BreadcrumbMenu label="Pages in fetch-kit">…</BreadcrumbMenu>
      </BreadcrumbItem>
      <BreadcrumbItem>
        <BreadcrumbLink href="#src/">src</BreadcrumbLink>
        <BreadcrumbMenu label="Pages in src">…</BreadcrumbMenu>
      </BreadcrumbItem>
      <BreadcrumbItem>
        <BreadcrumbPage>client.ts</BreadcrumbPage>
      </BreadcrumbItem>
    </Breadcrumb>
  </ToolbarItem>
  <ToolbarButton>
    <DownloadIcon />
    <ToolbarLabel>Download</ToolbarLabel>
  </ToolbarButton>
</Toolbar>`,
      },
    },
  },
  render: (args) => (
    <Toolbar aria-label="File" size="sm">
      <ToolbarItem flex minWidth={96}>
        <Breadcrumb {...args}>
          <BreadcrumbItem>
            <BreadcrumbLink href="#fetch-kit">fetch-kit</BreadcrumbLink>
            <BreadcrumbMenu label="Pages in fetch-kit">
              <BreadcrumbMenuLink href="#src/" current>
                src
              </BreadcrumbMenuLink>
              <BreadcrumbMenuLink href="#README.md">
                README.md
              </BreadcrumbMenuLink>
            </BreadcrumbMenu>
          </BreadcrumbItem>
          <BreadcrumbItem>
            <BreadcrumbLink href="#src/">src</BreadcrumbLink>
            <BreadcrumbMenu label="Pages in src">
              <BreadcrumbMenuLink href="#src/client.ts" current>
                client.ts
              </BreadcrumbMenuLink>
              <BreadcrumbMenuLink href="#src/retry.ts">
                retry.ts
              </BreadcrumbMenuLink>
            </BreadcrumbMenu>
          </BreadcrumbItem>
          <BreadcrumbItem>
            <BreadcrumbPage>client.ts</BreadcrumbPage>
          </BreadcrumbItem>
        </Breadcrumb>
      </ToolbarItem>
      <ToolbarButton>
        <DownloadIcon />
        <ToolbarLabel>Download</ToolbarLabel>
      </ToolbarButton>
    </Toolbar>
  ),
};

/** Too narrow for the last level in full: its name keeps two letters and an ellipsis. */
export const CurrentCutShort: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [withWidth("w-24")],
};
