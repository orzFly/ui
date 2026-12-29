import { PROJECTS } from "@orz/fixtures/projects.ts";
import { TASK_PEOPLE } from "@orz/fixtures/tasks.ts";
import { Button } from "@orz/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@orz/ui/components/dropdown-menu";
import { MatchedText, matchText } from "@orz/ui/components/matched-text";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  CheckIcon,
  CircleCheckIcon,
  ClipboardIcon,
  CopyIcon,
  EllipsisIcon,
  FolderInputIcon,
  PanelRightIcon,
  PencilIcon,
  PlusIcon,
  RotateCcwIcon,
  TagIcon,
  TrashIcon,
  UserIcon,
  XIcon,
} from "lucide-react";
import { useState } from "react";
import { expect, fn, within } from "storybook/test";
import { withRtl } from "./decorators.tsx";

const meta = {
  title: "ui/Primitives/DropdownMenu",
  component: DropdownMenu,
  parameters: { guidelines: "/guidelines/patterns/overlays/" },
  args: { onOpenChange: fn() },
} satisfies Meta<typeof DropdownMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

const LONG_NAME = `feature/${"retry_the_upload_".repeat(5)}once`;

/** Each intent a row takes, none first, with the icon it leads with. */
const INTENTS = [
  [undefined, PencilIcon],
  ["success", CheckIcon],
  ["warning", RotateCcwIcon],
  ["danger", XIcon],
] as const;

/** The states a row is drawn in. */
const ROW_STATES = ["rest", "highlighted", "disabled"] as const;

/**
 * A row's props for a state. The highlight is set by hand, over the one
 * Radix sets from the focus, so it holds wherever the focus is. Any other
 * row is given no `data-highlighted` at all: an undefined one would still
 * win over Radix's.
 */
const rowState = (state: (typeof ROW_STATES)[number]) =>
  state === "highlighted"
    ? { "data-highlighted": "" }
    : { disabled: state === "disabled" };

