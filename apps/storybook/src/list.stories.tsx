import { Button } from "@orz/ui/components/button";
import { Checkbox } from "@orz/ui/components/checkbox";
import { Input } from "@orz/ui/components/input";
import {
  List,
  ListItem,
  ListItemSelect,
  ListLabel,
} from "@orz/ui/components/list";
import { useSelection } from "@orz/ui/hooks/use-selection";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileTextIcon, InboxIcon, SendIcon, StarIcon } from "lucide-react";

const ROWS = [
  { label: "Inbox", Icon: InboxIcon },
  { label: "Starred", Icon: StarIcon },
  { label: "Sent", Icon: SendIcon },
  { label: "Drafts", Icon: FileTextIcon },
];

const row = "flex min-h-row w-full items-center gap-2 px-2.5 text-left";

type Orientation = "vertical" | "horizontal";

/**
 * A row's own least height wins over the list's on touch as well, so a row that is a control, or
 * holds one, writes the touch spacing back where the list draws it: in a list down the page.
 */
const touchTall = (orientation: Orientation = "vertical") =>
  orientation === "vertical" ? " touch:min-h-touch" : "";

/** `row` for a row that is a control, or holds one, in a list running `orientation`. */
const controlRow = (orientation?: Orientation) => row + touchTall(orientation);

