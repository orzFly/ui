import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@orz/ui/components/card";
import { Checkbox } from "@orz/ui/components/checkbox";
import { Input } from "@orz/ui/components/input";
import { RadioGroup, RadioGroupItem } from "@orz/ui/components/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orz/ui/components/select";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableHeadSelect,
  TableRow,
  TableRowLink,
  TableRowSelect,
} from "@orz/ui/components/table";
import { Textarea } from "@orz/ui/components/textarea";
import { useSelection } from "@orz/ui/hooks/use-selection";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { EllipsisIcon, PinIcon } from "lucide-react";
import { withHeight, withWidth } from "./decorators.tsx";

const ROWS = [
  { name: "@orz/ui", status: "Ready", size: "48 kB" },
  { name: "@orz/ui-codemirror", status: "Planned", size: "—" },
  { name: "@orz/ui-markdown", status: "Planned", size: "—" },
];

const meta = {
  title: "ui/Primitives/Table",
  component: Table,
  render: (args) => (
    <Table {...args}>
      <TableCaption>Packages in this workspace.</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Package</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Size</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {ROWS.map((row, i) => (
          <TableRow
            key={row.name}
            data-state={i === 0 ? "selected" : undefined}
          >
            <TableCell>{row.name}</TableCell>
            <TableCell>
              <Badge variant={row.status === "Ready" ? "default" : "outline"}>
                {row.status}
              </Badge>
            </TableCell>
            <TableCell className="text-right">{row.size}</TableCell>
          </TableRow>
        ))}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell colSpan={2}>Total</TableCell>
          <TableCell className="text-right">48 kB</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  ),
  parameters: { guidelines: "/guidelines/foundations/composition/" },
} satisfies Meta<typeof Table>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/**
 * The open row, whose details are shown, is `aria-current`: it stands up from the rest. Picked rows
 * tick their box and take `data-state="selected"`.
 */
