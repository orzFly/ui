import { Masthead } from "@orz/ui/components/masthead";
import { TabNav, TabNavLink } from "@orz/ui/components/tab-nav";
import { isPlainClick } from "@orz/ui/lib/link";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { ArrowUpRightIcon } from "lucide-react";
import { useState } from "react";
import { withWidth } from "./decorators.tsx";

const SECTIONS = ["Start", "Guidelines", "Demos"];

/** A masthead round the story, as a site's sections stand in one. */
const withMasthead: Decorator = (Story) => (
  <Masthead className="flex h-14 items-center px-3">
    <Story />
  </Masthead>
);

const meta = {
  title: "ui/Primitives/TabNav",
  component: TabNav,
  parameters: { guidelines: "/guidelines/patterns/navigation/" },
  args: { "aria-label": "Site" },
  render: function Render(args) {
    const [current, setCurrent] = useState("Guidelines");
    return (
      <TabNav {...args}>
        {SECTIONS.map((section) => (
          <TabNavLink
            key={section}
            href={`#${section.toLowerCase()}`}
            current={section === current}
            onClick={(event) => {
              if (!isPlainClick(event)) return;
              event.preventDefault();
              setCurrent(section);
            }}
          >
            {section}
          </TabNavLink>
        ))}
        <TabNavLink href="#storybook">
          Storybook
          <ArrowUpRightIcon />
        </TabNavLink>
      </TabNav>
    );
  },
} satisfies Meta<typeof TabNav>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/**
 * On a masthead, which has no rule to press on: the current link is underlined under its words,
 * in them, and a focused link's ring stands just inside its edge.
 */
export const InMasthead: Story = {
  decorators: [withMasthead],
};

/** Too narrow for every link: the last ones wait in the ⋯, the current one stays. */
export const Overflow: Story = {
  decorators: [withWidth("w-56")],
};

/** Too narrow for the current link and the ⋯: the current link keeps two letters and an ellipsis. */
export const CurrentCutShort: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [withWidth("w-24")],
};

/** Too narrow even for that: the ⋯ alone, wearing the current mark. */
export const CurrentInMenu: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [withWidth("w-16")],
};
