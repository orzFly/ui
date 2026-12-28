import { Badge } from "@orz/ui/components/badge";
import {
  NavList,
  NavListCount,
  NavListGroup,
  NavListGroupContent,
  NavListGroupRow,
  NavListGroupToggle,
  NavListHeading,
  NavListItem,
  NavListLink,
} from "@orz/ui/components/nav-list";
import { isPlainClick } from "@orz/ui/lib/link";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  ArchiveIcon,
  ArrowUpRightIcon,
  BookOpenIcon,
  FileTextIcon,
  FolderIcon,
  InboxIcon,
  SendIcon,
  StarIcon,
  TagIcon,
} from "lucide-react";
import { type MouseEvent, useState } from "react";
import { withRtl, withWidth } from "./decorators.tsx";

const FOLDERS = [
  { title: "Inbox", Icon: InboxIcon, count: 8 },
  { title: "Starred", Icon: StarIcon, count: 0 },
  { title: "Sent", Icon: SendIcon, count: 0 },
  { title: "Drafts", Icon: FileTextIcon, count: 1 },
  { title: "Archive", Icon: ArchiveIcon, count: 0 },
];

const LABELS = ["review", "ci", "design", "release"];

const meta = {
  title: "ui/Primitives/NavList",
  component: NavList,
  parameters: { guidelines: "/guidelines/patterns/navigation/" },
  args: { "aria-label": "Folders" },
  argTypes: { variant: { control: "inline-radio", options: ["rows", "rail"] } },
  decorators: [withWidth("max-w-60")],
  render: function Render(args) {
    const [current, setCurrent] = useState("Inbox");
    return (
      <NavList {...args}>
        {FOLDERS.map(({ title, Icon, count }) => (
          <NavListItem key={title}>
            <NavListLink current={title === current} asChild>
              <button type="button" onClick={() => setCurrent(title)}>
                <Icon />
                {title}
                {count > 0 && <NavListCount>{count}</NavListCount>}
              </button>
            </NavListLink>
          </NavListItem>
        ))}
      </NavList>
    );
  },
} satisfies Meta<typeof NavList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

const GROUPS = [
  {
    heading: "Folders",
    places: FOLDERS.map(({ title, Icon }) => ({ title, Icon })),
  },
  {
    heading: "Labels",
    places: LABELS.map((title) => ({ title, Icon: TagIcon })),
  },
];

/** Groups under headings, each an item holding its heading and its own list. */
export const Headings: Story = {
  args: { "aria-label": "Mail" },
  render: function Render(args) {
    const [current, setCurrent] = useState("Inbox");
    return (
      <NavList {...args}>
        {GROUPS.map(({ heading, places }) => (
          <NavListItem key={heading}>
            <NavListHeading asChild>
              <h2>{heading}</h2>
            </NavListHeading>
            <NavList>
              {places.map(({ title, Icon }) => (
                <NavListItem key={title}>
                  <NavListLink current={title === current} asChild>
                    <button type="button" onClick={() => setCurrent(title)}>
                      <Icon />
                      {title}
                    </button>
                  </NavListLink>
                </NavListItem>
              ))}
            </NavList>
          </NavListItem>
        ))}
      </NavList>
    );
  },
};

const REGIONS = [
  { id: "signature", label: "Signature", depth: 0 },
  { id: "ihdr", label: "IHDR", depth: 0 },
  { id: "width", label: "Width", depth: 1 },
  { id: "height", label: "Height", depth: 1 },
  { id: "idat", label: "IDAT", depth: 0 },
];

/** Nested places indented by `depth`, the one in view marked `current="location"`. */
export const Nested: Story = {
  args: { "aria-label": "PNG" },
  render: function Render(args) {
    const [current, setCurrent] = useState("width");
    return (
      <NavList {...args}>
        {REGIONS.map(({ id, label, depth }) => (
          <NavListItem key={id}>
            <NavListLink
              current={id === current && "location"}
              depth={depth}
              asChild
            >
              <button type="button" onClick={() => setCurrent(id)}>
                {label}
              </button>
            </NavListLink>
          </NavListItem>
        ))}
      </NavList>
    );
  },
};

const ARCHIVE = ["2026", "2025", "2024"];

/**
 * Groups the reader opens and closes. A group that is a place heads itself with a
 * `NavListGroupRow`: its link goes to the place, the toggle at the row's end opens the group. A
 * group with no page of its own makes its heading the toggle. Until the reader chooses, a group is
 * open exactly while it holds the current place.
 */