export const CurrentAndSelected: Story = {
  render: (args) => (
    <Table {...args}>
      <TableHeader>
        <TableRow>
          <TableHead className="w-8">
            <Checkbox aria-label="Select all" checked="indeterminate" />
          </TableHead>
          <TableHead>Package</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {ROWS.map((row, i) => (
          <TableRow
            key={row.name}
            data-state={i > 0 ? "selected" : undefined}
            aria-current={i === 0 ? "true" : undefined}
          >
            <TableCell>
              <Checkbox aria-label={`Select ${row.name}`} checked={i > 0} />
            </TableCell>
            <TableCell>{row.name}</TableCell>
            <TableCell>{row.status}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  ),
};

const SELECTION = `import { useSelection } from "@orz/ui/hooks/use-selection";

function Packages({ rows }: { rows: Row[] }) {
  const selection = useSelection(rows.map((row) => row.name));
  return (
    <Table selection={selection}>
      <TableHeader>
        <TableRow>
          <TableHead className="w-8">
            <TableHeadSelect />
          </TableHead>
          <TableHead>Package</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.name} value={row.name}>
            <TableCell>
              <TableRowSelect aria-label={\`Select \${row.name}\`} />
            </TableCell>
            <TableCell>{row.name}</TableCell>
            <TableCell>{row.status}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}`;

/**
 * `selection` from `useSelection`, a `value` on each row and its `TableRowSelect`: click a box,
 * Shift-click another for the run between, or press a box and drag down the others to tick each
 * row the pointer crosses, from a ticked box to untick them. The header's `TableHeadSelect`
 * ticks the rest, then none.
 */
export const Selection: Story = {
  parameters: { docs: { source: { code: SELECTION, language: "tsx" } } },
  render: function Render(args) {
    const selection = useSelection(ROWS.map((row) => row.name));
    return (
      <Table {...args} selection={selection}>
        <TableHeader>
          <TableRow>
            <TableHead className="w-8">
              <TableHeadSelect />
            </TableHead>
            <TableHead>Package</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {ROWS.map((row) => (
            <TableRow key={row.name} value={row.name}>
              <TableCell>
                <TableRowSelect aria-label={`Select ${row.name}`} />
              </TableCell>
              <TableCell>{row.name}</TableCell>
              <TableCell>{row.status}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  },
};

const MANY = Array.from({ length: 40 }, (_, i) => ({
  name: `@orz/ui-${String(i + 1).padStart(2, "0")}`,
  status: i % 3 === 0 ? "Ready" : "Planned",
}));

/**
 * `beside`: what a row opens stands at the end of the table, so the open row has a point at its end
 * toward it, always or from a breakpoint up. The box in its first cell is a hole in the row; without one
 * its start has a notch. The table keeps the room for the point and the notch.
 */
export const Beside: Story = {
  args: { beside: true },
  argTypes: {
    beside: {
      control: "inline-radio",
      options: [false, true, "sm", "md", "lg", "xl"],
    },
  },
  render: (args) => (
    <Table {...args}>
      <TableHeader>
        <TableRow>
          <TableHead>Package</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {ROWS.map((row, i) => (
          <TableRow key={row.name} aria-current={i === 1 ? "true" : undefined}>
            <TableCell>
              <TableRowLink href={`#${row.name}`}>{row.name}</TableRowLink>
            </TableCell>
            <TableCell>{row.status}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  ),
};

/**
 * `fill`, as a table filling an app's pane: it takes its box's
 * height and scrolls inside it, under a header that stays at the top. With `beside` it stands in from
 * the pane's edges by a step, or its open row would have nowhere to point.
 */
export const Fill: Story = {
  args: { fill: true },
  decorators: [withHeight(288)],
  render: (args) => (
    <Table {...args}>
      <TableHeader>
        <TableRow>
          <TableHead>Package</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {MANY.map((row, i) => (
          <TableRow key={row.name} aria-current={i === 2 ? "true" : undefined}>
            <TableCell>
              <TableRowLink href={`#${row.name}`}>{row.name}</TableRowLink>
            </TableCell>
            <TableCell>{row.status}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  ),
};

/**
 * `fill="inset"`, the same with room on every side of it, in a card, a dialog or a sheet: it keeps
 * the corners of a table that does not fill, and its scrollbars stay inside them.
 */
export const FillInset: Story = {
  args: { fill: "inset" },
  decorators: [
    (Story) => (
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Packages</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex h-60 flex-col">
            <Story />
          </div>
        </CardContent>
      </Card>
    ),
  ],
  render: Fill.render,
};

/**
 * A sweep held at the scroller's foot scrolls it on, ticking the rows it brings in; held at its
 * top, the rows passing under the sticky header are ticked too.
 */
export const SelectionInScroller: Story = {
  tags: ["edge", "!autodocs"],
  args: { fill: true },
  decorators: [withHeight(288)],
  render: function Render(args) {
    const selection = useSelection(MANY.map((row) => row.name));
    return (
      <Table {...args} selection={selection}>
        <TableHeader>
          <TableRow>
            <TableHead className="w-8">
              <TableHeadSelect />
            </TableHead>
            <TableHead>Package</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {MANY.map((row) => (
            <TableRow key={row.name} value={row.name}>
              <TableCell>
                <TableRowSelect aria-label={`Select ${row.name}`} />
              </TableCell>
              <TableCell>{row.name}</TableCell>
              <TableCell>{row.status}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  },
};

// A struck and a cut-short name with the classes that keep their look, as a caller's classes come
// after the link's: the underline keeps the strike under the pointer and the focus, and on touch
// the cut clips only along the line, so the hit area stays whole.
const STRUCK =
  "text-muted-foreground line-through hover:[text-decoration-line:underline_line-through] focus-visible:[text-decoration-line:underline_line-through]";
const CUT = "truncate touch:overflow-x-clip touch:overflow-y-visible";

/**
 * Each row's name a `TableRowLink` to its item, in the row's colour, the current row's too; a
 * retired one's is muted and struck through, and keeps its strike under the underline.
 */
export const RowLinks: Story = {
  render: (args) => (
    <Table {...args}>
      <TableHeader>
        <TableRow>
          <TableHead>Package</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {[...ROWS, { name: "@orz/ui-legacy", status: "Retired" }].map(
          (row, i) => (
            <TableRow
              key={row.name}
              aria-current={i === 0 ? "true" : undefined}
            >
              <TableCell>
                <TableRowLink
                  href={`#${row.name}`}
                  className={row.status === "Retired" ? STRUCK : undefined}
                >
                  {row.name}
                </TableRowLink>
              </TableCell>
              <TableCell>{row.status}</TableCell>
            </TableRow>
          ),
        )}
      </TableBody>
    </Table>
  ),
};

const LONG = [
  {
    name: "@orz/ui-codemirror, the editor with its language and its keymap",
    status: "Planned",
  },
  {
    name: "@orz/ui-markdown, the reader with its plugins and its embeds",
    status: "Planned",
    tag: "Beta",
  },
  { name: "@orz/ui", status: "Ready", tag: "Core" },
];

/**
 * Names longer than their column, cut short with an ellipsis on touch too: a link that is a block
 * of its own, and one that is a flex item beside a badge, which stays whole.
 */
export const RowLinksCutShort: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [withWidth("w-72")],
  render: (args) => (
    <Table {...args}>
      <TableHeader>
        <TableRow>
          <TableHead>Package</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {LONG.map((row) => (
          <TableRow key={row.name}>
            <TableCell className="w-full max-w-0">
              {row.tag ? (
                <span className="flex min-w-0 items-center gap-1.5">
                  <TableRowLink href={`#${row.name}`} className={CUT}>
                    {row.name}
                  </TableRowLink>
                  <Badge variant="outline">{row.tag}</Badge>
                </span>
              ) : (
                <TableRowLink href={`#${row.name}`} className={`block ${CUT}`}>
                  {row.name}
                </TableRowLink>
              )}
            </TableCell>
            <TableCell>{row.status}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  ),
};

const STATES = [
  {
    state: "Loaded, nothing there",
    show: "What would be here, why it is empty, and the action that fills it",
    use: "EmptyState",
  },
  {
    state: "Failed, nothing to show",
    show: "The error, the server's own words, and a way to try again",
    use: "LoadFailure",
  },
];

/** `variant="prose"`, sentences laid out in columns: the cells wrap and sit at the top. */
export const Prose: Story = {
  args: { variant: "prose" },
  render: (args) => (
    <Table {...args}>
      <TableHeader>
        <TableRow>
          <TableHead>State</TableHead>
          <TableHead>Show</TableHead>
          <TableHead>Component</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {STATES.map((row) => (
          <TableRow key={row.state}>
            <TableCell>{row.state}</TableCell>
            <TableCell>{row.show}</TableCell>
            <TableCell>{row.use}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  ),
};

// Radix adds a hidden input beside each box and radio only inside a form.
const inAForm: Decorator = (Story) => (
  <form>
    <Story />
  </form>
);

/**
 * Inside a form, each box's hidden input lies on the box: the table keeps to its rows and does
 * not scroll.
 */
export const CheckboxesInAForm: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [inAForm],
  render: (args) => (
    <Table {...args}>
      <TableHeader>
        <TableRow>
          <TableHead className="w-8">
            <Checkbox aria-label="Select all" defaultChecked="indeterminate" />
          </TableHead>
          <TableHead>Package</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {ROWS.map((row, i) => (
          <TableRow key={row.name}>
            <TableCell>
              <Checkbox
                aria-label={`Select ${row.name}`}
                defaultChecked={i === 0}
              />
            </TableCell>
            <TableCell>{row.name}</TableCell>
            <TableCell>{row.status}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  ),
};

/** The same with a radio in each row. */
export const RadiosInAForm: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [
    (Story) => (
      <RadioGroup aria-label="Default package" defaultValue={ROWS[0].name}>
        <Story />
      </RadioGroup>
    ),
    inAForm,
  ],
  render: (args) => (
    <Table {...args}>
      <TableBody>
        {ROWS.map((row) => (
          <TableRow key={row.name}>
            <TableCell className="w-8">
              <RadioGroupItem value={row.name} aria-label={row.name} />
            </TableCell>
            <TableCell>{row.name}</TableCell>
            <TableCell>{row.status}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  ),
};

/**
 * A small select and a `⋯` in each row, beside a one-line name: on touch each row is as tall as
 * its controls' hit areas, so the selects of rows one above the other never share a tap.
 */
export const ControlsInRows: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <Table {...args}>
      <TableHeader>
        <TableRow>
          <TableHead>Package</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {ROWS.map((row) => (
          <TableRow key={row.name}>
            <TableCell className="w-full">{row.name}</TableCell>
            <TableCell>
              <Select defaultValue={row.status}>
                <SelectTrigger size="sm" aria-label={`Status of ${row.name}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Ready">Ready</SelectItem>
                  <SelectItem value="Planned">Planned</SelectItem>
                </SelectContent>
              </Select>
            </TableCell>
            <TableCell className="text-right">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Actions for ${row.name}`}
              >
                <EllipsisIcon />
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  ),
};

/** The data table's rows: each state a row draws, alone and in the pairs it draws as one. */
const MATRIX_ROWS = [
  { name: "Package at rest", version: "1.0.0" },
  { name: "Current package", version: "1.1.0", current: true },
  { name: "Selected package", version: "1.2.0", selected: true },
  {
    name: "Current and selected package",
    version: "1.3.0",
    current: true,
    selected: true,
  },
  { name: "Package with its menu open", version: "1.4.0", expanded: true },
  {
    name: "Current package with its menu open",
    version: "1.5.0",
    current: true,
    expanded: true,
  },
  { name: "Package with a text action", version: "1.6.0", action: true },
];

const MATRIX_SITUATIONS = [
  {
    situation: "Loaded, nothing there",
    show: "What would be here, why it is empty, and the action that fills it, in the words the reader used to ask for it",
  },
  {
    situation: "Failed, nothing to show",
    show: "The error in the server's own words, what the reader can do about it, and a way to try again that keeps what they wrote",
    current: true,
  },
  {
    situation: "Slow to arrive",
    show: "A placeholder the shape of what is coming, so the page does not jump when it lands, and a way to stop waiting",
    selected: true,
  },
];

const MATRIX_LINKS = [
  { name: "Plain release link", channel: "Stable" },
  { name: "Current release link", channel: "Beta", current: true },
  { name: "Selected release link", channel: "Nightly", selected: true },
  { name: "Retired release link", channel: "Retired", className: STRUCK },
  {
    name: "A release link long enough to be cut short at the end of its cell",
    channel: "Archive",
    className: `block ${CUT}`,
  },
  {
    name: "A release link cut short beside the badge that stays whole",
    channel: "Long term",
    className: CUT,
    badge: "LTS",
  },
];

const MATRIX_CONTROLS = [
  "Text button",
  "Icon button",
  "Input",
  "Select",
  "Textarea",
  "Link button",
  "Row link",
] as const;

/** A control of `kind` for the controls table's cell `place`. */
const matrixControl = (
  kind: (typeof MATRIX_CONTROLS)[number],
  place: "in the middle" | "at the end",
) => {
  const slug = place.replaceAll(" ", "-");
  switch (kind) {
    case "Text button":
      return (
        <Button variant="outline" size="sm">
          {`Run ${place}`}
        </Button>
      );
    case "Icon button":
      return (
        <Button variant="ghost" size="icon-sm" aria-label={`Pin ${place}`}>
          <PinIcon />
        </Button>
      );
    case "Input":
      return (
        <Input aria-label={`Input ${place}`} placeholder={`Note ${place}`} />
      );
    case "Select":
      return (
        <Select defaultValue={place === "at the end" ? "Planned" : "Ready"}>
          <SelectTrigger size="sm" aria-label={`Select ${place}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="Ready">Ready</SelectItem>
            <SelectItem value="Planned">Planned</SelectItem>
          </SelectContent>
        </Select>
      );
    case "Textarea":
      return (
        <Textarea
          aria-label={`Textarea ${place}`}
          placeholder={`Notes ${place}`}
        />
      );
    case "Link button":
      return (
        <Button variant="outline" size="sm" asChild>
          <a href={`#link-button-${slug}`}>{`Open ${place}`}</a>
        </Button>
      );
    case "Row link":
      return (
        <TableRowLink href={`#row-link-${slug}`}>
          {`Row link ${place}`}
        </TableRowLink>
      );
  }
};

const MATRIX_CANDIDATES = ["Core package", "Editor package", "Reader package"];
const MATRIX_MIRRORS = ["Core mirror", "Editor mirror", "Reader mirror"];
const MATRIX_FILL = Array.from(
  { length: 12 },
  (_, i) => `Fill package ${String(i + 1).padStart(2, "0")}`,
);

const TOGETHER = [
  ["Rest", {}],
  ["Picked", { "data-state": "selected" }],
  ["Open", { "aria-current": "true" }],
  ["Open, picked", { "aria-current": "true", "data-state": "selected" }],
] as const;

/**
 * Open is a shape and a ground, picked a colour: each alone and both, in a table whose open row points
 * and in one whose does not, with a status in the row's end; then a filling one that points, scrolled
 * so its open row runs half under its head.
 */
export const States: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid grid-cols-2 items-start gap-6">
      {[true, false].map((beside) => (
        <Table
          {...args}
          key={String(beside)}
          beside={beside}
          aria-label={beside ? "Beside the item" : "With no item beside it"}
        >
          <TableHeader>
            <TableRow>
              <TableHead className="w-8">
                <Checkbox aria-label="Select all" checked="indeterminate" />
              </TableHead>
              <TableHead>State</TableHead>
              <TableHead>Updated</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {TOGETHER.map(([state, flags], i) => (
              <TableRow key={state} {...flags}>
                <TableCell>
                  <Checkbox
                    aria-label={`Select ${state.toLowerCase()}`}
                    checked={"data-state" in flags}
                  />
                </TableCell>
                <TableCell>
                  <TableRowLink href={`#${i}`}>{state}</TableRowLink>
                </TableCell>
                <TableCell className="text-muted-foreground">Oct 27</TableCell>
                <TableCell>
                  <Badge variant={i % 2 === 0 ? "destructive" : "success"}>
                    {i % 2 === 0 ? "Failed" : "Live"}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ))}
      <div className="col-span-2 h-60">
        <Table {...args} fill beside aria-label="Filling and beside">
          <TableHeader>
            <TableRow>
              <TableHead>Package</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {MANY.map((row, i) => (
              <TableRow
                key={row.name}
                aria-current={i === 6 ? "true" : undefined}
                data-state={i === 8 || i === 9 ? "selected" : undefined}
              >
                <TableCell>{row.name}</TableCell>
                <TableCell>{row.status}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  ),
  play: async ({ canvas }) => {
    const table = await canvas.findByRole("table", {
      name: "Filling and beside",
    });
    table.parentElement?.scrollTo({ top: 5 * 31 });
  },
};

/** What an open row that points may start with: no box, its box, one the app hides, and a head. */
const LEADS = ["none", "box", "ticked", "hidden", "head"] as const;

/**
 * A row that points: the point at its end, and at its start the box of its first cell as a hole, or a
 * notch where that cell shows none; a box in another cell is a value, and stays as it is. Each row is
 * open, to be looked over side by side: in a groove, in one whose floor has a colour of its own, from
 * right to left, and in prose; then one row alone.
 */
export const OpenRow: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid grid-cols-2 items-start gap-6">
      {[
        { name: "In a groove" },
        {
          name: "On a floor of its own colour",
          className:
            "[--orz-color-floor:color-mix(in_oklab,var(--orz-success)_18%,var(--orz-muted))]",
        },
        { name: "From right to left", dir: "rtl" },
        { name: "In prose", variant: "prose" as const },
        { name: "One row", leads: ["none"] as const },
        { name: "One row with its box", leads: ["box"] as const },
      ].map(({ name, className, dir, leads = LEADS, variant }) => (
        <div key={name} className={className} dir={dir}>
          <Table {...args} variant={variant} beside aria-label={name}>
            <TableBody>
              {leads.map((lead) => (
                <TableRow key={lead} aria-current="true">
                  {lead === "head" ? (
                    <TableHead scope="row">{lead}</TableHead>
                  ) : (
                    <TableCell>
                      {lead === "none" ? (
                        name
                      ) : (
                        <Checkbox
                          aria-label={`${name}, ${lead}`}
                          checked={lead === "ticked"}
                          className={lead === "hidden" ? "hidden" : undefined}
                        />
                      )}
                    </TableCell>
                  )}
                  <TableCell>{lead}</TableCell>
                  <TableCell>
                    <Checkbox aria-label={`${name}, ${lead}, value`} checked />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ))}
    </div>
  ),
};

/**
 * Every variant and every state a table draws, each element under a name of its own, so a
 * computed-style probe (`scripts/style-probe.ts`) can pair it before a change with the same one
 * after it. A data table, with a caption, a box in its head and its first column, rows at rest,
 * current, selected, both, holding an open menu, current and holding one, and holding a text
 * action, and two footer rows; beside it the prose one, a box in its head too, its rows wrapping.
 * Row links, plain, in a current and a selected row, struck, and cut short alone and beside a
 * badge in a narrow box; each control a cell holds, in the middle and at the end, under a head
 * holding a button. Radios first with boxes last and boxes first with radios last, in their heads
 * too; and a table filling a short box, scrolled so its current row runs under the sticky head.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid grid-cols-2 items-start gap-6">
      <Table {...args} aria-label="Data table">
        <TableCaption>Packages in the data table.</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead className="w-8">
              <Checkbox
                aria-label="Select every package"
                checked="indeterminate"
              />
            </TableHead>
            <TableHead>Package</TableHead>
            <TableHead>Version</TableHead>
            <TableHead>
              <span className="sr-only">Package actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {MATRIX_ROWS.map((row) => (
            <TableRow
              key={row.name}
              aria-current={row.current ? "true" : undefined}
              data-state={row.selected ? "selected" : undefined}
            >
              <TableCell>
                <Checkbox
                  aria-label={`Select ${row.name}`}
                  checked={row.selected ?? false}
                />
              </TableCell>
              <TableCell>{row.name}</TableCell>
              <TableCell>{row.version}</TableCell>
              <TableCell>
                {row.action ? (
                  <Button variant="outline" size="sm">
                    {`Open ${row.name}`}
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Menu for ${row.name}`}
                    aria-expanded={row.expanded ? "true" : undefined}
                  >
                    <EllipsisIcon />
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell colSpan={3}>Packages listed</TableCell>
            <TableCell>7</TableCell>
          </TableRow>
          <TableRow>
            <TableCell colSpan={3}>Packages selected</TableCell>
            <TableCell>2</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
      <Table {...args} variant="prose" aria-label="Prose table">
        <TableHeader>
          <TableRow>
            <TableHead className="w-8">
              <Checkbox
                aria-label="Select every situation"
                checked="indeterminate"
              />
            </TableHead>
            <TableHead>Situation</TableHead>
            <TableHead>What the page shows</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {MATRIX_SITUATIONS.map((row) => (
            <TableRow
              key={row.situation}
              aria-current={row.current ? "true" : undefined}
              data-state={row.selected ? "selected" : undefined}
            >
              <TableCell>
                <Checkbox
                  aria-label={`Select ${row.situation}`}
                  checked={row.selected ?? false}
                />
              </TableCell>
              <TableCell>{row.situation}</TableCell>
              <TableCell>{row.show}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <div className="w-72">
        <Table {...args} aria-label="Row links">
          <TableHeader>
            <TableRow>
              <TableHead>Linked release</TableHead>
              <TableHead>Channel</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {MATRIX_LINKS.map((row) => (
              <TableRow
                key={row.name}
                aria-current={row.current ? "true" : undefined}
                data-state={row.selected ? "selected" : undefined}
              >
                <TableCell className="w-full max-w-0">
                  {row.badge ? (
                    <span className="flex min-w-0 items-center gap-1.5">
                      <TableRowLink
                        href={`#${row.channel}`}
                        className={row.className}
                      >
                        {row.name}
                      </TableRowLink>
                      <Badge variant="outline">{row.badge}</Badge>
                    </span>
                  ) : (
                    <TableRowLink
                      href={`#${row.channel}`}
                      className={row.className}
                    >
                      {row.name}
                    </TableRowLink>
                  )}
                </TableCell>
                <TableCell>{row.channel}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Table {...args} aria-label="Controls in cells">
        <TableHeader>
          <TableRow>
            <TableHead>Control</TableHead>
            <TableHead>In the middle</TableHead>
            <TableHead>
              <Button variant="ghost" size="sm">
                At the end
              </Button>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {MATRIX_CONTROLS.map((kind) => (
            <TableRow key={kind}>
              <TableCell>{kind}</TableCell>
              <TableCell>{matrixControl(kind, "in the middle")}</TableCell>
              <TableCell>{matrixControl(kind, "at the end")}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <RadioGroup aria-label="Default package" defaultValue="Core package">
        <Table {...args} aria-label="Radios first, boxes last">
          <TableHeader>
            <TableRow>
              <TableHead className="w-8">
                <RadioGroupItem value="none" aria-label="No default package" />
              </TableHead>
              <TableHead>Default candidate</TableHead>
              <TableHead className="w-8">
                <Checkbox
                  aria-label="Watch every candidate"
                  checked="indeterminate"
                />
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {MATRIX_CANDIDATES.map((name, i) => (
              <TableRow key={name}>
                <TableCell>
                  <RadioGroupItem
                    value={name}
                    aria-label={`Default: ${name}`}
                  />
                </TableCell>
                <TableCell>{name}</TableCell>
                <TableCell>
                  <Checkbox aria-label={`Watch ${name}`} checked={i === 0} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </RadioGroup>
      <RadioGroup aria-label="Fallback package" defaultValue="Core mirror">
        <Table {...args} aria-label="Boxes first, radios last">
          <TableHeader>
            <TableRow>
              <TableHead className="w-8">
                <Checkbox
                  aria-label="Watch every mirror"
                  checked="indeterminate"
                />
              </TableHead>
              <TableHead>Fallback candidate</TableHead>
              <TableHead className="w-8">
                <RadioGroupItem value="none" aria-label="No fallback package" />
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {MATRIX_MIRRORS.map((name, i) => (
              <TableRow key={name}>
                <TableCell>
                  <Checkbox aria-label={`Watch ${name}`} checked={i === 0} />
                </TableCell>
                <TableCell>{name}</TableCell>
                <TableCell>
                  <RadioGroupItem
                    value={name}
                    aria-label={`Fallback: ${name}`}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </RadioGroup>
      <div className="h-48">
        <Table {...args} fill aria-label="Fill table">
          <TableHeader>
            <TableRow>
              <TableHead className="w-8">
                <Checkbox
                  aria-label="Select every fill package"
                  checked="indeterminate"
                />
              </TableHead>
              <TableHead>Fill package</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {MATRIX_FILL.map((name, i) => (
              <TableRow
                key={name}
                aria-current={i === 4 ? "true" : undefined}
                data-state={i === 5 || i === 6 ? "selected" : undefined}
              >
                <TableCell>
                  <Checkbox
                    aria-label={`Select ${name}`}
                    checked={i === 5 || i === 6}
                  />
                </TableCell>
                <TableCell>{name}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  ),
  // The filling table scrolled so its current row runs half a head's height under the head, which
  // stays over the row's lift.
  play: async ({ canvas }) => {
    const table = await canvas.findByRole("table", { name: "Fill table" });
    const scroller = table.parentElement;
    const head = table.querySelector("thead");
    const current = table.querySelector('tr[aria-current="true"]');
    if (!scroller || !head || !current)
      throw new Error("Fill table: no scroller, head or current row");
    scroller.scrollTop +=
      current.getBoundingClientRect().top -
      scroller.getBoundingClientRect().top -
      head.offsetHeight / 2;
  },
};
