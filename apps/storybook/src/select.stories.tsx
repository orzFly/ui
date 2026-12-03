import { TIME_ZONES } from "@orz/fixtures/account.ts";
import { TASK_PEOPLE } from "@orz/fixtures/tasks.ts";
import { Avatar, AvatarFallback } from "@orz/ui/components/avatar";
import {
  FilterMenu,
  MatchedText,
  matchText,
} from "@orz/ui/components/filter-menu";
import { Label } from "@orz/ui/components/label";
import {
  Select,
  SelectButton as SelectButtonView,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@orz/ui/components/select";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { fn } from "storybook/test";

const FRUIT_ITEMS = (
  <>
    <SelectGroup>
      <SelectLabel>Fruit</SelectLabel>
      <SelectItem value="apple">Apple</SelectItem>
      <SelectItem value="pear">Pear</SelectItem>
      <SelectItem value="plum" disabled>
        Plum (out of season)
      </SelectItem>
    </SelectGroup>
    <SelectSeparator />
    <SelectGroup>
      <SelectLabel>Other</SelectLabel>
      <SelectItem value="nut">Nut</SelectItem>
    </SelectGroup>
  </>
);

const meta = {
  title: "ui/Primitives/Select",
  component: Select,
  parameters: { guidelines: "/guidelines/patterns/choosing-a-control/" },
  args: { onValueChange: fn() },
  render: (args) => (
    <Select {...args}>
      <SelectTrigger aria-label="Fruit">
        <SelectValue placeholder="Pick a fruit" />
      </SelectTrigger>
      <SelectContent>{FRUIT_ITEMS}</SelectContent>
    </Select>
  ),
} satisfies Meta<typeof Select>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  args: { defaultValue: "pear" },
};

export const Sizes: Story = {
  args: { defaultValue: "pear" },
  render: (args) => (
    <div className="flex items-center gap-3">
      {(["default", "sm"] as const).map((size) => (
        <Select {...args} key={size}>
          <SelectTrigger size={size} aria-label={`Fruit (${size})`}>
            <SelectValue placeholder="Pick a fruit" />
          </SelectTrigger>
          <SelectContent>{FRUIT_ITEMS}</SelectContent>
        </Select>
      ))}
    </div>
  ),
};

export const Popper: Story = {
  args: { defaultValue: "pear" },
  render: (args) => (
    <Select {...args}>
      <SelectTrigger aria-label="Fruit">
        <SelectValue placeholder="Pick a fruit" />
      </SelectTrigger>
      <SelectContent position="popper">{FRUIT_ITEMS}</SelectContent>
    </Select>
  ),
};

export const Placeholder: Story = {};

/**
 * An item that shows a person's avatar: the trigger draws the avatar at the
 * line's height.
 */
export const People: Story = {
  args: { defaultValue: "alice" },
  render: (args) => (
    <Select {...args}>
      <SelectTrigger size="sm" aria-label="Assignee">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {TASK_PEOPLE.map(({ login, name }) => (
          <SelectItem key={login} value={login}>
            <Avatar size="sm" aria-hidden>
              <AvatarFallback>{name.slice(0, 1).toUpperCase()}</AvatarFallback>
            </Avatar>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  ),
};

/**
 * A `SelectButton` opens a `FilterMenu`, for a list a Select cannot hold, and
 * is drawn as the Select above it: the two line up in a form under every
 * style and on touch. `placeholder` stands in until a person is picked.
 */
export const SelectButton: Story = {
  args: { defaultValue: "pear" },
  render: function Render(args) {
    const [query, setQuery] = useState("");
    const [person, setPerson] = useState<string>();
    const rows = TASK_PEOPLE.filter(({ name }) => matchText(name, query)).map(
      ({ login, name }) => ({ id: login, label: name }),
    );
    return (
      <div className="grid w-56 gap-3">
        <div className="grid gap-1.5">
          <Label id="select-button-fruit">Fruit</Label>
          <Select {...args}>
            <SelectTrigger
              aria-labelledby="select-button-fruit"
              className="w-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>{FRUIT_ITEMS}</SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label id="select-button-assignee">Assignee</Label>
          <FilterMenu
            query={query}
            onQueryChange={setQuery}
            sections={[{ id: "people", rows }]}
            selectedId={person}
            onSelect={(row) => setPerson(row.id)}
            renderRow={(row, state) => (
              <MatchedText text={row.label} query={state.query} />
            )}
            inputLabel="Filter people"
            placeholder="Filter people…"
            listLabel="People"
            align="start"
          >
            <SelectButtonView
              aria-labelledby="select-button-assignee"
              placeholder="Pick a person"
              className="w-full"
            >
              {TASK_PEOPLE.find(({ login }) => login === person)?.name}
            </SelectButtonView>
          </FilterMenu>
        </div>
      </div>
    );
  },
};

/**
 * On a phone: the list rises from the bottom edge as a sheet titled by the
 * field's label, the picked zone in the middle of it.
 */
export const OnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: false },
  },
  args: { defaultOpen: true, defaultValue: "Europe/Berlin" },
  render: (args) => (
    <div className="grid w-56 gap-1.5">
      <Label htmlFor="select-on-a-phone">Time zone</Label>
      <Select {...args}>
        <SelectTrigger id="select-on-a-phone" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TIME_ZONES.map((zone) => (
            <SelectItem key={zone.value} value={zone.value}>
              {zone.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  ),
};
