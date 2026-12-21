import { Badge } from "@orz/ui/components/badge";
import { Banner } from "@orz/ui/components/banner";
import { Button } from "@orz/ui/components/button";
import { ModuleMarker } from "@orz/ui/components/card";
import { Frame, FrameBar } from "@orz/ui/components/frame";
import { GroupHeading } from "@orz/ui/components/group-heading";
import { InlineCode } from "@orz/ui/components/inline-code";
import { Label } from "@orz/ui/components/label";
import { Pane, PaneGroup } from "@orz/ui/components/pane";
import { RadioGroup, RadioGroupItem } from "@orz/ui/components/radio-group";
import { Textarea } from "@orz/ui/components/textarea";
import {
  TITLE_KEEP_CHARS,
  ToolbarButton,
  ToolbarFocusable,
  ToolbarItem,
  ToolbarItemText,
  ToolbarSpacer,
} from "@orz/ui/components/toolbar";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  CircleCheckIcon,
  CircleXIcon,
  CopyIcon,
  EllipsisIcon,
  InfoIcon,
  MessageCircleQuestionMarkIcon,
  PencilIcon,
  PictureInPicture2Icon,
  TriangleAlertIcon,
} from "lucide-react";
import { withWidth } from "./decorators.tsx";

const meta = {
  title: "ui/Primitives/Frame",
  component: Frame,
  parameters: { guidelines: "/guidelines/foundations/surfaces/" },
  args: {
    className: "p-3 text-ui",
    children:
      "Retrying once is enough here; a second retry hides real outages.",
  },
  argTypes: {
    inset: { control: "boolean" },
    intent: { control: "select", options: ["success", "warning", "danger"] },
  },
  decorators: [withWidth("max-w-md")],
} satisfies Meta<typeof Frame>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** A lid, a `FrameBar`: a comment's author and when they wrote it, its commands at its end. */
export const Lid: Story = {
  args: { className: "" },
  render: (args) => (
    <Frame {...args}>
      <FrameBar aria-label="alice commented">
        <ToolbarItem flex keepChars={TITLE_KEEP_CHARS}>
          <ToolbarItemText>
            <span className="font-medium text-foreground">alice</span> commented
            yesterday
          </ToolbarItemText>
        </ToolbarItem>
        <ToolbarItem>
          <Badge variant="outline">Author</Badge>
        </ToolbarItem>
        <ToolbarButton aria-label="Edit">
          <PencilIcon />
        </ToolbarButton>
        <ToolbarButton aria-label="More actions">
          <EllipsisIcon />
        </ToolbarButton>
      </FrameBar>
      <p className="p-3 text-ui">
        Retrying once is enough here; a second retry hides real outages.
      </p>
    </Frame>
  ),
};

/** A foot, a `FrameBar` with `side="bottom"`: a reply box's **Comment**. */
export const Foot: Story = {
  args: { className: "" },
  render: (args) => (
    <Frame {...args}>
      <div className="p-2">
        <Textarea
          aria-label="Reply"
          placeholder="Reply…"
          className="min-h-16"
        />
      </div>
      <FrameBar side="bottom" aria-label="Reply">
        <ToolbarSpacer />
        <ToolbarItem>
          <ToolbarFocusable>
            <Button size="sm">Comment</Button>
          </ToolbarFocusable>
        </ToolbarItem>
      </FrameBar>
    </Frame>
  ),
};

/** `inset`: a sample shown on its own, such as a preview of an editor's text. */
export const Inset: Story = {
  args: {
    inset: true,
    className: "p-3 font-mono text-ui-sm",
    children: "The quick brown fox jumps over the lazy dog. 0123456789",
  },
};

/**
 * `intent`: a question waiting on its reader, a run that failed, with its log
 * a frame of its own inside, and checks that passed. The lid says the status
 * in words; the buttons on the foot keep their own look.
 */
