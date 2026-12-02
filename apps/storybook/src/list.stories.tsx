import { Button } from "@orz/ui/components/button";
import { Checkbox } from "@orz/ui/components/checkbox";
import { List, ListItem, ListLabel } from "@orz/ui/components/list";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileTextIcon, InboxIcon, SendIcon, StarIcon } from "lucide-react";

const ROWS = [
  { label: "Inbox", Icon: InboxIcon },
  { label: "Starred", Icon: StarIcon },
  { label: "Sent", Icon: SendIcon },
  { label: "Drafts", Icon: FileTextIcon },
];

const row = "flex min-h-row w-full items-center gap-2 px-2.5 text-left";

const meta = {
  title: "ui/Primitives/List",
  component: List,
  parameters: { guidelines: "/guidelines/foundations/styles/" },
  args: { purpose: "listbox", orientation: "vertical", className: "w-56" },
  argTypes: {
    purpose: {
      control: "inline-radio",
      options: ["listbox", "menu", "collection"],
    },
    orientation: {
      control: "inline-radio",
      options: ["vertical", "horizontal"],
    },
  },
  render: (args) => (
    <List {...args}>
      <ListLabel className="px-2.5 py-1">Folders</ListLabel>
      <ul>
        {ROWS.map(({ label, Icon }, i) => (
          <li key={label}>
            <ListItem asChild selected={i === 1}>
              <button type="button" className={row}>
                <Icon className="size-4" />
                {label}
              </button>
            </ListItem>
          </li>
        ))}
      </ul>
    </List>
  ),
} satisfies Meta<typeof List>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** The same rows under each purpose: switch the toolbar's Style to Raymond to see them part. */
export const Purposes: Story = {
  render: (args) => (
    <div className="flex flex-wrap items-start gap-6">
      {(["listbox", "menu"] as const).map((purpose) => (
        <List key={purpose} {...args} purpose={purpose}>
          <ListLabel className="px-2.5 py-1">{purpose}</ListLabel>
          <ul>
            {ROWS.map(({ label, Icon }, i) => (
              <li key={label}>
                <ListItem asChild selected={purpose === "listbox" && i === 1}>
                  <button type="button" className={row}>
                    <Icon className="size-4" />
                    {label}
                  </button>
                </ListItem>
              </li>
            ))}
          </ul>
        </List>
      ))}
    </div>
  ),
};

/** Things the user keeps, each row with its own action and none of them picked. */
export const Collection: Story = {
  args: { purpose: "collection", className: "w-80" },
  render: (args) => (
    <List {...args}>
      <ul>
        {ROWS.map(({ label, Icon }) => (
          <ListItem key={label} asChild>
            <li className="flex items-center gap-2 py-2">
              <Icon className="size-4" />
              <span className="flex-1">{label}</span>
              <Button variant="outline" size="sm">
                Rename…
              </Button>
            </li>
          </ListItem>
        ))}
      </ul>
    </List>
  ),
};

/**
 * A list set in the flow of a surface (a card, a sheet, a pane), rather than filling a column,
 * draws its own frame.
 */
export const Framed: Story = {
  args: { framed: true },
};

/** The row whose item is open beside the list, among rows ticked by their checkboxes. */
export const Current: Story = {
  render: (args) => (
    <List {...args}>
      <ul>
        {ROWS.map(({ label, Icon }, i) => (
          <ListItem
            key={label}
            asChild
            current={i === 0}
            selected={i === 2 || i === 3}
          >
            <li className="flex items-center gap-2 pl-2.5">
              <Checkbox
                checked={i === 2 || i === 3}
                aria-label={`Select ${label}`}
              />
              <button
                type="button"
                aria-current={i === 0 ? "true" : undefined}
                className={row}
              >
                <Icon className="size-4" />
                {label}
              </button>
            </li>
          </ListItem>
        ))}
      </ul>
    </List>
  ),
};

/** The row the keys are on while focus stays in a field, as a search box's results. */
export const Highlighted: Story = {
  render: (args) => (
    <List {...args}>
      <ul>
        {ROWS.map(({ label, Icon }, i) => (
          <li key={label}>
            <ListItem asChild highlighted={i === 1}>
              <button type="button" className={row}>
                <Icon className="size-4" />
                {label}
              </button>
            </ListItem>
          </li>
        ))}
      </ul>
    </List>
  ),
};