export const Groups: Story = {
  args: { "aria-label": "Mail" },
  render: function Render(args) {
    const [current, setCurrent] = useState("Inbox");
    const go = (place: string) => (event: MouseEvent) => {
      if (!isPlainClick(event)) return;
      event.preventDefault();
      setCurrent(place);
    };
    return (
      <NavList {...args}>
        {FOLDERS.slice(0, 4).map(({ title, Icon, count }) => (
          <NavListItem key={title}>
            <NavListLink
              href={`#${title.toLowerCase()}`}
              current={title === current}
              onClick={go(title)}
            >
              <Icon />
              {title}
              {count > 0 && <NavListCount>{count}</NavListCount>}
            </NavListLink>
          </NavListItem>
        ))}
        <NavListItem>
          <NavListGroup>
            <NavListGroupRow>
              <NavListLink
                href="#archive"
                current={current === "Archive"}
                onClick={go("Archive")}
              >
                <ArchiveIcon />
                Archive
              </NavListLink>
              <NavListGroupToggle />
            </NavListGroupRow>
            <NavListGroupContent>
              <NavList>
                {ARCHIVE.map((year) => (
                  <NavListItem key={year}>
                    <NavListLink
                      href={`#archive-${year}`}
                      depth={1}
                      current={year === current}
                      onClick={go(year)}
                    >
                      <FolderIcon />
                      {year}
                    </NavListLink>
                  </NavListItem>
                ))}
              </NavList>
            </NavListGroupContent>
          </NavListGroup>
        </NavListItem>
        <NavListItem>
          <NavListGroup defaultOpen>
            <NavListHeading asChild>
              <h2>
                <NavListGroupToggle>Labels</NavListGroupToggle>
              </h2>
            </NavListHeading>
            <NavListGroupContent>
              <NavList>
                {LABELS.map((label) => (
                  <NavListItem key={label}>
                    <NavListLink
                      href={`#${label}`}
                      current={label === current}
                      onClick={go(label)}
                    >
                      <TagIcon />
                      {label}
                    </NavListLink>
                  </NavListItem>
                ))}
              </NavList>
            </NavListGroupContent>
          </NavListGroup>
        </NavListItem>
      </NavList>
    );
  },
};

/** Both kinds of group closed over the current place: each head is drawn as current. */
export const ClosedGroupHoldingCurrent: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="flex flex-col gap-4">
      <NavList {...args}>
        <NavListItem>
          <NavListGroup defaultOpen={false}>
            <NavListGroupRow>
              <NavListLink href="#archive">
                <ArchiveIcon />
                Archive
              </NavListLink>
              <NavListGroupToggle />
            </NavListGroupRow>
            <NavListGroupContent>
              <NavList>
                {ARCHIVE.map((year) => (
                  <NavListItem key={year}>
                    <NavListLink
                      href={`#archive-${year}`}
                      depth={1}
                      current={year === "2025"}
                    >
                      <FolderIcon />
                      {year}
                    </NavListLink>
                  </NavListItem>
                ))}
              </NavList>
            </NavListGroupContent>
          </NavListGroup>
        </NavListItem>
      </NavList>
      <NavList {...args}>
        <NavListItem>
          <NavListGroup defaultOpen={false}>
            <NavListHeading asChild>
              <h2>
                <NavListGroupToggle>Labels</NavListGroupToggle>
              </h2>
            </NavListHeading>
            <NavListGroupContent>
              <NavList>
                {LABELS.map((label) => (
                  <NavListItem key={label}>
                    <NavListLink href={`#${label}`} current={label === "ci"}>
                      <TagIcon />
                      {label}
                    </NavListLink>
                  </NavListItem>
                ))}
              </NavList>
            </NavListGroupContent>
          </NavListGroup>
        </NavListItem>
      </NavList>
    </div>
  ),
};

