import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@orz/ui/components/card";
import {
  LinkCard,
  LinkCardDescription,
  LinkCardLabel,
  LinkCardTitle,
} from "@orz/ui/components/link-card";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { ArrowRightIcon } from "lucide-react";
import { withWidth } from "./decorators.tsx";

/** A tile's place: inside a surface, here a card with this title. */
const inCard =
  (title: string): Decorator =>
  (Story) => (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <Story />
      </CardContent>
    </Card>
  );

const meta = {
  title: "ui/Primitives/LinkCard",
  component: LinkCard,
  parameters: { guidelines: "/guidelines/patterns/navigation/" },
  args: {
    href: "#mail",
    variant: "card",
    children: (
      <>
        <LinkCardTitle>Mail</LinkCardTitle>
        <LinkCardDescription>
          Narrow the window: the sidebar folds to a rail, and below md one pane
          shows at a time.
        </LinkCardDescription>
      </>
    ),
  },
  argTypes: {
    variant: { control: "inline-radio", options: ["card", "tile", "row"] },
    size: { control: "inline-radio", options: ["default", "sm"] },
  },
  decorators: [withWidth("max-w-md")],
} satisfies Meta<typeof LinkCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** `variant="tile"`: inside a surface, a quiet fill with no edge or shadow of its own. */
export const Tile: Story = {
  args: { variant: "tile" },
  decorators: [inCard("In the demos")],
};

/**
 * `size="sm"`: an app's own view in UI text, as a card's list of runbooks. `aria-current="true"`
 * marks the one whose page is open beside it.
 */
export const Small: Story = {
  args: {
    href: "#rollback",
    variant: "tile",
    size: "sm",
    "aria-current": "true",
    children: (
      <>
        <LinkCardTitle>Roll back a release</LinkCardTitle>
        <LinkCardDescription>
          When the error rate climbs after a deploy.
        </LinkCardDescription>
      </>
    ),
  },
  decorators: [inCard("Runbooks")],
};

/** A label above the title says how the page relates to this one: the next in the section. */
export const Label: Story = {
  args: {
    href: "#density",
    className: "items-end text-right",
    children: (
      <>
        <LinkCardLabel>
          Next <ArrowRightIcon />
        </LinkCardLabel>
        <LinkCardTitle>Density</LinkCardTitle>
      </>
    ),
  },
};

/** `variant="row"`: one ruled line of a list of pages, the description beside the title. */
export const Row: Story = {
  render: (args) => (
    <ul>
      {["Principles", "Color", "Typography"].map((title) => (
        <li key={title}>
          <LinkCard {...args} variant="row" href={`#${title}`}>
            <LinkCardTitle>{title}</LinkCardTitle>
            <LinkCardDescription>
              What the {title} page covers.
            </LinkCardDescription>
          </LinkCard>
        </li>
      ))}
    </ul>
  ),
};
