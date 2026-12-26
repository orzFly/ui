import type { EditorView } from "@codemirror/view";
import { Button } from "@orz/ui/components/button";
import { Frame } from "@orz/ui/components/frame";
import { Pane } from "@orz/ui/components/pane";
import {
  CodeEditor,
  type CodeEditorHandle,
  PROGRAMMATIC_USER_EVENT,
} from "@orz/ui-codemirror/components/code-editor";
import {
  markdownHighlightStyle,
  markdownLanguage,
} from "@orz/ui-codemirror/components/markdown-editor";
import { jsonSupport } from "@orz/ui-codemirror/extensions/json";
import { trimTrailingSpaceOnEnter } from "@orz/ui-codemirror/extensions/trim-trailing-space";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useReducer, useRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { withWidth } from "./decorators.tsx";

const TRIM_HINT = [
  "A word, then a space: Enter drops the space.",
  "Two spaces end a hard break  ",
  "",
  "```",
  "code keeps its trailing space ",
  "```",
  "",
].join("\n");

const MARKDOWN_SAMPLE =
  "# A heading\n\nSome **bold**, some _italic_, ~~struck~~, a [link](https://example.com) and `code`.\n\n> A quote\n";

const JSON_SOURCE = `import { CodeEditor } from "@orz/ui-codemirror/components/code-editor";
import { jsonSupport } from "@orz/ui-codemirror/extensions/json";

<CodeEditor ariaLabel="Metadata" language={jsonSupport} initialValue={json} />`;

const MARKDOWN_LANGUAGE = `import { CodeEditor } from "@orz/ui-codemirror/components/code-editor";
import { markdownHighlightStyle, markdownLanguage } from "@orz/ui-codemirror/components/markdown-editor";

<CodeEditor language={markdownLanguage} highlightStyle={markdownHighlightStyle} initialValue={markdown} />`;

const TRIM_TRAILING_SPACE = `import { trimTrailingSpaceOnEnter } from "@orz/ui-codemirror/extensions/trim-trailing-space";

<CodeEditor
  language={markdownLanguage}
  keymap={[{ key: "Enter", run: trimTrailingSpaceOnEnter, shift: trimTrailingSpaceOnEnter }]}
/>`;

const PROVENANCE = `const editor = useRef<CodeEditorHandle>(null);
const view = useRef<EditorView | null>(null);

view.current?.dispatch({ changes: { from: 0, insert: "written by code" }, userEvent: PROGRAMMATIC_USER_EVENT });
editor.current?.userChanged(); // still false

<CodeEditor ref={editor} onView={(next) => { view.current = next; }} />`;

const meta = {
  title: "ui-codemirror/CodeEditor",
  component: CodeEditor,
  decorators: [withWidth("max-w-xl")],
  parameters: { guidelines: "/guidelines/foundations/composition/" },
  args: {
    ariaLabel: "Notes",
    placeholder: "Write something…",
    className: "min-h-24 max-h-64",
  },
  argTypes: {
    language: { control: false },
    highlightStyle: { control: false },
    keymap: { control: false },
    extensions: { control: false },
    onView: { control: false },
    variant: { control: "inline-radio", options: ["field", "document"] },
  },
} satisfies Meta<typeof CodeEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/**
 * The file a pane exists to edit, filling it with no frame of its own: the pane around it draws
 * the edges.
 */
export const Document: Story = {
  args: {
    variant: "document",
    ariaLabel: "deploy.json",
    language: jsonSupport,
    lineNumbers: true,
    initialValue: JSON.stringify(
      { service: "orders-api", replicas: 3, region: "eu-west" },
      null,
      2,
    ),
    className: "min-h-0 flex-1",
  },
  decorators: [
    (Story) => (
      <Frame asChild>
        <Pane className="flex h-48 flex-col">
          <Story />
        </Pane>
      </Frame>
    ),
  ],
  parameters: {
    docs: {
      source: {
        code: `<CodeEditor variant="document" ariaLabel="deploy.json" language={jsonSupport} lineNumbers initialValue={json} className="min-h-0 flex-1" />`,
        language: "tsx",
      },
    },
  },
};

export const ReadOnly: Story = {
  args: {
    readOnly: true,
    initialValue:
      "This editor takes no input.\nIts words are quiet and its rim is faint.",
  },
};

export const Json: Story = {
  args: {
    ariaLabel: "Metadata",
    language: jsonSupport,
    initialValue: JSON.stringify(
      { owner: "bot-one", retries: 3, tags: ["nightly", "docs"], draft: null },
      null,
      2,
    ),
  },
  parameters: { docs: { source: { code: JSON_SOURCE, language: "tsx" } } },
};

// Not args: Storybook serializes a story's args when it prepares the story, and a
// `Language` refers back to itself through its `extension`, so the story would never render.
const markdownRender: Story["render"] = (args) => (
  <CodeEditor
    {...args}
    language={markdownLanguage}
    highlightStyle={markdownHighlightStyle}
  />
);

