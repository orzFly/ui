import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@orz/ui/components/dropdown-menu";
import { LinkChip, LinkChipAction } from "@orz/ui/components/link-chip";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import {
  ChevronDownIcon,
  CircleDotIcon,
  DownloadIcon,
  FileTextIcon,
  GlobeIcon,
} from "lucide-react";
import { expect } from "storybook/test";
import { withWidth } from "./decorators.tsx";

const meta = {
  title: "ui/Primitives/LinkChip",
  component: LinkChip,
  parameters: { guidelines: "/guidelines/patterns/navigation/" },
  args: {
    children: "Release guide",
    href: "https://app.example/docs/release",
    icon: FileTextIcon,
    boxed: false,
    wrap: false,
  },
  argTypes: { icon: { control: false }, action: { control: false } },
} satisfies Meta<typeof LinkChip>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The story in the middle of a sentence, where a wrapping chip goes. */
const withSentence: Decorator = (Story) => (
  <p className="text-prose-sm leading-prose-sm">
    This waits on <Story />, which the viewer needs before it can open a second
    file beside the first.
  </p>
);

export const Playground: Story = {};

/** Inside running text and a heading, plain and boxed: the label stays on the line's baseline. */
export const InText: Story = {
  decorators: [withWidth("max-w-xl")],
  render: (args) => (
    <div className="flex flex-col gap-3 text-prose-sm leading-prose-sm">
      {[false, true].map((boxed) => (
        <div key={String(boxed)}>
          <h3 className="font-semibold text-heading-3">
            {boxed ? "Boxed" : "Plain"} in a heading:{" "}
            <LinkChip href="#" icon={CircleDotIcon} boxed={boxed}>
              Issue 7
            </LinkChip>
          </h3>
          <p>
            See <LinkChip {...args} boxed={boxed} />, the{" "}
            <LinkChip href="#" icon={GlobeIcon} boxed={boxed}>
              project site
            </LinkChip>{" "}
            and{" "}
            <LinkChip href="#" boxed={boxed}>
              a chip without an icon
            </LinkChip>
            .
          </p>
        </div>
      ))}
    </div>
  ),
};

/** A long label is cut, not wrapped. */
export const Truncated: Story = {
  args: {
    boxed: true,
    href: "#",
    children: "a-file-with-a-very-long-name-that-cannot-fit.md",
  },
  decorators: [withWidth("max-w-56")],
};

/** In running text, the label breaks with the words around it, and each line's piece is framed. */
export const Wrap: Story = {
  args: {
    wrap: true,
    boxed: true,
    icon: CircleDotIcon,
    href: "#",
    children: (
      <>
        <span className="whitespace-nowrap select-all text-muted-foreground">
          T-12
        </span>
        <span className="select-none">
          {" "}
          Make the attachment viewer remember its zoom between files
        </span>
      </>
    ),
  },
  decorators: [withSentence, withWidth("max-w-sm")],
};

/**
 * A control of its own at the end: a press on the words opens the guide, one on the icon saves it.
 * It slides out under a pointer or on focus, and stands in the line on touch.
 */
export const Action: Story = {
  args: {
    action: (
      <LinkChipAction
        asChild
        aria-label="Download Release guide"
        tooltip="Download"
      >
        <a href="#download" download="release.md">
          <DownloadIcon />
        </a>
      </LinkChipAction>
    ),
  },
  decorators: [withSentence, withWidth("max-w-xl")],
};

/** A menu at the end, whose trigger is the action. It stays out while the menu is open. */
export const ActionMenu: Story = {
  args: {
    wrap: true,
    icon: CircleDotIcon,
    href: "#",
    children: "Make the attachment viewer remember its zoom between files",
    action: (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <LinkChipAction aria-label="More for this issue">
            <ChevronDownIcon />
          </LinkChipAction>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Copy link</DropdownMenuItem>
          <DropdownMenuItem>Close issue</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ),
  },
  decorators: [withSentence, withWidth("max-w-sm")],
};

/** A router's link as the chip. */
export const AsChild: Story = {
  render: (args) => (
    <LinkChip {...args} asChild>
      <a href="/docs/release">Release guide</a>
    </LinkChip>
  ),
};

/**
 * Plain and boxed, cut and wrapped, with an icon and without, then with an action at the end, for the
 * computed-style probe.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [withWidth("max-w-xl")],
  render: (args) => (
    <div className="flex flex-col gap-2 text-prose-sm leading-prose-sm">
      {[false, true].flatMap((boxed) =>
        [false, true].flatMap((wrap) =>
          [true, false].map((icon) => (
            <p key={`${boxed}-${wrap}-${icon}`}>
              Read{" "}
              <LinkChip
                {...args}
                boxed={boxed}
                wrap={wrap}
                icon={icon ? GlobeIcon : undefined}
                href="#chip"
              >
                {`${boxed ? "boxed" : "plain"} ${wrap ? "wrapped" : "cut"} ${icon ? "icon" : "bare"}`}
              </LinkChip>{" "}
              first.
            </p>
          )),
        ),
      )}
      {[false, true].flatMap((boxed) =>
        [false, true].map((wrap) => (
          <p key={`${boxed}-${wrap}`}>
            Read{" "}
            <LinkChip
              {...args}
              boxed={boxed}
              wrap={wrap}
              href="#chip"
              action={
                <LinkChipAction aria-label="Download">
                  <DownloadIcon />
                </LinkChipAction>
              }
            >
              {`${boxed ? "boxed" : "plain"} ${wrap ? "wrapped" : "cut"} action`}
            </LinkChip>{" "}
            first.
          </p>
        )),
      )}
    </div>
  ),
};

/**
 * In a box as wide as what it holds (a table's cell, an `inline-block`, an item of a flex row) the
 * name is whole. In one with less room than the name it is cut where the box ends, and the box does
 * not scroll.
 */
export const SizedByIt: Story = {
  tags: ["edge", "!autodocs"],
  args: { children: "report.pdf", href: "#report" },
  render: (args) => {
    const chips = [
      <LinkChip key="plain" {...args} />,
      <LinkChip
        key="action"
        {...args}
        action={
          <LinkChipAction aria-label="Download report.pdf">
            <DownloadIcon />
          </LinkChipAction>
        }
      />,
    ];
    return (
      <div className="flex flex-col items-start gap-3 text-ui">
        <table>
          <tbody>
            <tr>
              {chips.map((chip) => (
                <td key={chip.key}>{chip}</td>
              ))}
            </tr>
          </tbody>
        </table>
        {chips.map((chip) => (
          <span key={chip.key} className="inline-block">
            {chip}
          </span>
        ))}
        <div className="flex gap-4">
          {chips.map((chip) => (
            <span key={chip.key}>{chip}</span>
          ))}
        </div>
        {chips.map((chip) => (
          <div key={chip.key} data-narrow className="w-14 overflow-x-auto">
            {chip}
          </div>
        ))}
      </div>
    );
  },
  play: async ({ canvas, canvasElement }) => {
    const links = canvas.getAllByRole("link");
    expect(links).toHaveLength(8);
    for (const link of links) {
      const cut = link.scrollWidth > link.clientWidth;
      expect(cut).toBe(link.closest("[data-narrow]") !== null);
    }
    for (const box of canvasElement.querySelectorAll("[data-narrow]")) {
      expect(box.scrollWidth).toBe(box.clientWidth);
    }
  },
};
