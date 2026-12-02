import { Button } from "@orz/ui/components/button";
import { Frame, FrameBar } from "@orz/ui/components/frame";
import { Pane } from "@orz/ui/components/pane";
import {
  SelectionAction,
  SelectionActionProvider,
  useSelectionRegion,
} from "@orz/ui/components/selection-action";
import { Textarea } from "@orz/ui/components/textarea";
import { ToolbarItem, ToolbarItemText } from "@orz/ui/components/toolbar";
import { CodeBlock } from "@orz/ui-code";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { TextQuoteIcon } from "lucide-react";
import { useState } from "react";
import { withWidth } from "./decorators.tsx";

const USAGE = `import {
  SelectionAction,
  SelectionActionProvider,
  useSelectionRegion,
} from "@orz/ui/components/selection-action";

function Comment({ comment }: { comment: Comment }) {
  // Text selected inside this element, and only inside it, brings up the action.
  const region = useSelectionRegion(comment);
  return (
    <article>
      <header>{comment.author} commented</header>
      <div ref={region}>{comment.body}</div>
    </article>
  );
}

<SelectionActionProvider>
  {comments.map((comment) => <Comment key={comment.id} comment={comment} />)}
  <SelectionAction<Comment>>
    {({ text, value, dismiss }) => (
      <Button
        size="sm"
        onClick={() => {
          quote(value.author, text);
          dismiss();
        }}
      >
        <TextQuoteIcon />
        Quote reply
      </Button>
    )}
  </SelectionAction>
</SelectionActionProvider>`;

const IN_SHADOW_ROOT = `import { CodeBlock } from "@orz/ui-code";

function Comment({ comment }: { comment: Comment }) {
  const region = useSelectionRegion(comment);
  return (
    <div ref={region}>
      <p>{comment.body}</p>
      {/* Its lines are in a shadow root; a selection in them, or out of them into the
          text around, brings the action up under its last line all the same. */}
      <CodeBlock filename="retry.ts" contents={comment.code} />
    </div>
  );
}`;

const meta = {
  title: "ui/SelectionAction",
  parameters: { guidelines: "/guidelines/patterns/actions-and-buttons/" },
  decorators: [
    withWidth("max-w-lg"),
    (Story) => (
      <SelectionActionProvider>
        <Story />
      </SelectionActionProvider>
    ),
  ],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const BODY =
  "The retry loop backs off twice as long each time, up to a minute. A job that still fails after that is parked, and the dashboard lists it under Stuck.";

const CODE = `const delay = Math.min(base * 2 ** attempt, 60_000);
if (attempt >= MAX_ATTEMPTS) {
  await park(job, "stuck");
  return;
}
await sleep(delay);`;

/** The reply with `text` quoted under `who wrote:`. */
function quoting(reply: string, who: string, text: string): string {
  const quoted = text
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
  return `${reply}${reply ? "\n\n" : ""}${who} wrote:\n${quoted}\n\n`.trimStart();
}

/**
 * Select a few words of the comment: Quote reply comes up under them and puts them in the reply
 * box. Select across into the heading and nothing comes up, as the selection is no longer the
 * comment's alone. On a touch screen the action is a bar along the window's foot.
 */
export const Usage: Story = {
  parameters: { docs: { source: { code: USAGE, language: "tsx" } } },
  render: function Render() {
    const region = useSelectionRegion("alice");
    const [reply, setReply] = useState("");
    return (
      <div className="grid gap-3">
        <Frame asChild>
          <article aria-label="alice commented">
            <FrameBar aria-label="alice commented">
              <ToolbarItem flex>
                <ToolbarItemText>
                  <span className="font-medium text-foreground">alice</span>{" "}
                  commented
                </ToolbarItemText>
              </ToolbarItem>
            </FrameBar>
            <Pane purpose="document" asChild>
              <p ref={region} className="p-3 text-ui">
                {BODY}
              </p>
            </Pane>
          </article>
        </Frame>
        <Textarea
          aria-label="Reply"
          placeholder="Reply…"
          value={reply}
          onChange={(event) => setReply(event.target.value)}
        />
        <SelectionAction<string>>
          {({ text, value, dismiss }) => (
            <Button
              size="sm"
              onClick={() => {
                setReply((was) => quoting(was, value, text));
                dismiss();
              }}
            >
              <TextQuoteIcon />
              Quote reply
            </Button>
          )}
        </SelectionAction>
      </div>
    );
  },
};

/**
 * A code block draws its lines in a shadow root: text selected in it, or from it out into the
 * prose around it, still brings the action up under the selection's last line.
 */
export const InShadowRoot: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { source: { code: IN_SHADOW_ROOT, language: "tsx" } } },
  render: function Render() {
    const region = useSelectionRegion("alice");
    const [reply, setReply] = useState("");
    return (
      <div className="grid gap-3">
        <Frame asChild>
          <article aria-label="alice commented">
            <FrameBar aria-label="alice commented">
              <ToolbarItem flex>
                <ToolbarItemText>
                  <span className="font-medium text-foreground">alice</span>{" "}
                  commented
                </ToolbarItemText>
              </ToolbarItem>
            </FrameBar>
            <Pane purpose="document" asChild>
              <div ref={region} className="grid gap-3 p-3 text-ui">
                <p>{BODY}</p>
                <CodeBlock filename="retry.ts" contents={CODE} />
                <p>The cap keeps a flaky job from waiting for hours.</p>
              </div>
            </Pane>
          </article>
        </Frame>
        <Textarea
          aria-label="Reply"
          placeholder="Reply…"
          value={reply}
          onChange={(event) => setReply(event.target.value)}
        />
        <SelectionAction<string>>
          {({ text, value, dismiss }) => (
            <Button
              size="sm"
              onClick={() => {
                setReply((was) => quoting(was, value, text));
                dismiss();
              }}
            >
              <TextQuoteIcon />
              Quote reply
            </Button>
          )}
        </SelectionAction>
      </div>
    );
  },
};