/**
 * The language and highlight style `MarkdownEditor` uses, on a plain `CodeEditor`: markdown
 * colouring without its submit and line-editing keys.
 */
export const MarkdownLanguage: Story = {
  render: markdownRender,
  args: {
    ariaLabel: "Markdown",
    initialValue: MARKDOWN_SAMPLE,
  },
  parameters: {
    docs: { source: { code: MARKDOWN_LANGUAGE, language: "tsx" } },
  },
};

/**
 * Enter after a single trailing space drops the space together with the line break, in one undo
 * step. Two spaces (a hard break), whitespace-only lines and code keep theirs. The command reads
 * the syntax tree, so it needs a markdown `language`.
 */
export const TrimTrailingSpace: Story = {
  render: markdownRender,
  args: {
    ariaLabel: "Markdown",
    keymap: [
      {
        key: "Enter",
        run: trimTrailingSpaceOnEnter,
        shift: trimTrailingSpaceOnEnter,
      },
    ],
    initialValue: TRIM_HINT,
  },
  parameters: {
    docs: { source: { code: TRIM_TRAILING_SPACE, language: "tsx" } },
  },
};

/** Only the write tagged `PROGRAMMATIC_USER_EVENT` leaves `userChanged()` false. */
export const Provenance: Story = {
  args: {
    ariaLabel: "Draft",
    initialValue: "Type here, or use the buttons below.",
  },
  parameters: { docs: { source: { code: PROVENANCE, language: "tsx" } } },
  render: function Render(args) {
    const handle = useRef<CodeEditorHandle>(null);
    const view = useRef<EditorView | null>(null);
    const [, refresh] = useReducer((n: number) => n + 1, 0);
    const changed = handle.current?.userChanged() ?? false;

    const programmatic = () => {
      const current = view.current;
      if (current === null) return;
      current.dispatch({
        changes: {
          from: current.state.doc.length,
          insert: "\nwritten by code",
        },
        userEvent: PROGRAMMATIC_USER_EVENT,
      });
      refresh();
    };

    return (
      <div className="grid gap-3">
        <CodeEditor
          {...args}
          ref={handle}
          onView={(next) => {
            view.current = next;
          }}
          onChange={refresh}
        />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={programmatic}>
            Programmatic write
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              handle.current?.append("\nappended");
              refresh();
            }}
          >
            append()
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              handle.current?.setValue("replaced by setValue()");
              refresh();
            }}
          >
            setValue()
          </Button>
        </div>
        <p className="text-muted-foreground text-ui">
          userChanged():{" "}
          <code className="text-foreground">{String(changed)}</code>
        </p>
      </div>
    );
  },
};

const MATRIX_JSON = '{ "owner": "bot-one",\n  "retries": 3, "draft": null }';

/**
 * Each frame, plain and read-only, and code's own type with and without line numbers, for the
 * computed-style probe.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  args: { className: undefined },
  render: (args) => (
    <div className="grid gap-4">
      {(["field", "document"] as const).flatMap((variant) =>
        [false, true].map((readOnly) => {
          const name = readOnly ? `A read-only ${variant}` : `A ${variant}`;
          return (
            <CodeEditor
              {...args}
              key={name}
              variant={variant}
              readOnly={readOnly}
              ariaLabel={name}
              initialValue={`${name},\nin two lines of text`}
            />
          );
        }),
      )}
      <CodeEditor {...args} ariaLabel="An empty field" />
      <CodeEditor
        {...args}
        ariaLabel="JSON"
        language={jsonSupport}
        initialValue={MATRIX_JSON}
      />
      <CodeEditor
        {...args}
        ariaLabel="JSON with line numbers"
        language={jsonSupport}
        lineNumbers
        initialValue={MATRIX_JSON}
      />
    </div>
  ),
};

/**
 * The same as a server sends them, where nothing mounts: each holds its place with a stand-in,
 * which a page replaces before anyone can read it and which draws nothing but its height.
 */
export const MatrixServed: Story = {
  tags: ["edge", "!autodocs"],
  args: { className: undefined },
  render: (args) => (
    <div
      // biome-ignore lint/security/noDangerouslySetInnerHtml: React's own markup of the editors
      dangerouslySetInnerHTML={{
        __html: renderToStaticMarkup(
          <div className="grid gap-4">
            <CodeEditor {...args} />
            <CodeEditor {...args} initialValue={"Text,\nin two lines"} />
            <CodeEditor
              {...args}
              language={jsonSupport}
              initialValue={MATRIX_JSON}
            />
            <CodeEditor
              {...args}
              language={jsonSupport}
              lineNumbers
              initialValue={MATRIX_JSON}
            />
          </div>,
        ),
      }}
    />
  ),
};
