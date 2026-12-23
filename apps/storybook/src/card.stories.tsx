import coverUrl from "@orz/fixtures/attachment/gradient.png?url&no-inline";
import { Button } from "@orz/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  ModuleGrid as ModuleGridView,
} from "@orz/ui/components/card";
import {
  DescriptionItem,
  DescriptionList,
} from "@orz/ui/components/description-list";
import { Frame } from "@orz/ui/components/frame";
import {
  LinkCard,
  LinkCardDescription,
  LinkCardTitle,
} from "@orz/ui/components/link-card";
import { Meter } from "@orz/ui/components/meter";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@orz/ui/components/table";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@orz/ui/components/tabs";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  CircleXIcon,
  EllipsisIcon,
  ListChecksIcon,
  RocketIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { withHeight, withWidth } from "./decorators.tsx";

const meta = {
  title: "ui/Primitives/Card",
  component: Card,
  args: { size: "default" },
  argTypes: {
    size: { control: "inline-radio", options: ["default", "sm"] },
    intent: { control: "select", options: ["success", "warning", "danger"] },
  },
  parameters: {
    guidelines: "/guidelines/foundations/surfaces/",
  },
  render: (args) => (
    <Card {...args}>
      <CardHeader>
        <CardTitle>Release notes</CardTitle>
        <CardAction>
          <Button variant="ghost" size="sm">
            Edit
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        The theme store now takes its storage key from the app.
      </CardContent>
      <CardFooter className="justify-end gap-2">
        <Button variant="outline" size="sm">
          Dismiss
        </Button>
        <Button size="sm">Read more</Button>
      </CardFooter>
    </Card>
  ),
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

// The ModuleGrid stories lay several cards out across the frame, so only the
// single-card stories narrow it.
const narrow = [withWidth("max-w-sm")];

export const Playground: Story = { decorators: narrow };

export const Small: Story = { args: { size: "sm" }, decorators: narrow };

/** The header's marker shows the module's icon before the title; without one there is none. */
export const WithIcon: Story = {
  decorators: narrow,
  render: (args) => (
    <Card {...args}>
      <CardHeader icon={<ListChecksIcon />}>
        <CardTitle>Checks</CardTitle>
      </CardHeader>
      <CardContent>
        Lint, typecheck and build passed; one test failed.
      </CardContent>
    </Card>
  ),
};

export const ContentOnly: Story = {
  decorators: narrow,
  render: (args) => (
    <Card {...args}>
      <CardContent>A card with nothing but content.</CardContent>
    </Card>
  ),
};

const STATS = [
  { label: "Accounts", value: "12" },
  { label: "Requests today", value: "3,481" },
  { label: "Errors", value: "17" },
  { label: "Next reset", value: "04:00" },
];

const ACCOUNTS = [
  { name: "alpha", requests: "1,204", share: "35%" },
  { name: "bravo", requests: "982", share: "28%" },
  { name: "charlie", requests: "655", share: "19%" },
  { name: "delta", requests: "640", share: "18%" },
];

/**
 * A page of modules: a stat row of four over a main module beside an aside
 * of stacked modules. The row and the aside are grids nested in the page's,
 * so their edges line up with the main module's.
 */
export const ModuleGrid: Story = {
  parameters: { layout: "fullscreen" },
  render: () => (
    <ModuleGridView>
      <ModuleGridView className="grid-cols-2 md:grid-cols-4">
        {STATS.map((stat) => (
          <Card key={stat.label} size="sm">
            <CardContent>
              <DescriptionList variant="figures">
                <DescriptionItem term={stat.label}>
                  {stat.value}
                </DescriptionItem>
              </DescriptionList>
            </CardContent>
          </Card>
        ))}
      </ModuleGridView>
      <ModuleGridView className="lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card>
          <CardHeader>
            <CardTitle>Accounts</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Account</TableHead>
                  <TableHead className="text-right">Requests</TableHead>
                  <TableHead className="text-right">Share</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ACCOUNTS.map((row) => (
                  <TableRow key={row.name}>
                    <TableCell>{row.name}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.requests}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.share}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <ModuleGridView>
          <Card>
            <CardHeader>
              <CardTitle>Resets</CardTitle>
            </CardHeader>
            <CardContent>Daily quotas reset at 04:00.</CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Errors</CardTitle>
            </CardHeader>
            <CardContent>17 in the last hour, all from bravo.</CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Notes</CardTitle>
            </CardHeader>
            <CardContent>charlie is paused until Monday.</CardContent>
          </Card>
        </ModuleGridView>
      </ModuleGridView>
    </ModuleGridView>
  ),
};

/** Equal modules in two columns; modules in a row match heights. */
export const TwoColumns: Story = {
  parameters: { layout: "fullscreen" },
  render: () => (
    <ModuleGridView className="md:grid-cols-2">
      {ACCOUNTS.map((row) => (
        <Card key={row.name}>
          <CardHeader>
            <CardTitle>{row.name}</CardTitle>
          </CardHeader>
          <CardContent>
            {row.requests} requests ({row.share} of today).
          </CardContent>
        </Card>
      ))}
    </ModuleGridView>
  ),
};

const TRANSCRIPT = Array.from(
  { length: 40 },
  (_, i) => `${String(i + 1).padStart(2, "0")}  Step ${i + 1} finished.`,
);

/**
 * A reader that fills the height beside a rail of modules. The grid has one
 * row that fits the height; the reader's body and the rail each scroll.
 */
export const FullHeight: Story = {
  decorators: [withHeight(480)],
  parameters: {
    layout: "fullscreen",
    docs: { story: { inline: false, iframeHeight: 480 } },
  },
  render: () => (
    <ModuleGridView className="h-full grid-rows-[minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_20rem]">
      <Card>
        <CardHeader>
          <CardTitle>Transcript · Run 42</CardTitle>
        </CardHeader>
        <CardContent className="min-h-0 overflow-y-auto font-mono">
          {TRANSCRIPT.map((line) => (
            <div key={line}>{line}</div>
          ))}
        </CardContent>
      </Card>
      <ModuleGridView className="min-h-0 overflow-y-auto">
        {["Run", "Inputs", "Outputs", "Timing", "Owner"].map((title) => (
          <Card key={title}>
            <CardHeader>
              <CardTitle>{title}</CardTitle>
            </CardHeader>
            <CardContent>Details for this run.</CardContent>
          </Card>
        ))}
      </ModuleGridView>
    </ModuleGridView>
  ),
};

/**
 * `intent`: modules whose point is how something stands, each title saying
 * it: a replica falling behind, a backup that failed, a deploy that finished.
 */
export const Intent: Story = {
  parameters: { layout: "fullscreen" },
  render: (args) => (
    <ModuleGridView className="md:grid-cols-3">
      <Card {...args} intent="warning">
        <CardHeader icon={<TriangleAlertIcon />}>
          <CardTitle>Replica db-2 is behind</CardTitle>
          <CardAction>
            <Button variant="ghost" size="icon-xs" aria-label="More">
              <EllipsisIcon />
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="grid gap-2">
          <p>14 minutes behind the primary, and falling further.</p>
          <Meter value={70} intent="warning" aria-label="Lag" />
        </CardContent>
        <CardFooter className="justify-end">
          <Button variant="outline" size="sm" asChild>
            <a href="#replica">Open replica</a>
          </Button>
        </CardFooter>
      </Card>
      <Card {...args} intent="danger">
        <CardHeader icon={<CircleXIcon />}>
          <CardTitle>Nightly backup failed</CardTitle>
        </CardHeader>
        <CardContent>
          The backup at 02:00 stopped: the disk is full.
        </CardContent>
        <CardFooter className="justify-end">
          <Button size="sm">Retry</Button>
        </CardFooter>
      </Card>
      <Card {...args} intent="success">
        <CardHeader icon={<RocketIcon />}>
          <CardTitle>Version 4.2.0 deployed</CardTitle>
        </CardHeader>
        <CardContent>Live in every region since 09:40.</CardContent>
      </Card>
    </ModuleGridView>
  ),
};

/** A header made taller through `--orz-card-header-h` on the card. */
export const TallHeader: Story = {
  args: { className: "[--orz-card-header-h:--spacing(9)]" },
  decorators: narrow,
  tags: ["edge", "!autodocs"],
};

const INTENTS = [
  { intent: undefined, name: "no intent", Icon: ListChecksIcon },
  { intent: "success", name: "success", Icon: RocketIcon },
  { intent: "warning", name: "warning", Icon: TriangleAlertIcon },
  { intent: "danger", name: "danger", Icon: CircleXIcon },
] as const;

/**
 * Each size in each intent, a header action and a footer in each; content alone; a picture
 * first and one last; a pane tab set as the whole card; a plain card inside a danger one; and a
 * module grid holding each kind of module it seams, and a tile it does not.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-6">
      {(["default", "sm"] as const).map((size) => (
        <div key={size} className="grid gap-4 md:grid-cols-4">
          {INTENTS.map(({ intent, name, Icon }) => {
            const cell = `${size === "sm" ? "Small" : "Default"}, ${name}`;
            return (
              <Card {...args} key={name} size={size} intent={intent}>
                <CardHeader icon={<Icon />}>
                  <CardTitle>{cell}</CardTitle>
                  <CardAction>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`More on ${cell.toLowerCase()}`}
                    >
                      <EllipsisIcon />
                    </Button>
                  </CardAction>
                </CardHeader>
                <CardContent>
                  The {cell.toLowerCase()} card's content.
                </CardContent>
                <CardFooter className="justify-end">
                  <Button variant="outline" size="sm">
                    Open {cell.toLowerCase()}
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      ))}
      <div className="grid items-start gap-4 md:grid-cols-4">
        <Card {...args}>
          <CardContent>Content only, no header or footer.</CardContent>
        </Card>
        <Card {...args}>
          <img src={coverUrl} alt="" width={320} height={200} />
          <CardContent>A picture first, then content.</CardContent>
        </Card>
        <Card {...args}>
          <CardContent>Content first, then a picture.</CardContent>
          <img src={coverUrl} alt="" width={320} height={200} />
        </Card>
        <Card {...args}>
          <Tabs variant="pane" defaultValue="people">
            <TabsList aria-label="Members">
              <TabsTrigger value="people">People</TabsTrigger>
              <TabsTrigger value="invitations">Invitations</TabsTrigger>
            </TabsList>
            <TabsContent value="people" className="p-3 text-ui">
              Alice, Bob and Carol.
            </TabsContent>
            <TabsContent value="invitations" className="p-3 text-ui">
              Two invitations waiting.
            </TabsContent>
          </Tabs>
        </Card>
      </div>
      <div className="grid items-start gap-4 md:grid-cols-[20rem_1fr]">
        <Card {...args} intent="danger">
          <CardHeader icon={<CircleXIcon />}>
            <CardTitle>Danger, holding a plain card</CardTitle>
          </CardHeader>
          <CardContent>
            <Card {...args}>
              <CardHeader>
                <CardTitle>Plain, inside the danger card</CardTitle>
              </CardHeader>
              <CardContent>The inner card's content.</CardContent>
              <CardFooter className="justify-end">
                <Button variant="outline" size="sm">
                  Open the inner card
                </Button>
              </CardFooter>
            </Card>
          </CardContent>
        </Card>
        <ModuleGridView asChild className="md:grid-cols-4">
          <section aria-label="Module grid">
            <Card {...args}>
              <CardHeader>
                <CardTitle>Plain card in the grid</CardTitle>
              </CardHeader>
              <CardContent>The plain card's content.</CardContent>
            </Card>
            <Card {...args} intent="danger">
              <CardHeader icon={<CircleXIcon />}>
                <CardTitle>Danger card in the grid</CardTitle>
              </CardHeader>
              <CardContent>The danger card's content.</CardContent>
            </Card>
            <LinkCard href="#grid-link-card">
              <LinkCardTitle>Link card in the grid</LinkCardTitle>
              <LinkCardDescription>
                Where the link card goes.
              </LinkCardDescription>
            </LinkCard>
            <LinkCard href="#grid-link-tile" variant="tile">
              <LinkCardTitle>Link tile in the grid</LinkCardTitle>
              <LinkCardDescription>
                Where the link tile goes.
              </LinkCardDescription>
            </LinkCard>
            <Frame className="p-3 text-ui">Raised frame in the grid.</Frame>
            <Frame inset className="p-3 text-ui">
              Inset frame in the grid.
            </Frame>
            <Frame intent="warning" className="p-3 text-ui">
              Raised warning frame in the grid.
            </Frame>
            <Frame inset intent="warning" className="p-3 text-ui">
              Inset warning frame in the grid.
            </Frame>
          </section>
        </ModuleGridView>
      </div>
    </div>
  ),
};
