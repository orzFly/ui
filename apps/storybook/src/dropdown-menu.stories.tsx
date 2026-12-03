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
import { MatchedText, matchText } from "@orz/ui/components/filter-menu";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  CheckIcon,
  CircleCheckIcon,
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
import { fn } from "storybook/test";

const meta = {
  title: "ui/Primitives/DropdownMenu",
  component: DropdownMenu,
  parameters: { guidelines: "/guidelines/patterns/overlays/" },
  args: { onOpenChange: fn() },
} satisfies Meta<typeof DropdownMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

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
                    <span className="ml-auto text-ui-sm text-muted-foreground">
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
