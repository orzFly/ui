import { Button } from "@orz/ui/components/button";
import { Checkbox } from "@orz/ui/components/checkbox";
import { Input } from "@orz/ui/components/input";
import {
  List,
  ListItem,
  ListItemSelect,
  ListLabel,
  ListSet as ListSetView,
} from "@orz/ui/components/list";
import { useSelection } from "@orz/ui/hooks/use-selection";
import { isPlainClick } from "@orz/ui/lib/link";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileTextIcon, InboxIcon, SendIcon, StarIcon } from "lucide-react";
import { useState } from "react";

const ROWS = [
  { label: "Inbox", Icon: InboxIcon },
  { label: "Starred", Icon: StarIcon },
  { label: "Sent", Icon: SendIcon },
  { label: "Drafts", Icon: FileTextIcon },
];

const row = "flex min-h-row w-full items-center gap-2 px-2.5 text-left";

/** Mail by the day, a line of it as an inbox shows it. */
const DAYS = [
  {
    day: "Oct 27",
    threads: [
      { id: "release", from: "Alice", subject: "Release notes for 0.4" },
      { id: "retry", from: "bot-one", subject: "Retry once, then give up" },
      { id: "fonts", from: "Newcomer", subject: "Which font is this?" },
    ],
  },
  {
    day: "Oct 26",
    threads: [
      { id: "audit", from: "claude-agent", subject: "Contrast audit" },
      { id: "links", from: "bot-one", subject: "Broken links: none found" },
    ],
  },
];
const THREADS = DAYS.flatMap(({ threads }) => threads);

/** An `li` that is the row itself, where `row` is the button or link inside one. */
const cell = "flex min-h-row items-center gap-2 px-2.5";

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
      <ListLabel>Folders</ListLabel>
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
          <ListLabel>{variant}</ListLabel>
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

/** Its rows as blocks laid in a groove of the list's own, the heading over them cut into it. */
export const Framed: Story = {
  args: { framed: true },
};

/** The row whose item is open, among rows ticked by their checkboxes. */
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

const BESIDE = `<div className="flex gap-6">
  <List variant="listbox" framed beside="md">
    <ul>
      {threads.map((thread) => (
        <li key={thread.id}>
          <ListItem asChild current={thread.id === open}>
            <a href={\`#\${thread.id}\`} aria-current={thread.id === open ? "true" : undefined}>
              {thread.subject}
            </a>
          </ListItem>
        </li>
      ))}
    </ul>
  </List>
  <Pane>{/* the open thread */}</Pane>
</div>`;

/**
 * `beside`: what a row opens stands at the end of the list, so the open row runs out of the groove
 * and points at it. From a breakpoint (`"md"`), it does where the two are side by side and only
 * stands up below that, where the item takes the list's place. The point is 12px past the list's
 * own edge, room the layout leaves.
 */
export const Beside: Story = {
  args: { framed: true, beside: "md", className: "w-64" },
  argTypes: {
    beside: {
      control: "inline-radio",
      options: [false, true, "sm", "md", "lg", "xl"],
    },
  },
  parameters: { docs: { source: { code: BESIDE, language: "tsx" } } },
  render: function Render(args) {
    const [open, setOpen] = useState("retry");
    const thread = THREADS.find(({ id }) => id === open);
    return (
      <div className="flex items-start gap-6">
        <List {...args}>
          <ul>
            {THREADS.map(({ id, from, subject }) => (
              <li key={id}>
                <ListItem asChild current={id === open}>
                  <a
                    href={`#${id}`}
                    aria-current={id === open ? "true" : undefined}
                    onClick={(event) => {
                      if (!isPlainClick(event)) return;
                      event.preventDefault();
                      setOpen(id);
                    }}
                    className="block px-2.5 py-2"
                  >
                    <span className="block truncate">{subject}</span>
                    <span className="block font-normal text-muted-foreground text-ui-sm">
                      {from}
                    </span>
                  </a>
                </ListItem>
              </li>
            ))}
          </ul>
        </List>
        <article className="max-w-prose py-2">
          <h3 className="font-semibold">{thread?.subject}</h3>
          <p className="text-muted-foreground">From {thread?.from}</p>
        </article>
      </div>
    );
  },
};

const SET = `import { useSelection } from "@orz/ui/hooks/use-selection";

function Inbox({ days, open }: { days: Day[]; open: string | null }) {
  const selection = useSelection(days.flatMap((day) => day.threads.map((each) => each.id)));
  return (
    <ListSet selection={selection} className="grid gap-3">
      {days.map((day) => (
        <List key={day.date} variant="listbox" framed beside="md">
          <ListLabel>{day.date}</ListLabel>
          <ul>
            {day.threads.map((thread) => (
              <ListItem key={thread.id} value={thread.id} current={thread.id === open} asChild>
                <li className="flex min-h-row items-center gap-2 px-2.5 touch:min-h-touch">
                  <ListItemSelect aria-label={\`Select \${thread.subject}\`} />
                  {thread.subject}
                </li>
              </ListItem>
            ))}
          </ul>
        </List>
      ))}
    </ListSet>
  );
}`;

