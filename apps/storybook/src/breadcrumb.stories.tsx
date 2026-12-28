import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbMenu,
  BreadcrumbMenuLink,
  BreadcrumbMenuSub,
  BreadcrumbPage,
  BreadcrumbSeparator,
  type BreadcrumbSize,
  BreadcrumbText,
} from "@orz/ui/components/breadcrumb";
import { Frame, FrameBar } from "@orz/ui/components/frame";
import {
  Toolbar,
  ToolbarButton,
  ToolbarItem,
  ToolbarLabel,
} from "@orz/ui/components/toolbar";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { DownloadIcon } from "lucide-react";
import { expect, waitFor, within } from "storybook/test";
import { withRtl, withWidth } from "./decorators.tsx";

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

const SIZES = ["xs", "sm", "default"] as const;

/**
 * Where a matrix breadcrumb stands: on its own, flush, in a flex column, on a
 * bar of its size, in a box too narrow for its middle levels, and in one too
 * narrow for its last level's name, that level a page, a link or words.
 */
const PLACES = [
  "alone",
  "flush",
  "column",
  "bar",
  "folded",
  "cut",
  "cut link",
  "cut text",
] as const;

/** Each place at each size, then once on a lid in an intent. */
const MATRIX: {
  size: BreadcrumbSize;
  place: (typeof PLACES)[number] | "lid";
}[] = [
  ...SIZES.flatMap((size) => PLACES.map((place) => ({ size, place }))),
  { size: "xs", place: "lid" },
];

// Worked out from the font's widths of the folded matrix's names: each is the middle of the
// widths at which, under either pointer, both middle levels go into the … and the first stays.
// No one width does so at every size.
const FOLDED_WIDTH = { xs: 404, sm: 424, default: 512 } as const;

/**
 * Every part at each size, each under a name of its own: a link and words
 * with a level's menu, a link with a plain ›, and the page; on its own, flush,
 * in a flex column, and on a bar of its size, the sm bar's page its `h1`; in a
 * box too narrow for it, the middle levels in the … and the last of them
 * keeping its ›; and in a narrower one, everything but the last level in the
 * … and its name cut short, that level a page, a link or words with a menu.
 * Once more on a lid in an intent.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-4">
      {MATRIX.map(({ size, place }) => {
        const tag = `${size} ${place}`;
        const last = `Inputs and pickers ${tag}`;
        const lastLink = place === "cut link";
        const lastText = place === "cut text";
        const heading = place === "bar" && size === "sm";
        const onBar = place === "bar" || place === "lid";
        const breadcrumb = (
          <Breadcrumb
            {...args}
            key={tag}
            size={onBar ? undefined : size}
            flush={place === "flush"}
            aria-label={tag}
            overflowLabel={`More levels ${tag}`}
          >
            <BreadcrumbItem>
              <BreadcrumbLink href="#guides">{`Guides ${tag}`}</BreadcrumbLink>
              <BreadcrumbMenu label={`Pages in guides ${tag}`}>
                {GUIDELINES}
              </BreadcrumbMenu>
            </BreadcrumbItem>
            <BreadcrumbItem>
              <BreadcrumbText>{`Patterns ${tag}`}</BreadcrumbText>
              <BreadcrumbMenu label={`Pages in patterns ${tag}`}>
                {PATTERNS}
              </BreadcrumbMenu>
            </BreadcrumbItem>
            <BreadcrumbItem>
              <BreadcrumbLink href="#forms">{`Forms ${tag}`}</BreadcrumbLink>
              <BreadcrumbSeparator />
            </BreadcrumbItem>
            <BreadcrumbItem>
              {lastLink && (
                <BreadcrumbLink href="#inputs">{last}</BreadcrumbLink>
              )}
              {lastText && <BreadcrumbText>{last}</BreadcrumbText>}
              {heading && (
                <BreadcrumbPage asChild>
                  <h1>{last}</h1>
                </BreadcrumbPage>
              )}
              {!lastLink && !lastText && !heading && (
                <BreadcrumbPage>{last}</BreadcrumbPage>
              )}
              {(lastLink || lastText) && (
                <BreadcrumbMenu label={`Pages in inputs ${tag}`}>
                  {PATTERNS}
                </BreadcrumbMenu>
              )}
            </BreadcrumbItem>
          </Breadcrumb>
        );
        switch (place) {
          case "column":
            return (
              <div key={tag} className="flex flex-col">
                {breadcrumb}
              </div>
            );
          case "bar":
            return (
              <Toolbar key={tag} size={size} aria-label={`Toolbar ${tag}`}>
                <ToolbarItem flex>{breadcrumb}</ToolbarItem>
              </Toolbar>
            );
          case "lid":
            return (
              <Frame key={tag} intent="warning">
                <FrameBar aria-label={`Frame ${tag}`}>
                  <ToolbarItem flex>{breadcrumb}</ToolbarItem>
                </FrameBar>
              </Frame>
            );
          case "folded":
            return (
              <div key={tag} style={{ width: FOLDED_WIDTH[size] }}>
                {breadcrumb}
              </div>
            );
          case "cut":
          case "cut link":
          case "cut text":
            // Narrower than the …, the last folded level's › and the last
            // level in full, wider than them with its name at two letters,
            // under either pointer.
            return (
              <div key={tag} className="w-40">
                {breadcrumb}
              </div>
            );
          default:
            return breadcrumb;
        }
      })}
    </div>
  ),
};

/** `Matrix` in a part of the page read from the right: each › points on to the next level. */
export const MatrixRightToLeft: Story = {
  tags: ["edge", "!autodocs"],
  render: Matrix.render,
  decorators: [withRtl],
};