export const Intent: Story = {
  args: { className: "" },
  render: (args) => (
    <div className="grid gap-3">
      <Frame {...args} intent="warning">
        <FrameBar aria-label="Awaiting your answer">
          <ToolbarItem flex keepChars={TITLE_KEEP_CHARS} className="gap-2">
            <ModuleMarker icon={<MessageCircleQuestionMarkIcon />} />
            <ToolbarItemText>
              <span className="font-medium">Awaiting your answer</span> · 1
              question
            </ToolbarItemText>
          </ToolbarItem>
          <ToolbarButton aria-label="Answer in a floating window">
            <PictureInPicture2Icon />
          </ToolbarButton>
        </FrameBar>
        <div className="grid gap-3 p-3 text-ui">
          <div className="grid gap-0.5">
            <GroupHeading>Release order</GroupHeading>
            <p id="frame-intent-question">
              Should the release wait for the migration to finish?
            </p>
          </div>
          <RadioGroup
            defaultValue="wait"
            aria-labelledby="frame-intent-question"
          >
            <div className="flex items-center gap-2">
              <RadioGroupItem value="wait" id="frame-intent-wait" />
              <Label htmlFor="frame-intent-wait">Wait for the migration</Label>
            </div>
            <div className="flex items-center gap-2">
              <RadioGroupItem value="now" id="frame-intent-now" />
              <Label htmlFor="frame-intent-now">
                Ship now, on the old columns
              </Label>
            </div>
          </RadioGroup>
        </div>
        <FrameBar side="bottom" aria-label="Answer">
          <ToolbarSpacer />
          <ToolbarItem>
            <ToolbarFocusable>
              <Button variant="ghost" size="sm">
                Skip unanswered…
              </Button>
            </ToolbarFocusable>
          </ToolbarItem>
          <ToolbarItem>
            <ToolbarFocusable>
              <Button size="sm">Submit answers</Button>
            </ToolbarFocusable>
          </ToolbarItem>
        </FrameBar>
      </Frame>
      <Frame {...args} intent="danger">
        <FrameBar aria-label="Migration failed">
          <ToolbarItem flex keepChars={TITLE_KEEP_CHARS} className="gap-2">
            <ModuleMarker icon={<CircleXIcon />} />
            <ToolbarItemText>
              <span className="font-medium">Migration failed</span> · after 41s
            </ToolbarItemText>
          </ToolbarItem>
          <ToolbarButton aria-label="Copy the error">
            <CopyIcon />
          </ToolbarButton>
        </FrameBar>
        <div className="grid gap-2 p-3 text-ui">
          <p>
            The column <InlineCode>owner_id</InlineCode> could not be dropped:
            two views still read it.
          </p>
          <Frame>
            <FrameBar aria-label="error.log">
              <ToolbarItem flex keepChars={TITLE_KEEP_CHARS}>
                <ToolbarItemText>
                  <span className="font-mono font-semibold text-foreground">
                    error.log
                  </span>{" "}
                  · 2 lines
                </ToolbarItemText>
              </ToolbarItem>
              <ToolbarButton aria-label="Copy">
                <CopyIcon />
              </ToolbarButton>
            </FrameBar>
            <pre className="overflow-x-auto px-3 py-2 font-mono text-ui-sm">
              {`ERROR: cannot drop column owner_id of table repos
DETAIL: view repo_owners depends on column owner_id`}
            </pre>
          </Frame>
        </div>
        <FrameBar side="bottom" aria-label="Migration">
          <ToolbarSpacer />
          <ToolbarItem>
            <ToolbarFocusable link>
              <Button variant="outline" size="sm" asChild>
                <a href="#log">Open log</a>
              </Button>
            </ToolbarFocusable>
          </ToolbarItem>
          <ToolbarItem>
            <ToolbarFocusable>
              <Button size="sm">Retry</Button>
            </ToolbarFocusable>
          </ToolbarItem>
        </FrameBar>
      </Frame>
      <Frame {...args} intent="success">
        <FrameBar aria-label="All checks passed">
          <ToolbarItem flex keepChars={TITLE_KEEP_CHARS} className="gap-2">
            <ModuleMarker icon={<CircleCheckIcon />} />
            <ToolbarItemText>
              <span className="font-medium">All checks passed</span> · 6 of 6
            </ToolbarItemText>
          </ToolbarItem>
        </FrameBar>
        <p className="p-3 text-ui">
          Build, tests and lint finished on the last commit.
        </p>
        <FrameBar side="bottom" aria-label="Merge">
          <ToolbarSpacer />
          <ToolbarItem>
            <ToolbarFocusable>
              <Button size="sm" intent="success">
                Merge
              </Button>
            </ToolbarFocusable>
          </ToolbarItem>
        </FrameBar>
      </Frame>
    </div>
  ),
};

