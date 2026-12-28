import { TIME_ZONES } from "@orz/fixtures/account.ts";
import { TASK_PEOPLE } from "@orz/fixtures/tasks.ts";
import { Avatar, AvatarFallback } from "@orz/ui/components/avatar";
import { FilterMenu } from "@orz/ui/components/filter-menu";
import { Label } from "@orz/ui/components/label";
import { MatchedText, matchText } from "@orz/ui/components/matched-text";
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
import { Fragment, useState } from "react";
import { fn } from "storybook/test";
import { withRtl } from "./decorators.tsx";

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

/**
 * A day's hours in four groups, 04:00 disabled: taller than a list has room
 * for under a trigger at the top of the page.
 */
const HOURS = (
  <>
    {(["Night", "Morning", "Afternoon", "Evening"] as const).map(
      (part, index) => (
        <Fragment key={part}>
          {index > 0 && <SelectSeparator />}
          <SelectGroup>
            <SelectLabel>{part}</SelectLabel>
            {Array.from({ length: 6 }, (_, at) => {
              const hour = `${String(index * 6 + at).padStart(2, "0")}:00`;
              return (
                <SelectItem key={hour} value={hour} disabled={hour === "04:00"}>
                  {hour}
                </SelectItem>
              );
            })}
          </SelectGroup>
        </Fragment>
      ),
    )}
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
 * is drawn as the Select above it: the two line up in a form, on touch too.
 * `placeholder` stands in until a person is picked.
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

/**
 * Triggers and select buttons in each size and state, and a list open as a
 * popper: the picked hour focused, past the room there is, so both scroll
 * buttons show.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  render: (args) => (
    <div className="flex items-start gap-12">
      <div className="grid gap-3">
        {(["default", "sm"] as const).map((size) => {
          const sm = size === "sm";
          return (
            <div key={size} className="flex items-center gap-3">
              <Select {...args} defaultValue={sm ? "09:00" : "08:00"}>
                <SelectTrigger
                  size={size}
                  aria-label={`Trigger ${size}, value`}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>{HOURS}</SelectContent>
              </Select>
              <Select {...args}>
                <SelectTrigger
                  size={size}
                  aria-label={`Trigger ${size}, placeholder`}
                >
                  <SelectValue placeholder={sm ? "Time" : "Pick a time"} />
                </SelectTrigger>
                <SelectContent>{HOURS}</SelectContent>
              </Select>
              <Select {...args} defaultValue={sm ? "11:00" : "10:00"} disabled>
                <SelectTrigger
                  size={size}
                  aria-label={`Trigger ${size}, disabled`}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>{HOURS}</SelectContent>
              </Select>
              <Select {...args} defaultValue={sm ? "15:00" : "13:00"}>
                <SelectTrigger
                  size={size}
                  aria-label={`Trigger ${size}, invalid`}
                  aria-invalid
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>{HOURS}</SelectContent>
              </Select>
            </div>
          );
        })}
        {(["default", "sm"] as const).map((size) => {
          const sm = size === "sm";
          return (
            <div key={size} className="flex items-center gap-3">
              <SelectButtonView
                size={size}
                aria-label={`Button ${size}, value`}
              >
                {TASK_PEOPLE[sm ? 3 : 0]?.name}
              </SelectButtonView>
              <SelectButtonView
                size={size}
                aria-label={`Button ${size}, placeholder`}
                placeholder={sm ? "Person" : "Pick a person"}
              />
              <SelectButtonView
                size={size}
                aria-label={`Button ${size}, disabled`}
                disabled
              >
                {TASK_PEOPLE[sm ? 2 : 1]?.name}
              </SelectButtonView>
              <SelectButtonView
                size={size}
                aria-label={`Button ${size}, invalid`}
                aria-invalid
                placeholder={sm ? "Assignee" : "Pick an assignee"}
              />
            </div>
          );
        })}
      </div>
      <Select {...args} defaultOpen defaultValue="21:00">
        <SelectTrigger aria-label="Popper, open">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">{HOURS}</SelectContent>
      </Select>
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
 * A list open aligned to its item, the picked hour over the trigger and the
 * hours around it scrolled to.
 */
export const MatrixItemAligned: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: { defaultOpen: true, defaultValue: "21:00" },
  render: (args) => (
    <Select {...args}>
      <SelectTrigger aria-label="Item-aligned, open">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>{HOURS}</SelectContent>
    </Select>
  ),
};
