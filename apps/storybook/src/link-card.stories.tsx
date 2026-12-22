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

const SIZES = ["default", "sm"] as const;

/** A link's name in the matrix, and the place it goes. */
const cellOf = (variant: string, size: string, current: boolean) => {
  const name = `${variant}, ${size}${current ? ", current" : ""}`;
  return {
    name: `${name.charAt(0).toUpperCase()}${name.slice(1)}`,
    href: `#${variant}-${size}${current ? "-current" : ""}`,
  };
};

/**
 * Each variant at each size, plain and `aria-current="true"`: a card and a tile with a label
 * and its arrow above the title, and rows in lists, whose first row draws the rule above it.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-6">
      {(["card", "tile"] as const).map((variant) => (
        <div key={variant} className="grid gap-3">
          {SIZES.flatMap((size) =>
            [false, true].map((current) => {
              const { name, href } = cellOf(variant, size, current);
              return (
                <LinkCard
                  {...args}
                  key={href}
                  href={href}
                  variant={variant}
                  size={size}
                  aria-current={current ? "true" : undefined}
                >
                  <LinkCardLabel>
                    Next, {name.toLowerCase()} <ArrowRightIcon />
                  </LinkCardLabel>
                  <LinkCardTitle>{name}</LinkCardTitle>
                  <LinkCardDescription>
                    Where the {name.toLowerCase()} link goes.
                  </LinkCardDescription>
                </LinkCard>
              );
            }),
          )}
        </div>
      ))}
      {SIZES.map((size) => (
        <ul key={size}>
          {[false, true].map((current) => {
            const { name, href } = cellOf("row", size, current);
            return (
              <li key={href}>
                <LinkCard
                  {...args}
                  href={href}
                  variant="row"
                  size={size}
                  aria-current={current ? "true" : undefined}
                >
                  <LinkCardTitle>{name}</LinkCardTitle>
                  <LinkCardDescription>
                    Where the {name.toLowerCase()} link goes.
                  </LinkCardDescription>
                </LinkCard>
              </li>
            );
          })}
        </ul>
      ))}
    </div>
  ),
};

/** The matrix below the `sm` breakpoint, where a row stacks its description under the title. */
export const MatrixOnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  globals: { viewport: { value: "mobile2", isRotated: false } },
  render: Matrix.render,
};
