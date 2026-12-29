import { Button } from "@orz/ui/components/button";
import { EmptyState } from "@orz/ui/components/empty-state";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  ImageOffIcon,
  InboxIcon,
  LockIcon,
  NotebookIcon,
  PlusIcon,
  ServerCrashIcon,
} from "lucide-react";
import type { ComponentProps } from "react";
import { expect } from "storybook/test";
import { withWidth } from "./decorators.tsx";

const IN_A_CELL = `<table>
  <tbody>
    <tr>
      <td>
        <EmptyState
          icon={ImageOffIcon}
          title="eight.png · example.com"
          action={<Button variant="outline" size="sm">Load all</Button>}
        >
          Couldn't load the image
        </EmptyState>
      </td>
      <td>Some words beside it, which take as much of the table as they are given.</td>
    </tr>
  </tbody>
</table>`;

const meta = {
  title: "ui/EmptyState",
  component: EmptyState,
  parameters: { guidelines: "/guidelines/patterns/loading-empty-and-error/" },
  args: {
    // Widened so a story can pass an element: the meta's own value would
    // narrow every story's `icon` to a component.
    icon: NotebookIcon as ComponentProps<typeof EmptyState>["icon"],
    title: "No notes yet",
    children:
      "A note is markdown, kept in this tab. Start one with a # heading.",
    action: (
      <Button variant="outline" size="sm">
        <PlusIcon />
        New note
      </Button>
    ),
  },
  decorators: [withWidth("max-w-sm")],
} satisfies Meta<typeof EmptyState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** A filter that hides everything says so, and offers to clear it rather than to add one. */
export const NothingMatches: Story = {
  args: {
    title: "No notes match",
    children: "Try fewer words, or fewer tags.",
    action: (
      <Button variant="outline" size="sm">
        Clear filter
      </Button>
    ),
  },
};

/** A place that fills by itself has no next step to offer: only what lands here. */
export const WithoutAction: Story = {
  args: {
    icon: InboxIcon,
    title: "Nothing in Archive",
    children: "Archived conversations leave the inbox and wait here.",
    action: undefined,
  },
};

/**
 * Among other content (a section of a settings page, a sidebar group, the body of a card) the
 * state sits on one row: the icon beside the title, the action at the end. On a narrow row the
 * action wraps under the text.
 */
export const Horizontal: Story = {
  args: {
    orientation: "horizontal",
    icon: LockIcon,
    title: "No access to deploy keys",
    children: undefined,
    action: (
      <Button variant="outline" size="sm">
        Request access
      </Button>
    ),
  },
  decorators: [withWidth("max-w-lg")],
};

/** An element in `icon` is drawn as it is: the caller sizes and colours it. */
export const CustomVisual: Story = {
  args: {
    icon: (
      <svg
        aria-hidden
        viewBox="0 0 64 48"
        className="h-12 w-16 text-muted-foreground"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <rect x="14" y="4" width="36" height="40" rx="2" />
        <path d="M22 16h20M22 23h20M22 30h12" />
        <path d="M4 40h56" strokeDasharray="3 3" />
      </svg>
    ),
    title: "No notes yet",
  },
};

/**
 * A place with nothing to show because its read failed: the title says what failed, the
 * description carries the server's own words, and the action retries.
 */
export const Destructive: Story = {
  args: {
    tone: "destructive",
    icon: ServerCrashIcon,
    title: "Couldn't load your notes",
    children: "503 Service Unavailable",
    action: (
      <Button variant="outline" size="sm">
        Retry
      </Button>
    ),
  },
};

/**
 * In a table's narrow cell a word that fits stays whole, the name of the site here: the state asks for
 * its longest word, and the words beside it give way.
 */
export const InACell: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [withWidth("max-w-[356px]")],
  parameters: { docs: { source: { code: IN_A_CELL, language: "tsx" } } },
  render: (args) => (
    <table className="w-full text-ui">
      <tbody>
        <tr className="align-top">
          <td className="p-1">
            <EmptyState {...args} />
          </td>
          <td className="p-1">
            Some words beside it, which take as much of the table as they are
            given.
          </td>
        </tr>
      </tbody>
    </table>
  ),
  args: {
    icon: ImageOffIcon,
    title: "eight.png · example.com",
    children: "Couldn't load the image",
    action: (
      <Button variant="outline" size="sm">
        Load all
      </Button>
    ),
  },
  play: async ({ canvas }) => {
    // The name of the site, on one line.
    const words = canvas.getByText(/example\.com/).firstChild as Text;
    const range = words.ownerDocument.createRange();
    range.setStart(words, words.data.indexOf("example"));
    range.setEnd(words, words.length);
    expect(range.getClientRects()).toHaveLength(1);
  },
};

/** Each tone in each orientation, for the computed-style probe. */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-6">
      {(["default", "destructive"] as const).flatMap((tone) =>
        (["vertical", "horizontal"] as const).map((orientation) => (
          <EmptyState
            {...args}
            key={`${tone}-${orientation}`}
            tone={tone}
            orientation={orientation}
            title={`${tone} ${orientation}`}
          />
        )),
      )}
    </div>
  ),
};