export const Playground: Story = {
  render: function Render(args) {
    const [wrap, setWrap] = useState(true);
    const [sort, setSort] = useState("updated");
    return (
      <DropdownMenu {...args}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline">Actions</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-56">
          <DropdownMenuLabel>Item</DropdownMenuLabel>
          <DropdownMenuGroup>
            <DropdownMenuItem>
              <PencilIcon /> Edit
              <DropdownMenuShortcut>E</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem>
              <CopyIcon /> Copy link
              <DropdownMenuShortcut>⌘C</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem disabled>Move (disabled)</DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuCheckboxItem checked={wrap} onCheckedChange={setWrap}>
            Wrap lines
          </DropdownMenuCheckboxItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>Sort by</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuRadioGroup value={sort} onValueChange={setSort}>
                <DropdownMenuRadioItem value="updated">
                  Updated
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="created">
                  Created
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="title">
                  Title
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive">
            <TrashIcon /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  },
};

/**
 * Choices under a short button: radio items open the menu wider than the
 * button, its rows whole.
 */
export const Choices: Story = {
  render: function Render(args) {
    const [sort, setSort] = useState("updated");
    return (
      <DropdownMenu {...args}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm">
            Sort
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent aria-label="Sort">
          <DropdownMenuRadioGroup value={sort} onValueChange={setSort}>
            <DropdownMenuRadioItem value="updated">
              Recently updated
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="newest">Newest</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="oldest">Oldest</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="commented">
              Most commented
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  },
};

/**
 * Check items, ticked in place: each leads with a box, empty while off, a
 * dash in it for a label on only some of what is picked. Preventing
 * `onSelect` keeps the menu open for the next tick.
 */
export const Checks: Story = {
  render: function Render(args) {
    const [labels, setLabels] = useState<
      Record<string, boolean | "indeterminate">
    >({ bug: true, ci: false, docs: "indeterminate", design: false });
    return (
      <DropdownMenu {...args}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline">
            <TagIcon /> Labels
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent aria-label="Labels">
          {Object.entries(labels).map(([label, checked]) => (
            <DropdownMenuCheckboxItem
              key={label}
              checked={checked}
              onCheckedChange={(on) =>
                setLabels((was) => ({ ...was, [label]: on }))
              }
              onSelect={(event) => event.preventDefault()}
            >
              {label}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  },
};

export const FilteredSubmenu: Story = {
  render: function Render(args) {
    const [query, setQuery] = useState("");
    const shown = PROJECTS.filter(
      (project) =>
        matchText(project.name, query) || matchText(project.key, query),
    );
    return (
      <DropdownMenu {...args}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline">Actions</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-56">
          <DropdownMenuItem>
            <PencilIcon /> Edit
          </DropdownMenuItem>
          <DropdownMenuItem>
            <CopyIcon /> Copy link
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <FolderInputIcon /> Move to project
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent
              query={query}
              onQueryChange={setQuery}
              placeholder="Filter projects…"
              inputLabel="Filter projects"
            >
              {shown.map((project) => (
                <DropdownMenuItem key={project.key} asChild>
                  <a href={`#${project.key.toLowerCase()}`}>
                    <MatchedText text={project.name} query={query} />
                    <span className="ms-auto text-ui-sm text-muted-foreground">
                      <MatchedText text={project.key} query={query} />
                    </span>
                  </a>
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive">
            <TrashIcon /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  },
};

export const LinkSubTrigger: Story = {
  render: (args) => (
    <DropdownMenu {...args}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline">Actions</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56">
        <DropdownMenuItem>
          <PencilIcon /> Edit
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger asChild>
            <a href="#new-atl">
              <PlusIcon /> New task
            </a>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            {PROJECTS.slice(0, 5).map((project) => (
              <DropdownMenuItem key={project.key} asChild>
                <a href={`#new-${project.key.toLowerCase()}`}>{project.name}</a>
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive">
          <TrashIcon /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ),
};

export const Inset: Story = {
  render: (args) => (
    <DropdownMenu {...args}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline">Inset items</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-48">
        <DropdownMenuLabel inset>Aligned label</DropdownMenuLabel>
        <DropdownMenuCheckboxItem checked>Ticked</DropdownMenuCheckboxItem>
        <DropdownMenuItem inset>Inset to match</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ),
};

/**
 * `intent` writes an item in a status colour, its words and its icon, for a
 * command that carries a verdict; `variant="destructive"` is the `danger`
 * intent. A check item and a radio item take it too.
 */
export const Intents: Story = {
  render: (args) => (
    <DropdownMenu {...args}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline">Review</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56">
        <DropdownMenuItem intent="success">
          <CheckIcon /> Approve
        </DropdownMenuItem>
        <DropdownMenuItem intent="warning">
          <RotateCcwIcon /> Request changes
        </DropdownMenuItem>
        <DropdownMenuItem intent="danger">
          <XIcon /> Reject
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ),
};

/**
 * A task row's ⋯ on a phone: a sheet from the bottom edge, titled by the
 * button's name, its close button in the title bar. **Assign to** takes the
 * sheet's place, ‹ leading back.
 */
export const OnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: false },
  },
  args: { defaultOpen: true },
  render: function Render(args) {
    const [assignee, setAssignee] = useState("alice");
    return (
      <DropdownMenu {...args}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Actions for T-58">
            <EllipsisIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem>
            <PanelRightIcon /> Show details
          </DropdownMenuItem>
          <DropdownMenuItem>
            <CircleCheckIcon /> Close
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <UserIcon /> Assign to
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuRadioGroup
                value={assignee}
                onValueChange={setAssignee}
              >
                {TASK_PEOPLE.map((person) => (
                  <DropdownMenuRadioItem
                    key={person.login}
                    value={person.login}
                  >
                    {person.name}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuItem>
            <CopyIcon /> Copy link
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive">
            <TrashIcon /> Delete…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  },
};

/**
 * Every row in every state, four menus held open side by side: items in each
 * variant and intent, check and radio items, and the menu's other parts, a
 * submenu open beside them.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  render: (args) => (
    <div className="flex items-start gap-3">
      <DropdownMenu {...args} open modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="w-72">
            Items
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          {(["default", "destructive"] as const).flatMap((variant) =>
            INTENTS.flatMap(([intent, Icon]) =>
              ROW_STATES.map((state) => {
                const name = `${variant}, ${intent ?? "no intent"}, ${state}`;
                return (
                  <DropdownMenuItem
                    key={name}
                    variant={variant}
                    intent={intent}
                    {...rowState(state)}
                  >
                    <Icon /> {name}
                  </DropdownMenuItem>
                );
              }),
            ),
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu {...args} open modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="w-72">
            Check items
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          {(
            [
              ["unchecked", false],
              ["checked", true],
              ["indeterminate", "indeterminate"],
            ] as const
          ).flatMap(([mark, checked]) =>
            ROW_STATES.map((state) => (
              <DropdownMenuCheckboxItem
                key={`${mark}, ${state}`}
                checked={checked}
                {...rowState(state)}
              >
                {`${mark}, ${state}`}
              </DropdownMenuCheckboxItem>
            )),
          )}
          {(["success", "warning", "danger"] as const).flatMap((intent) =>
            ROW_STATES.map((state) => (
              <DropdownMenuCheckboxItem
                key={`${intent}, ${state}`}
                checked
                intent={intent}
                {...rowState(state)}
              >
                {`${intent}, checked, ${state}`}
              </DropdownMenuCheckboxItem>
            )),
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu {...args} open modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="w-72">
            Radio items
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          {INTENTS.map(([intent]) => {
            const name = intent ?? "no intent";
            return (
              <DropdownMenuRadioGroup key={name} value="checked">
                <DropdownMenuRadioItem value="checked" intent={intent}>
                  {`${name}, checked`}
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem
                  value="highlighted"
                  intent={intent}
                  data-highlighted=""
                >
                  {`${name}, highlighted`}
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem
                  value="disabled"
                  intent={intent}
                  disabled
                >
                  {`${name}, disabled`}
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            );
          })}
          <DropdownMenuRadioGroup value="checked">
            <DropdownMenuRadioItem value="checked" data-highlighted="">
              checked, highlighted
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="inset" inset>
              inset
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu {...args} open modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="w-44">
            Parts
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuLabel>Label</DropdownMenuLabel>
          <DropdownMenuLabel inset>Inset label</DropdownMenuLabel>
          <DropdownMenuItem inset>Inset item</DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href="#matrix-link">Link item</a>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem>
            <CopyIcon /> Copy
            <DropdownMenuShortcut>⌘C</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem data-highlighted="">
            <ClipboardIcon /> Paste
            <DropdownMenuShortcut>⌘V</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem data-highlighted="">
            Highlighted, <span className="text-muted-foreground">muted</span>
          </DropdownMenuItem>
          <DropdownMenuItem data-highlighted="" data-from-keyboard="">
            From the keys
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>Sub, rest</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem>Rest sub item</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger inset>Sub, inset</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem>Inset sub item</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger disabled>
              Sub, disabled
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem>Disabled sub item</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger asChild>
              <a href="#matrix-sub-link">Sub, link</a>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem>Link sub item</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSub open>
            <DropdownMenuSubTrigger>
              <FolderInputIcon /> Sub, open{" "}
              <span className="text-muted-foreground">muted</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem>Open sub item</DropdownMenuItem>
              <DropdownMenuItem data-highlighted="">
                Highlighted sub item
              </DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  ),
};

/** `Matrix` in a part of the page read from the right, and what it opens with it. */
export const MatrixRightToLeft: Story = {
  tags: ["edge", "!autodocs"],
  parameters: Matrix.parameters,
  render: Matrix.render,
  decorators: [withRtl],
};

/**
 * Filtering submenus held open: one entered from a key, the box focused and
 * the first row highlighted, and one with no rows, its empty row in their
 * place.
 */
export const MatrixFilter: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  render: function Render(args) {
    const [query, setQuery] = useState("");
    const [archived, setArchived] = useState("");
    const shown = PROJECTS.filter(
      (project) =>
        matchText(project.name, query) || matchText(project.key, query),
    );
    return (
      <div className="flex items-start gap-72">
        <DropdownMenu {...args} open modal={false}>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="w-56">
              Task actions
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>
              <PencilIcon /> Edit
            </DropdownMenuItem>
            <DropdownMenuSub open>
              <DropdownMenuSubTrigger>
                <FolderInputIcon /> Move to project
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent
                query={query}
                onQueryChange={setQuery}
                placeholder="Filter projects…"
                inputLabel="Filter projects"
              >
                {shown.map((project) => (
                  <DropdownMenuItem key={project.key} asChild>
                    <a href={`#${project.key.toLowerCase()}`}>
                      <MatchedText text={project.name} query={query} />
                      <span className="ms-auto text-ui-sm text-muted-foreground">
                        <MatchedText text={project.key} query={query} />
                      </span>
                    </a>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu {...args} open modal={false}>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="w-56">
              Archive actions
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuSub open>
              <DropdownMenuSubTrigger>
                <FolderInputIcon /> Move to archived project
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent
                query={archived}
                onQueryChange={setArchived}
                placeholder="Filter archived projects…"
                inputLabel="Filter archived projects"
              />
            </DropdownMenuSub>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    // As a key into the submenu does: the box takes the focus, the first row the highlight.
    const submenu = await within(canvasElement.ownerDocument.body).findByRole(
      "dialog",
      { name: "Move to project" },
    );
    submenu.focus();
  },
};

/**
 * **Assign to** opened in the sheet: it takes the menu's place, under a title
 * bar whose ‹ leads back to the menu. The widths given to the floating menu
 * and submenu narrow neither sheet.
 */
export const SubmenuOnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: false },
  },
  args: { defaultOpen: true },
  parameters: { docs: { story: { inline: false } } },
  render: function Render(args) {
    const [assignee, setAssignee] = useState("alice");
    return (
      <DropdownMenu {...args}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Actions for T-58">
            <EllipsisIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem>
            <PanelRightIcon /> Show details
          </DropdownMenuItem>
          <DropdownMenuItem>
            <CircleCheckIcon /> Close
          </DropdownMenuItem>
          <DropdownMenuSub defaultOpen>
            <DropdownMenuSubTrigger>
              <UserIcon /> Assign to
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-44">
              <DropdownMenuRadioGroup
                value={assignee}
                onValueChange={setAssignee}
              >
                {TASK_PEOPLE.map((person) => (
                  <DropdownMenuRadioItem
                    key={person.login}
                    value={person.login}
                  >
                    {person.name}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuItem>
            <CopyIcon /> Copy link
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive">
            <TrashIcon /> Delete…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  },
};

/**
 * A branch's name longer than the menu is wide breaks in its row, and what stands at the row's end, a
 * shortcut or a count, keeps its place inside the menu.
 */
export const LongWord: Story = {
  tags: ["edge", "!autodocs"],
  args: { defaultOpen: true },
  parameters: { docs: { story: { inline: false } } },
  render: (args) => (
    <DropdownMenu {...args}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="w-56">
          Branches
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem>
          <CopyIcon />
          {LONG_NAME}
          <DropdownMenuShortcut>⌘C</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem>
          {LONG_NAME}
          <span className="ms-auto text-muted-foreground tabular-nums">12</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ),
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const menu = await body.findByRole("menu");
    expect(menu.scrollWidth).toBe(menu.clientWidth);
    const edge = menu.getBoundingClientRect().right;
    for (const end of ["⌘C", "12"]) {
      const box = body.getByText(end).getBoundingClientRect();
      expect(box.right).toBeLessThan(edge);
      // On one line.
      expect(box.height).toBeLessThan(30);
    }
  },
};