const meta = {
  title: "ui/Primitives/List",
  component: List,
  parameters: { guidelines: "/guidelines/foundations/composition/" },
  args: { variant: "listbox", orientation: "vertical", className: "w-56" },
  argTypes: {
    variant: {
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
              <button type="button" className={controlRow(args.orientation)}>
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

/**
 * The same rows under each variant: the listbox marks the row picked, the menu only the one
 * under the pointer.
 */
export const Variants: Story = {
  render: (args) => (
    <div className="flex flex-wrap items-start gap-6">
      {(["listbox", "menu"] as const).map((variant) => (
        <List key={variant} {...args} variant={variant}>
          <ListLabel className="px-2.5 py-1">{variant}</ListLabel>
          <ul>
            {ROWS.map(({ label, Icon }, i) => (
              <li key={label}>
                <ListItem asChild selected={variant === "listbox" && i === 1}>
                  <button
                    type="button"
                    className={controlRow(args.orientation)}
                  >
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
  args: { variant: "collection", className: "w-80" },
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

const SELECTION = `import { useSelection } from "@orz/ui/hooks/use-selection";

function Folders({ folders }: { folders: Folder[] }) {
  const selection = useSelection(folders.map((folder) => folder.name));
  return (
    <List variant="listbox" selection={selection}>
      <ul>
        {folders.map((folder) => (
          <ListItem key={folder.name} value={folder.name} asChild>
            <li className="flex min-h-row items-center gap-2 px-2.5 touch:min-h-touch">
              <ListItemSelect aria-label={\`Select \${folder.name}\`} />
              {folder.name}
            </li>
          </ListItem>
        ))}
      </ul>
    </List>
  );
}`;

/**
 * `selection` from `useSelection`, a `value` on each row and its `ListItemSelect`: a ticked row
 * is drawn picked. Click a box, Shift-click another for the run between, or press a box and
 * drag down the others to tick each row the pointer crosses, from a ticked box to untick them.
 */
export const Selection: Story = {
  parameters: { docs: { source: { code: SELECTION, language: "tsx" } } },
  render: function Render(args) {
    const selection = useSelection(ROWS.map(({ label }) => label));
    return (
      <List {...args} selection={selection}>
        <ul>
          {ROWS.map(({ label, Icon }) => (
            <ListItem key={label} value={label} asChild>
              <li className={controlRow(args.orientation)}>
                <ListItemSelect aria-label={`Select ${label}`} />
                <Icon className="size-4" />
                {label}
              </li>
            </ListItem>
          ))}
        </ul>
      </List>
    );
  },
};

/** The row the keys are on while focus stays in a field, as a search box's results. */
export const Highlighted: Story = {
  render: (args) => (
    <List {...args}>
      <ul>
        {ROWS.map(({ label, Icon }, i) => (
          <li key={label}>
            <ListItem asChild highlighted={i === 1}>
              <button type="button" className={controlRow(args.orientation)}>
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

/** Each variant across and down, plain and framed, as the matrix draws them. */
const MATRIX = (["vertical", "horizontal"] as const).flatMap((orientation) =>
  (["listbox", "menu", "collection"] as const).flatMap((variant) =>
    [false, true].map((framed) => ({
      variant,
      orientation,
      framed,
      name: `${variant}, ${orientation}${framed ? ", framed" : ""}`,
    })),
  ),
);
const MATRIX_KEYS = MATRIX.map(({ name }) => name);

/** A row's states, each alone and the pairs a listbox draws as one of them. */
const MATRIX_STATES = [
  ["rest", {}],
  ["current", { current: true }],
  ["highlighted", { highlighted: true }],
  ["selected", { selected: true }],
  ["current and selected", { current: true, selected: true }],
  ["highlighted and selected", { highlighted: true, selected: true }],
] as const;

/** An `li` that is the row itself, where `row` is the button or link inside one. */
const cell = "flex min-h-row items-center gap-2 px-2.5";

/** `cell` for a row that holds a control, in a list running `orientation`. */
const controlCell = (orientation?: Orientation) =>
  cell + touchTall(orientation);

/**
 * Every variant across and down, plain and framed: a row in each state, a row that is a button,
 * one that is a link, one holding its box and one holding a field; then lists inside a list's row.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: function Render(args) {
    const selection = useSelection(MATRIX_KEYS);
    return (
      <div className="grid gap-6">
        {(["vertical", "horizontal"] as const).map((orientation) => (
          <div
            key={orientation}
            className={
              orientation === "vertical"
                ? "flex flex-wrap items-start gap-4"
                : "grid gap-4"
            }
          >
            {MATRIX.filter((list) => list.orientation === orientation).map(
              ({ variant, framed, name }) => (
                <List
                  {...args}
                  key={name}
                  variant={variant}
                  orientation={orientation}
                  framed={framed}
                  selection={selection}
                  className={orientation === "vertical" ? "w-56" : undefined}
                >
                  <ListLabel className="px-2.5 py-1">{name}</ListLabel>
                  <ul
                    className={
                      orientation === "horizontal"
                        ? "flex flex-wrap"
                        : undefined
                    }
                  >
                    {MATRIX_STATES.map(([state, flags]) => (
                      <ListItem key={state} asChild {...flags}>
                        <li aria-label={`${name}: ${state}`} className={cell}>
                          {state}
                        </li>
                      </ListItem>
                    ))}
                    <li>
                      <ListItem asChild>
                        <button
                          type="button"
                          aria-label={`${name}: inbox button`}
                          className={controlRow(orientation)}
                        >
                          <InboxIcon className="size-4" />
                          Inbox
                        </button>
                      </ListItem>
                    </li>
                    <li>
                      <ListItem asChild>
                        <a
                          href="#matrix-sent"
                          aria-label={`${name}: sent link`}
                          className={controlRow(orientation)}
                        >
                          <SendIcon className="size-4" />
                          Sent
                        </a>
                      </ListItem>
                    </li>
                    <ListItem asChild value={name}>
                      <li
                        aria-label={`${name}: box`}
                        className={controlCell(orientation)}
                      >
                        <ListItemSelect aria-label={`Select ${name}`} />
                        Box
                      </li>
                    </ListItem>
                    <ListItem asChild>
                      <li
                        aria-label={`${name}: field`}
                        className={controlCell(orientation)}
                      >
                        <Input
                          aria-label={`${name}, field`}
                          placeholder="Field"
                        />
                      </li>
                    </ListItem>
                  </ul>
                </List>
              ),
            )}
          </div>
        ))}
        <List {...args} variant="collection" framed className="w-80">
          <ListLabel className="px-2.5 py-1">Lists in a collection</ListLabel>
          <ul>
            <ListItem asChild>
              <li aria-label="Nesting: collection row" className={cell}>
                Collection row
              </li>
            </ListItem>
            <ListItem asChild>
              <li aria-label="Nesting: row holding a listbox" className="py-1">
                <List variant="listbox">
                  <ul>
                    <li>
                      <ListItem asChild current>
                        <button
                          type="button"
                          aria-label="Nested listbox: current"
                          className={controlRow()}
                        >
                          Current
                        </button>
                      </ListItem>
                    </li>
                    <li>
                      <ListItem asChild>
                        <button
                          type="button"
                          aria-label="Nested listbox: rest"
                          className={controlRow()}
                        >
                          Rest
                        </button>
                      </ListItem>
                    </li>
                  </ul>
                </List>
              </li>
            </ListItem>
            <ListItem asChild>
              <li
                aria-label="Nesting: row holding a collection across"
                className="py-1"
              >
                <List variant="collection" orientation="horizontal">
                  <ul className="flex">
                    {["first", "second", "third"].map((place) => (
                      <ListItem key={place} asChild>
                        <li
                          aria-label={`Nested collection: ${place}`}
                          className={cell}
                        >
                          {place}
                        </li>
                      </ListItem>
                    ))}
                  </ul>
                </List>
              </li>
            </ListItem>
          </ul>
        </List>
      </div>
    );
  },
};
