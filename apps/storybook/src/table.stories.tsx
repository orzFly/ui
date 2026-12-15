import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import { Checkbox } from "@orz/ui/components/checkbox";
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
import { useSelection } from "@orz/ui/hooks/use-selection";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { EllipsisIcon } from "lucide-react";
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
 * The current row, whose details are open, is `aria-current`; picked rows tick their box and take
 * `data-state="selected"`.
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
 * `fill`, as a table filling an app's pane beside the details of its open row: it takes its box's
 * height and scrolls inside it, under a header that stays at the top.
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
                  className={
                    row.status === "Retired"
                      ? "text-muted-foreground line-through"
                      : undefined
                  }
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
                  <TableRowLink href={`#${row.name}`} className="truncate">
                    {row.name}
                  </TableRowLink>
                  <Badge variant="outline">{row.tag}</Badge>
                </span>
              ) : (
                <TableRowLink href={`#${row.name}`} className="block truncate">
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