/**
 * `ListSet`: several lists that are one, a mailbox's days. A row open in one of them steps the rows
 * of them all back, and a `selection` given to the set crosses from one list into the next, with
 * Shift or a drag down the boxes.
 */
export const ListSet: Story = {
  args: { framed: true, beside: true, className: "w-72" },
  parameters: { docs: { source: { code: SET, language: "tsx" } } },
  render: function Render(args) {
    const selection = useSelection(THREADS.map(({ id }) => id));
    return (
      <ListSetView selection={selection} className="grid justify-start gap-3">
        {DAYS.map(({ day, threads }) => (
          <List key={day} {...args}>
            <ListLabel>{day}</ListLabel>
            <ul>
              {threads.map(({ id, subject }) => (
                <ListItem key={id} value={id} current={id === "retry"} asChild>
                  <li className={controlRow()}>
                    <ListItemSelect aria-label={`Select ${subject}`} />
                    <span className="min-w-0 truncate">{subject}</span>
                  </li>
                </ListItem>
              ))}
            </ul>
          </List>
        ))}
      </ListSetView>
    );
  },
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

const WITH_ICON = SELECTION.replace(
  "<ListItemSelect aria-label={`Select ${folder.name}`} />",
  "<ListItemSelect icon={<folder.Icon />} aria-label={`Select ${folder.name}`} />",
);

/**
 * A `ListItemSelect` given the row's own `icon` stands in its place: the box shows under the
 * pointer, with the focus and once ticked, and on a touch screen on every row once one is.
 */
export const SelectionWithIcon: Story = {
  parameters: { docs: { source: { code: WITH_ICON, language: "tsx" } } },
  render: function Render(args) {
    const selection = useSelection(
      ROWS.map(({ label }) => label),
      { defaultSelected: ["Sent"] },
    );
    return (
      <List {...args} selection={selection}>
        <ul>
          {ROWS.map(({ label, Icon }) => (
            <ListItem key={label} value={label} asChild>
              <li className={controlRow(args.orientation)}>
                <ListItemSelect
                  icon={<Icon className="size-4" />}
                  aria-label={`Select ${label}`}
                />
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

/** What can be said of one row, and every way to say it at once: open, picked and the keyboard's. */
const TOGETHER = [
  ["Rest", {}],
  ["Picked", { selected: true }],
  ["Focused", { highlighted: true }],
  ["Picked, focused", { selected: true, highlighted: true }],
  ["Open", { current: true }],
  ["Open, picked", { current: true, selected: true }],
  ["Open, focused", { current: true, highlighted: true }],
  [
    "Open, picked, focused",
    { current: true, selected: true, highlighted: true },
  ],
] as const;

/**
 * Open is a shape and a ground, picked a colour and the keyboard's place a ring, so a row can be
 * all three: each alone and with the others, in a groove whose open row points, in one whose
 * does not, and on no groove.
 */
export const States: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="flex flex-wrap items-start gap-8">
      {[
        { framed: true, beside: true, name: "Beside the item" },
        { framed: true, beside: false, name: "With no item beside it" },
        { framed: false, beside: false, name: "On no groove" },
      ].map(({ name, ...list }) => (
        <List key={name} {...args} {...list} className="w-64">
          <ListLabel>{name}</ListLabel>
          <ul>
            {TOGETHER.map(([state, flags]) => (
              <ListItem key={state} asChild {...flags}>
                <li className={controlRow()}>
                  <Checkbox
                    aria-label={`${name}, ${state.toLowerCase()}`}
                    checked={"selected" in flags}
                  />
                  <span className="flex-1">{state}</span>
                  <span className="text-muted-foreground text-ui-sm">
                    Oct 27
                  </span>
                </li>
              </ListItem>
            ))}
          </ul>
        </List>
      ))}
      {(["first", "middle", "last", "only"] as const).map((place) => (
        <List key={place} {...args} framed beside className="w-56">
          <ListLabel>The {place} row open</ListLabel>
          <ul>
            {(place === "only" ? ["only"] : ["first", "middle", "last"]).map(
              (each) => (
                <ListItem key={each} asChild current={each === place}>
                  <li className={cell}>The {each} row</li>
                </ListItem>
              ),
            )}
          </ul>
        </List>
      ))}
    </div>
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
                  <ListLabel>{name}</ListLabel>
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
          <ListLabel>Lists in a collection</ListLabel>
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
