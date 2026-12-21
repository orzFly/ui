import { Badge } from "@orz/ui/components/badge";
import { Banner } from "@orz/ui/components/banner";
import { Masthead } from "@orz/ui/components/masthead";
import { SearchInput } from "@orz/ui/components/search-input";
import { TabNav, TabNavLink } from "@orz/ui/components/tab-nav";
import { isPlainClick } from "@orz/ui/lib/link";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import {
  ArrowUpRightIcon,
  BookIcon,
  CircleCheckIcon,
  KanbanIcon,
  TagIcon,
} from "lucide-react";
import { useState } from "react";
import { within } from "storybook/test";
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

/**
 * Rows too narrow for their links, each in a box of its own width: links folded into the ⋯ past
 * the current one, the current one cut short beside the ⋯, and every link folded, the ⋯ wearing
 * the current mark. Each link's words are its own across the matrix, so a computed-style probe
 * (`scripts/style-probe.ts`) pairs each part before a change with the same one after it.
 */
const NARROW = [
  {
    width: "w-56",
    name: "Folded",
    current: "Inbox",
    links: ["Starred", "Inbox", "Sent", "Drafts", "Archive", "Spam"],
  },
  {
    width: "w-24",
    name: "Cut",
    current: "Integrations",
    links: ["Integrations", "Webhooks", "Tokens"],
  },
  {
    width: "w-16",
    name: "Current folded",
    current: "Members",
    links: ["Members", "Billing", "Audit"],
  },
] as const;

/**
 * The cut row and the folded one again on a masthead, which draws the current mark under the
 * words.
 */
const NARROW_ON_A_MASTHEAD = [
  {
    width: "w-24",
    name: "Cut, on a masthead",
    current: "Notifications",
    links: ["Notifications", "Preferences"],
  },
  {
    width: "w-16",
    name: "Current folded, on a masthead",
    current: "Profile",
    links: ["Profile", "Sessions"],
  },
] as const;

/**
 * Every look a row of links draws, each row and link under a name of its own: a wide row holding
 * the current link, plain links, an icon before the words and one after, a count, a count with
 * its own icon, and a router's link passed with `asChild`; narrow rows with links folded into
 * the ⋯, the current one cut short, and every link folded with the ⋯ wearing the current mark;
 * a row in a banner beside a search that grows (`flex-1 basis-0`), its current link holding an
 * icon and a count; rows on a masthead, as its child and in boxes of their own, cut and folded;
 * a row in a flex column, sized by its links alone; and rows whose caller sizes them
 * (`min-w-0 flex-1`, `w-full`).
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-6">
      <TabNav {...args} aria-label="Wide" overflowLabel="More sections (wide)">
        <TabNavLink href="#conversation" current>
          Conversation
        </TabNavLink>
        <TabNavLink href="#commits">Commits</TabNavLink>
        <TabNavLink href="#checks">
          <CircleCheckIcon />
          Checks
        </TabNavLink>
        <TabNavLink href="#files">
          Files changed
          <Badge variant="secondary">12</Badge>
        </TabNavLink>
        <TabNavLink href="#releases">
          Releases
          <Badge variant="secondary">
            <TagIcon />3
          </Badge>
        </TabNavLink>
        <TabNavLink asChild>
          <a href="#wiki">Wiki</a>
        </TabNavLink>
        <TabNavLink href="#storybook">
          Storybook
          <ArrowUpRightIcon />
        </TabNavLink>
      </TabNav>
      <div className="flex flex-wrap items-start gap-6">
        {NARROW.map(({ width, name, current, links }) => (
          <div key={name} className={width}>
            <TabNav
              {...args}
              aria-label={name}
              overflowLabel={`More sections (${name.toLowerCase()})`}
            >
              {links.map((link) => (
                <TabNavLink
                  key={link}
                  href={`#${link.toLowerCase()}`}
                  current={link === current}
                >
                  {link}
                </TabNavLink>
              ))}
            </TabNav>
          </div>
        ))}
      </div>
      <Banner asChild className="flex items-center gap-3 px-3">
        <header>
          <span className="min-w-0 truncate font-semibold text-ui">
            Website relaunch
          </span>
          <TabNav
            {...args}
            aria-label="In a banner"
            overflowLabel="More sections (in a banner)"
          >
            <TabNavLink href="#board" current>
              <KanbanIcon />
              Board
              <Badge variant="secondary">4</Badge>
            </TabNavLink>
            <TabNavLink href="#list">List</TabNavLink>
            <TabNavLink href="#insights">Insights</TabNavLink>
          </TabNav>
          <SearchInput
            aria-label="Search issues"
            placeholder="Search…"
            className="my-2 max-w-64 min-w-32 flex-1 basis-0"
          />
        </header>
      </Banner>
      <Masthead asChild className="flex h-14 items-center gap-3 px-3">
        <header>
          <span className="font-semibold text-ui">Tasks</span>
          <TabNav
            {...args}
            aria-label="On a masthead"
            overflowLabel="More sections (on a masthead)"
          >
            <TabNavLink href="#today" current>
              Today
            </TabNavLink>
            <TabNavLink href="#upcoming">
              Upcoming
              <Badge variant="secondary">9</Badge>
            </TabNavLink>
            <TabNavLink href="#logbook">
              <BookIcon />
              Logbook
            </TabNavLink>
          </TabNav>
        </header>
      </Masthead>
      <Masthead asChild className="flex h-14 items-center gap-6 px-3">
        <header>
          {NARROW_ON_A_MASTHEAD.map(({ width, name, current, links }) => (
            <div key={name} className={width}>
              <TabNav
                {...args}
                aria-label={name}
                overflowLabel={`More sections (${name.toLowerCase()})`}
              >
                {links.map((link) => (
                  <TabNavLink
                    key={link}
                    href={`#${link.toLowerCase()}`}
                    current={link === current}
                  >
                    {link}
                  </TabNavLink>
                ))}
              </TabNav>
            </div>
          ))}
        </header>
      </Masthead>
      <div className="flex flex-col">
        <TabNav
          {...args}
          aria-label="In a column"
          overflowLabel="More sections (in a column)"
        >
          <TabNavLink href="#summary" current>
            Summary
          </TabNavLink>
          <TabNavLink href="#timeline">Timeline</TabNavLink>
          <TabNavLink href="#reviews">Reviews</TabNavLink>
        </TabNav>
      </div>
      <div className="flex items-center gap-3">
        <span className="font-semibold text-ui">Repository</span>
        <TabNav
          {...args}
          aria-label="Grown by its caller"
          overflowLabel="More sections (grown by its caller)"
          className="min-w-0 flex-1"
        >
          <TabNavLink href="#code" current>
            Code
          </TabNavLink>
          <TabNavLink href="#issues">Issues</TabNavLink>
          <TabNavLink href="#pulls">Pulls</TabNavLink>
        </TabNav>
      </div>
      <TabNav
        {...args}
        aria-label="Full width"
        overflowLabel="More sections (full width)"
        className="w-full"
      >
        <TabNavLink href="#details" current>
          Details
        </TabNavLink>
        <TabNavLink href="#history">History</TabNavLink>
        <TabNavLink href="#settings">Settings</TabNavLink>
      </TabNav>
    </div>
  ),
};

/**
 * The ⋯ of a row too narrow for any link but the current one, which is cut short beside it,
 * opened: the folded links as rows of its menu, one with an icon, one with a count and one a
 * router's link passed with `asChild`. The ⋯ is not the current one here, so its open look is
 * its own, not the current mark's.
 */
