import { Badge } from "@orz/ui/components/badge";
import { Banner } from "@orz/ui/components/banner";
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
import { useScrollInsets } from "@orz/ui/hooks/scroll-insets";
import { mergeRefs } from "@orz/ui/lib/utils";
import { CodeBlock } from "@orz/ui-code";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { LinkIcon, MessageSquarePlusIcon, TextQuoteIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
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
        variant="ghost"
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

const OVERFLOW = `function FileView({ file }: { file: File }) {
  // A selection run on past the file's edge, or a select-all, is the file's up to that edge.
  const region = useSelectionRegion(file, { overflow: "clamp" });
  return <div ref={region}>{file.body}</div>;
}

<SelectionAction<File>>
  {({ text, value, clamped, dismiss }) => (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => {
        // \`text\` is the file's part alone; \`clamped\` tells which ends were moved to its edge.
        quote(value.name, text);
        dismiss();
      }}
    >
      <TextQuoteIcon />
      Quote reply
    </Button>
  )}
</SelectionAction>`;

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

const UNDER_STICKY_BAR = `import { useScrollInsets } from "@orz/ui/hooks/scroll-insets";

function Document({ file }: { file: File }) {
  const bar = useRef<HTMLDivElement>(null);
  // The bar's height goes into the page's scroll-padding, which the action stays clear of.
  useScrollInsets({ top: [bar] });
  const region = useSelectionRegion(file);
  return (
    <>
      <Banner ref={bar} className="sticky top-0 z-30 print:static">
        {file.name}
      </Banner>
      <Pane asChild>
        <div ref={region}>{file.body}</div>
      </Pane>
      <SelectionAction<File>>
        {({ range, value, dismiss }) => (
          <Button variant="ghost" size="sm" onClick={() => { comment(value, range); dismiss(); }}>
            <MessageSquarePlusIcon />
            Comment
          </Button>
        )}
      </SelectionAction>
    </>
  );
}`;

const IN_SCROLL_BOX = `function Comment({ comment }: { comment: Comment }) {
  const region = useSelectionRegion(comment);
  return (
    <Pane asChild>
      <div className="h-48">
        {/* A selection scrolled out of this box takes the action along, out of sight. */}
        <div ref={region} className="h-full overflow-auto">
          {comment.body}
        </div>
      </div>
    </Pane>
  );
}`;

const PARAGRAPHS = [
  "A job that fails is tried again after a second, then after two, four and so on, up to a minute between tries.",
  "Each try runs with the inputs the job was queued with; nothing it wrote on an earlier try is kept.",
  "After the eighth failure the job is parked rather than tried again, and the dashboard lists it under Stuck.",
  "A parked job keeps its last error and the log of every try, so the cause can be read without running it again.",
  "Retrying a parked job by hand starts the count from the beginning, with a second's wait before the first try.",
  "A job cancelled while it waits for its next try is not tried again and does not count as stuck.",
  "Workers pick the next job by the time it is due, so a job that waits a minute does not hold up the ones behind it.",
  "The wait doubles from the last try's start, not its end, so a slow failure does not stretch the schedule.",
  "Jobs queued with a deadline are parked once the next try would start after it, however many tries are left.",
  "The schedule is the same for every queue; a queue that needs another one sets its own limit on tries.",
  "A deploy does not reset the count: a job that failed before it carries on from the try it had reached.",
  "Every try and its outcome are kept for a week, then only the last one is.",
];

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
 * Select a few words of the comment: Quote reply comes up under them, its point at the last letter,
 * and puts them in the reply box. Select across into the heading and nothing comes up, as the
 * selection is no longer the comment's alone. On a touch screen the action stands at the window's
 * foot, with no point.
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
            <Pane asChild>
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
              variant="ghost"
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
 * A page that holds one file and nothing else to quote lets its region clamp. Drag from a
 * paragraph on past the end of the file, or press Ctrl+A, and Quote reply takes the file's words
 * up to its edge, without the file's name above it.
 */
export const Overflow: Story = {
  parameters: { docs: { source: { code: OVERFLOW, language: "tsx" } } },
  render: function Render() {
    const region = useSelectionRegion("retry.md", { overflow: "clamp" });
    const [reply, setReply] = useState("");
    return (
      <div className="grid gap-3">
        <Frame asChild>
          <article aria-label="retry.md">
            <FrameBar aria-label="retry.md">
              <ToolbarItem flex>
                <ToolbarItemText>
                  <span className="font-medium text-foreground">retry.md</span>
                </ToolbarItemText>
              </ToolbarItem>
            </FrameBar>
            <Pane asChild>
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
              variant="ghost"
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
            <Pane asChild>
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
              variant="ghost"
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
 * The document's bar is sticky, and `useScrollInsets` writes its height into the page's
 * scroll-padding. Select a few words, then scroll them up under the bar: the action goes under
 * it with them, never over the bar.
 */
export const UnderStickyBar: Story = {
  tags: ["edge", "!autodocs"],
  parameters: {
    docs: { source: { code: UNDER_STICKY_BAR, language: "tsx" } },
  },
  render: function Render() {
    const bar = useRef<HTMLDivElement>(null);
    useScrollInsets({ top: [bar] });
    const region = useSelectionRegion("retry.md");
    return (
      <div className="pb-[100vh]">
        <Banner
          ref={bar}
          className="sticky top-0 z-30 print:static flex items-center px-3 py-2"
        >
          <span className="font-medium">retry.md</span>
        </Banner>
        <Pane asChild>
          <div ref={region} className="grid gap-3 p-3 text-ui">
            {PARAGRAPHS.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </Pane>
        <SelectionAction<string>>
          {({ dismiss }) => (
            <Button variant="ghost" size="sm" onClick={dismiss}>
              <MessageSquarePlusIcon />
              Comment
            </Button>
          )}
        </SelectionAction>
      </div>
    );
  },
};

/**
 * The comment scrolls in a box of its own. Select a few words, then scroll the box until they
 * leave it, at its top or at its foot: the action goes with them, never over the bar above the
 * box or the reply box below it.
 */
export const InScrollBox: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { source: { code: IN_SCROLL_BOX, language: "tsx" } } },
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
            <Pane asChild>
              <div className="h-48">
                <div
                  ref={region}
                  className="grid h-full gap-3 overflow-auto p-3 text-ui"
                >
                  {PARAGRAPHS.map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                </div>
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
              variant="ghost"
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

const MATRIX = `function Comment({ comment }: { comment: Comment }) {
  const region = useSelectionRegion(comment);
  return <p ref={region}>{comment.body}</p>;
}

<SelectionAction<Comment>>
  {({ dismiss }) => (
    <>
      <Button variant="ghost" size="sm" onClick={dismiss}>
        <TextQuoteIcon />
        Quote reply
      </Button>
      <Button variant="ghost" size="sm" onClick={dismiss}>
        <LinkIcon />
        Copy link
      </Button>
    </>
  )}
</SelectionAction>`;

const MATRIX_FACES = `<SelectionAction<Comment>>
  {({ text, dismiss }) => (
    <>
      <Button size="sm" onClick={dismiss}>
        <TextQuoteIcon />
        Quote reply
      </Button>
      <Button variant="outline" size="sm" onClick={dismiss}>
        <MessageSquarePlusIcon />
        Comment
      </Button>
      <Badge variant="secondary">{text.trim().split(/\\s+/).length} words</Badge>
    </>
  )}
</SelectionAction>`;

/** A comment with its first `letters` picked as it is drawn, so the action is up on load. */
function usePicked(letters: number) {
  const region = useSelectionRegion("alice");
  const body = useRef<HTMLParagraphElement>(null);
  const ref = useMemo(() => mergeRefs(region, body), [region]);
  useEffect(() => {
    const words = body.current?.firstChild;
    if (!words) return;
    words.ownerDocument
      ?.getSelection()
      ?.setBaseAndExtent(words, 0, words, letters);
  }, [letters]);
  return ref;
}

/**
 * The comment's words picked from the start to the middle of a line, so the action is up on load:
 * two ghost buttons, a hairline between them. Under a fine pointer it floats under the selection,
 * its point at the last letter; under a coarse one it stands at the window's foot.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { source: { code: MATRIX, language: "tsx" } } },
  render: function Render() {
    const ref = usePicked(110);
    return (
      <>
        <p ref={ref} className="text-ui">
          {BODY}
        </p>
        <SelectionAction<string>>
          {({ dismiss }) => (
            <>
              <Button variant="ghost" size="sm" onClick={dismiss}>
                <TextQuoteIcon />
                Quote reply
              </Button>
              <Button variant="ghost" size="sm" onClick={dismiss}>
                <LinkIcon />
                Copy link
              </Button>
            </>
          )}
        </SelectionAction>
      </>
    );
  },
};

/**
 * What the bar is not meant for and has to bear: buttons with a face or a rim of their own, which
 * stand in it as blocks with no hairline between them, and a badge that is no button.
 */
export const MatrixFaces: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { source: { code: MATRIX_FACES, language: "tsx" } } },
  render: function Render() {
    const ref = usePicked(110);
    return (
      <>
        <p ref={ref} className="text-ui">
          {BODY}
        </p>
        <SelectionAction<string>>
          {({ text, dismiss }) => (
            <>
              <Button size="sm" onClick={dismiss}>
                <TextQuoteIcon />
                Quote reply
              </Button>
              <Button variant="outline" size="sm" onClick={dismiss}>
                <MessageSquarePlusIcon />
                Comment
              </Button>
              <Badge variant="secondary">
                {text.trim().split(/\s+/).length} words
              </Badge>
            </>
          )}
        </SelectionAction>
      </>
    );
  },
};