/**
 * A level's menu opened from the keys, on the row its path goes through,
 * and that row's submenu opened on it: the › held turned, the marks, and the
 * submenu beside the menu.
 */
export const MatrixOpen: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const body = within(canvasElement.ownerDocument.body);
    (
      await canvas.findByRole("button", { name: "Pages in Guidelines" })
    ).focus();
    await userEvent.keyboard("{Enter}");
    // It opens with the focus on the row the path goes through, where the
    // arrow goes.
    const row = await body.findByRole("menuitem", { name: "Patterns" });
    await waitFor(() => expect(row).toHaveFocus());
    await userEvent.keyboard("{ArrowRight}");
    await body.findByRole("menuitem", { name: "Tables" });
  },
};

/** That level's menu on a phone, where it rises as a sheet the screen's width. */
export const MatrixOpenOnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: false },
  },
  parameters: { docs: { story: { inline: false } } },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole("button", { name: "Pages in Guidelines" }),
    );
    await within(canvasElement.ownerDocument.body).findByRole("menu");
  },
};

/** A level's › with the focus left on it: turned, ringed, and its tooltip naming it. */
export const MatrixFocused: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  play: async ({ canvas, canvasElement }) => {
    (
      await canvas.findByRole("button", { name: "Pages in Guidelines" })
    ).focus();
    await within(canvasElement.ownerDocument.body).findByRole("tooltip");
  },
};

/**
 * The … of a path too narrow for its middle levels, opened: words, a router's
 * link and a link as its rows, the last of them leaving its menu's › after the
 * … on the bar.
 */
export const MatrixOverflowOpen: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  decorators: [withWidth("w-72")],
  render: (args) => (
    <Breadcrumb {...args}>
      <BreadcrumbItem>
        <BreadcrumbLink href="#handbook">Handbook</BreadcrumbLink>
        <BreadcrumbMenu label="Pages in Handbook">
          <BreadcrumbMenuLink href="#guidelines" current>
            Guidelines
          </BreadcrumbMenuLink>
          <BreadcrumbMenuLink href="#reference">Reference</BreadcrumbMenuLink>
        </BreadcrumbMenu>
      </BreadcrumbItem>
      <BreadcrumbItem>
        <BreadcrumbText>Guidelines</BreadcrumbText>
        <BreadcrumbMenu label="Pages in Guidelines">
          {GUIDELINES}
        </BreadcrumbMenu>
      </BreadcrumbItem>
      <BreadcrumbItem>
        <BreadcrumbLink asChild>
          <a href="#patterns">Patterns</a>
        </BreadcrumbLink>
        <BreadcrumbSeparator />
      </BreadcrumbItem>
      <BreadcrumbItem>
        <BreadcrumbLink href="#forms">Forms and fields</BreadcrumbLink>
        <BreadcrumbMenu label="Pages in Forms and fields">
          <BreadcrumbMenuLink href="#inputs" current>
            Inputs
          </BreadcrumbMenuLink>
          <BreadcrumbMenuLink href="#pickers">Pickers</BreadcrumbMenuLink>
        </BreadcrumbMenu>
      </BreadcrumbItem>
      <BreadcrumbItem>
        <BreadcrumbPage>Inputs</BreadcrumbPage>
      </BreadcrumbItem>
    </Breadcrumb>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    (await canvas.findByRole("button", { name: "More levels" })).focus();
    await userEvent.keyboard("{Enter}");
    await within(canvasElement.ownerDocument.body).findByRole("menu");
  },
};