export const MatrixOverflowOpen: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  decorators: [withWidth("w-24")],
  args: { "aria-label": "Sections", overflowLabel: "More sections" },
  render: (args) => (
    <TabNav {...args}>
      <TabNavLink href="#guidelines" current>
        Guidelines
      </TabNavLink>
      <TabNavLink href="#start">Start</TabNavLink>
      <TabNavLink href="#checks">
        <CircleCheckIcon />
        Checks
      </TabNavLink>
      <TabNavLink href="#files">
        Files changed
        <Badge variant="secondary">12</Badge>
      </TabNavLink>
      <TabNavLink asChild>
        <a href="#wiki">Wiki</a>
      </TabNavLink>
      <TabNavLink href="#storybook">
        Storybook
        <ArrowUpRightIcon />
      </TabNavLink>
    </TabNav>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    // The ⋯ stays out of reach until the row is measured and folds a link.
    await userEvent.click(
      await canvas.findByRole("button", { name: "More sections" }),
    );
    await within(canvasElement.ownerDocument.body).findByRole("menu");
  },
};

/**
 * The matrix on a phone, under a finger: each link's hit area, each row the touch spacing tall,
 * the ⋯ at least as wide, and the wide rows folding.
 */
export const MatrixOnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: false },
  },
  parameters: { docs: { story: { inline: false } } },
  render: Matrix.render,
};

/**
 * The same links on a phone in a row too narrow even for the current one, the ⋯ wearing the
 * current mark, opened: its menu rises as a sheet the screen's width, the current link marked
 * in it.
 */
export const MatrixOverflowOnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: false },
  },
  parameters: { docs: { story: { inline: false } } },
  decorators: [withWidth("w-16")],
  args: MatrixOverflowOpen.args,
  render: MatrixOverflowOpen.render,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole("button", {
        name: "More sections (current: Guidelines)",
      }),
    );
    await within(canvasElement.ownerDocument.body).findByRole("menu");
  },
};