/** A head too long for its row cuts off before the toggle, which stays at the row's end. */
export const LongGroupName: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [withWidth("max-w-40")],
  render: (args) => (
    <NavList {...args}>
      <NavListItem>
        <NavListGroup>
          <NavListGroupRow>
            <NavListLink href="#archive">
              <ArchiveIcon />
              <span className="truncate">
                Archived correspondence from earlier years
              </span>
            </NavListLink>
            <NavListGroupToggle />
          </NavListGroupRow>
          <NavListGroupContent>
            <NavList>
              {ARCHIVE.map((year) => (
                <NavListItem key={year}>
                  <NavListLink href={`#archive-${year}`} depth={1}>
                    <FolderIcon />
                    {year}
                  </NavListLink>
                </NavListItem>
              ))}
            </NavList>
          </NavListGroupContent>
        </NavListGroup>
      </NavListItem>
      <NavListItem>
        <NavListGroup defaultOpen>
          <NavListHeading asChild>
            <h2>
              <NavListGroupToggle>
                Labels shared with the whole team
              </NavListGroupToggle>
            </h2>
          </NavListHeading>
          <NavListGroupContent>
            <NavList>
              {LABELS.map((label) => (
                <NavListItem key={label}>
                  <NavListLink href={`#${label}`}>
                    <TagIcon />
                    {label}
                  </NavListLink>
                </NavListItem>
              ))}
            </NavList>
          </NavListGroupContent>
        </NavListGroup>
      </NavListItem>
    </NavList>
  ),
};

const SECTIONS = [
  { id: "spacing", label: "Spacing", depth: 0 },
  { id: "breakpoints", label: "Breakpoints", depth: 0 },
  { id: "phone", label: "On a phone", depth: 1 },
  { id: "width", label: "Width", depth: 0 },
];

/**
 * `variant="rail"`, for the sections of the page in view beside it: quiet lines, the one in view a
 * block. Its rows take the size of the text around them.
 */
export const Rail: Story = {
  args: { "aria-label": "On this page", variant: "rail" },
  render: function Render(args) {
    const [current, setCurrent] = useState("breakpoints");
    return (
      <NavList {...args}>
        {SECTIONS.map(({ id, label, depth }) => (
          <NavListItem key={id}>
            <NavListLink
              current={id === current && "location"}
              depth={depth}
              asChild
            >
              <button type="button" onClick={() => setCurrent(id)}>
                {label}
              </button>
            </NavListLink>
          </NavListItem>
        ))}
      </NavList>
    );
  },
};

const GROUP_STATES = [
  { state: "auto", defaultOpen: undefined, current: false },
  { state: "auto, current", defaultOpen: undefined, current: true },
  { state: "open", defaultOpen: true, current: false },
  { state: "closed", defaultOpen: false, current: false },
  { state: "closed, current", defaultOpen: false, current: true },
] as const;

const MATRIX = [
  {
    variant: "rows",
    count: 3,
    place: "Archive",
    Icon: ArchiveIcon,
    heading: "Labels",
    other: "rail",
  },
  {
    variant: "rail",
    count: 12,
    place: "Chapter",
    Icon: BookOpenIcon,
    heading: "Appendix",
    other: "rows",
  },
] as const;

const anchor = (name: string) =>
  `#${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}`;

