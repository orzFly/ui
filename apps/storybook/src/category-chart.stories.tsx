import { cardsByLabel, membersByRole } from "@orz/fixtures/series.ts";
import { CategoryChart } from "@orz/ui-chart/category-chart";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { argsUpdater } from "./args.ts";
import { withWidth } from "./decorators.tsx";

/** A role's count of members, which may not be known. */
type RoleRow = { role: string; members: number | null };

const meta = {
  title: "ui-chart/CategoryChart",
  component: CategoryChart,
  parameters: { guidelines: "/guidelines/patterns/charts/" },
  args: {
    "aria-label": "Members by role",
    data: membersByRole,
    category: "role",
    value: "members",
    label: "Members",
    loading: false,
    empty: "No members yet",
  },
  argTypes: {
    data: { control: false },
    max: { control: "number" },
    active: { control: "number" },
  },
  decorators: [withWidth("w-full max-w-md")],
} satisfies Meta<typeof CategoryChart<RoleRow>>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/**
 * Names past 40% of the chart are cut with an ellipsis; the table holds them whole. A count not
 * known draws no bar and reads "No data".
 */
export const LongNames: Story = {
  render: () => (
    <CategoryChart
      aria-label="Cards by label"
      data={cardsByLabel}
      category="label"
      value="cards"
      label="Cards"
    />
  ),
};

/** A count not known draws no bar, and its value reads "No data". */
export const Missing: Story = {
  args: {
    data: [
      { role: "Member", members: 9 },
      { role: "Guest", members: null },
      { role: "Admin", members: 2 },
      { role: "Owner", members: 0 },
    ],
  },
};

/** The row read is the app's: point at a row, or tab to the chart and use the arrow keys. */
export const Controlled: Story = {
  args: { active: 1 },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    return (
      <CategoryChart
        {...args}
        onActiveChange={(active) => updateArgs({ active })}
      />
    );
  },
};