const INTENTS = [
  { intent: undefined, name: "no intent", Icon: InfoIcon },
  { intent: "success", name: "success", Icon: CircleCheckIcon },
  { intent: "warning", name: "warning", Icon: TriangleAlertIcon },
  { intent: "danger", name: "danger", Icon: CircleXIcon },
] as const;

/**
 * Raised and inset in each intent, each with a lid and a foot; a frame inside a danger one; and
 * a frame drawn on the caller's element with `asChild`: an article and a pane with no display of
 * their own, and a pane group of a banner, a sidebar and a section, raised and inset.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  args: { className: "" },
  render: (args) => (
    <div className="grid gap-3">
      {([false, true] as const).flatMap((inset) =>
        INTENTS.map(({ intent, name, Icon }) => {
          const cell = `${inset ? "Inset" : "Raised"}, ${name}`;
          return (
            <Frame {...args} key={cell} inset={inset} intent={intent}>
              <FrameBar aria-label={`${cell}, lid`}>
                <ToolbarItem
                  flex
                  keepChars={TITLE_KEEP_CHARS}
                  className="gap-2"
                >
                  <ModuleMarker icon={<Icon />} />
                  <ToolbarItemText>
                    <span className="font-medium">{cell}</span>
                  </ToolbarItemText>
                </ToolbarItem>
                <ToolbarButton aria-label={`Copy ${cell.toLowerCase()}`}>
                  <CopyIcon />
                </ToolbarButton>
              </FrameBar>
              <p className="p-3 text-ui">
                The {cell.toLowerCase()} frame's content.
              </p>
              <FrameBar side="bottom" aria-label={`${cell}, foot`}>
                <ToolbarSpacer />
                <ToolbarItem>
                  <ToolbarFocusable>
                    <Button variant="outline" size="sm">
                      Skip
                    </Button>
                  </ToolbarFocusable>
                </ToolbarItem>
                <ToolbarItem>
                  <ToolbarFocusable>
                    <Button size="sm">Done</Button>
                  </ToolbarFocusable>
                </ToolbarItem>
              </FrameBar>
            </Frame>
          );
        }),
      )}
      <Frame {...args} intent="danger">
        <FrameBar aria-label="Danger, holding a frame">
          <ToolbarItem flex keepChars={TITLE_KEEP_CHARS} className="gap-2">
            <ModuleMarker icon={<CircleXIcon />} />
            <ToolbarItemText>
              <span className="font-medium">Danger, holding a frame</span>
            </ToolbarItemText>
          </ToolbarItem>
        </FrameBar>
        <div className="p-3">
          <Frame {...args}>
            <FrameBar aria-label="Plain, inside the danger frame">
              <ToolbarItem flex keepChars={TITLE_KEEP_CHARS}>
                <ToolbarItemText>
                  Plain, inside the danger frame
                </ToolbarItemText>
              </ToolbarItem>
            </FrameBar>
            <p className="p-3 text-ui">The inner frame's content.</p>
          </Frame>
        </div>
      </Frame>
      <Frame {...args} asChild>
        <article aria-label="Frame on an article">
          <p className="m-3 text-ui">The article's content.</p>
        </article>
      </Frame>
      <Frame {...args} asChild>
        <Pane asChild>
          <section aria-label="Frame on a pane">
            <p className="m-3 text-ui">The pane's content.</p>
          </section>
        </Pane>
      </Frame>
      {([false, true] as const).map((inset) => {
        const look = inset ? "Inset" : "Raised";
        return (
          <Frame {...args} key={look} inset={inset} asChild>
            <PaneGroup asChild className="grid grid-cols-[8rem_1fr]">
              <section aria-label={`${look} frame on a pane group`}>
                <Banner asChild className="col-span-2 px-3 py-2 text-ui">
                  <section aria-label={`${look} group's banner`}>
                    The {look.toLowerCase()} group's banner
                  </section>
                </Banner>
                <Pane asChild variant="sidebar" edge="end">
                  <section
                    aria-label={`${look} group's sidebar`}
                    className="p-2 text-ui"
                  >
                    Folders
                  </section>
                </Pane>
                <section
                  aria-label={`${look} group's section`}
                  className="p-3 text-ui"
                >
                  The {look.toLowerCase()} group's content.
                </section>
              </section>
            </PaneGroup>
          </Frame>
        );
      })}
    </div>
  ),
};