/**
 * Each variant, one under the other, every name its own: places plain and current, with an icon,
 * a count, a tag, a trailing icon or a title cut off, at depth 1 and 2, and through `asChild` as a
 * link and as a button; a heading, and one holding a link. Then groups headed by a row and by a
 * heading, each untouched without and with the current place, opened, closed, and closed over
 * the current place; and a group holding a list of the other variant.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-6">
      {MATRIX.map(({ variant, count, place, Icon, heading, other }) => (
        <NavList
          {...args}
          key={variant}
          variant={variant}
          aria-label={`Matrix (${variant})`}
        >
          <NavListItem>
            <NavListHeading>{`Places (${variant})`}</NavListHeading>
          </NavListItem>
          <NavListItem>
            <NavListLink href={anchor(`plain ${variant}`)}>
              <InboxIcon />
              {`Plain (${variant})`}
            </NavListLink>
          </NavListItem>
          <NavListItem>
            <NavListLink href={anchor(`current ${variant}`)} current>
              <StarIcon />
              {`Current (${variant})`}
              <NavListCount>{count}</NavListCount>
            </NavListLink>
          </NavListItem>
          <NavListItem>
            <NavListLink
              href={anchor(`location ${variant}`)}
              current="location"
            >
              {`Location (${variant})`}
            </NavListLink>
          </NavListItem>
          <NavListItem>
            <NavListLink href={anchor(`marker ${variant}`)}>
              <TagIcon />
              <Badge variant="marker" color="blue">
                {`marker (${variant})`}
              </Badge>
            </NavListLink>
          </NavListItem>
          <NavListItem>
            <NavListLink href={anchor(`dot ${variant}`)}>
              <Badge variant="dot" color="green">
                {`dot (${variant})`}
              </Badge>
              <NavListCount>{count + 1}</NavListCount>
            </NavListLink>
          </NavListItem>
          {[1, 2].map((depth) => (
            <NavListItem key={depth}>
              <NavListLink
                href={anchor(`depth ${depth} ${variant}`)}
                depth={depth}
              >
                <FolderIcon />
                {`Depth ${depth} (${variant})`}
              </NavListLink>
            </NavListItem>
          ))}
          <NavListItem>
            <NavListLink asChild>
              <a href={anchor(`child link ${variant}`)}>
                {`Child link (${variant})`}
              </a>
            </NavListLink>
          </NavListItem>
          <NavListItem>
            <NavListLink asChild current>
              <button type="button">
                <SendIcon />
                {`Child button (${variant})`}
              </button>
            </NavListLink>
          </NavListItem>
          <NavListItem>
            <NavListLink href={anchor(`external ${variant}`)}>
              {`External (${variant})`}
              <ArrowUpRightIcon />
            </NavListLink>
          </NavListItem>
          <NavListItem>
            <NavListLink href={anchor(`long ${variant}`)}>
              <FileTextIcon />
              <span className="truncate">
                {`A title too long for its row (${variant})`}
              </span>
            </NavListLink>
          </NavListItem>
          <NavListItem>
            <NavListHeading asChild>
              <h3>
                <a href={anchor(`groups ${variant}`)}>
                  {`Groups (${variant})`}
                </a>
              </h3>
            </NavListHeading>
          </NavListItem>
          {GROUP_STATES.map(({ state, defaultOpen, current }) => (
            <NavListItem key={`${place} ${state}`}>
              <NavListGroup defaultOpen={defaultOpen}>
                <NavListGroupRow>
                  <NavListLink href={anchor(`${place} ${state}`)}>
                    <Icon />
                    {`${place} (${state})`}
                  </NavListLink>
                  <NavListGroupToggle />
                </NavListGroupRow>
                <NavListGroupContent>
                  <NavList variant={variant}>
                    <NavListItem>
                      <NavListLink
                        href={anchor(`in ${place} ${state}`)}
                        depth={1}
                        current={current}
                      >
                        {`In ${place.toLowerCase()} (${state})`}
                      </NavListLink>
                    </NavListItem>
                  </NavList>
                </NavListGroupContent>
              </NavListGroup>
            </NavListItem>
          ))}
          {GROUP_STATES.map(({ state, defaultOpen, current }) => (
            <NavListItem key={`${heading} ${state}`}>
              <NavListGroup defaultOpen={defaultOpen}>
                <NavListHeading asChild>
                  <h3>
                    <NavListGroupToggle>
                      {`${heading} (${state})`}
                    </NavListGroupToggle>
                  </h3>
                </NavListHeading>
                <NavListGroupContent>
                  <NavList variant={variant}>
                    <NavListItem>
                      <NavListLink
                        href={anchor(`in ${heading} ${state}`)}
                        current={current}
                      >
                        <TagIcon />
                        {`In ${heading.toLowerCase()} (${state})`}
                      </NavListLink>
                    </NavListItem>
                  </NavList>
                </NavListGroupContent>
              </NavListGroup>
            </NavListItem>
          ))}
          <NavListItem>
            <NavListGroup>
              <NavListGroupRow>
                <NavListLink href={anchor(`${place} holding ${other}`)}>
                  <Icon />
                  {`${place} holding ${other}`}
                </NavListLink>
                <NavListGroupToggle />
              </NavListGroupRow>
              <NavListGroupContent>
                <NavList variant={other}>
                  <NavListItem>
                    <NavListLink
                      href={anchor(`current ${other} in ${variant}`)}
                      depth={1}
                      current
                    >
                      {`Current ${other} in ${variant}`}
                    </NavListLink>
                  </NavListItem>
                  <NavListItem>
                    <NavListLink
                      href={anchor(`plain ${other} in ${variant}`)}
                      depth={1}
                    >
                      {`Plain ${other} in ${variant}`}
                    </NavListLink>
                  </NavListItem>
                </NavList>
              </NavListGroupContent>
            </NavListGroup>
          </NavListItem>
        </NavList>
      ))}
    </div>
  ),
};

/** `Matrix` in a part of the page read from the right: indents from there, counts at the other end. */
export const MatrixRightToLeft: Story = {
  tags: ["edge", "!autodocs"],
  render: Matrix.render,
  decorators: [withRtl],
};
