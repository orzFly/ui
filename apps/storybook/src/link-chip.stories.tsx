import { LinkChip } from "@orz/ui/components/link-chip";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { CircleDotIcon, FileTextIcon, GlobeIcon } from "lucide-react";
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
  argTypes: { icon: { control: false } },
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

/** A router's link as the chip. */
export const AsChild: Story = {
  render: (args) => (
    <LinkChip {...args} asChild>
      <a href="/docs/release">Release guide</a>
    </LinkChip>
  ),
};

/** Plain and boxed, cut and wrapped, with an icon and without, for the computed-style probe. */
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
    </div>
  ),
};
