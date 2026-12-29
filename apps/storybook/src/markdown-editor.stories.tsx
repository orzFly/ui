import {
  type Completion as CompletionOption,
  type CompletionSource,
  closeCompletion,
  startCompletion,
} from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { file as fixture, resolve } from "@orz/fixtures/files.ts";
import {
  TASK_LABEL_COLORS,
  TASK_LABELS,
  TASK_PEOPLE,
  TASKS,
  type Task,
  type TaskPerson,
  type TaskStatus,
} from "@orz/fixtures/tasks.ts";
import {
  createCommandRegistry,
  type ParsedDraft,
  parseCommandLines,
  type ValueOption,
  type ValueProviders,
} from "@orz/query";
import { Avatar, AvatarBadge, AvatarFallback } from "@orz/ui/components/avatar";
import { Badge } from "@orz/ui/components/badge";
import { Banner } from "@orz/ui/components/banner";
import { Button } from "@orz/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@orz/ui/components/dialog";
import { FieldError } from "@orz/ui/components/field";
import { Frame, FrameBar } from "@orz/ui/components/frame";
import { ToolbarItem, ToolbarItemText } from "@orz/ui/components/toolbar";
import { useScrollInsets } from "@orz/ui/hooks/scroll-insets";
import {
  type EditorFileStaging,
  MarkdownEditor,
} from "@orz/ui-codemirror/components/markdown-editor";
import {
  inCodeContext,
  inLiteralContext,
} from "@orz/ui-codemirror/extensions/code-context";
import {
  completionRowClass,
  completionWith,
  reactOption,
} from "@orz/ui-codemirror/extensions/completion";
import { applyWithSpace } from "@orz/ui-codemirror/extensions/completion-space";
import {
  type CommandArgument,
  commandCompletionSource,
  commandDecoration,
} from "@orz/ui-codemirror/extensions/slash-commands";
import {
  type StagedFile,
  stagedFileDrag,
  useStagedFiles,
} from "@orz/ui-codemirror/hooks/use-staged-files";
import { pairableImage } from "@orz/ui-markdown";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  BotIcon,
  CircleCheckIcon,
  CircleDotIcon,
  PaperclipIcon,
  XIcon,
} from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { expect, fireEvent, fn, waitFor } from "storybook/test";
import { withWidth } from "./decorators.tsx";

const COMPLETION = `import { completionRowClass, completionWith, reactOption } from "@orz/ui-codemirror/extensions/completion";
import { applyWithSpace } from "@orz/ui-codemirror/extensions/completion-space";

// CodeMirror owns the Completion shape, so whose row it is lives beside it.
const people = new WeakMap<Completion, Person>();

const mentions: CompletionSource = (context) => {
  const match = context.matchBefore(/@\\w*$/);
  if (match === null) return null;
  const options = members.map((person) => {
    const option = { label: \`@\${person.login}\`, detail: person.name, type: "mention", apply: applyWithSpace(\`@\${person.login}\`) };
    people.set(option, person);
    return option;
  });
  return { from: match.from, options };
};

// An agent's avatar wears a badge, which the row stands a step larger.
const avatar = reactOption(20, "cm-completionAvatar", (option) => {
  const person = people.get(option);
  return person === undefined ? null : (
    <Avatar size="sm" aria-hidden>
      <AvatarFallback>{person.name[0]}</AvatarFallback>
      {person.agent && (
        <AvatarBadge>
          <BotIcon />
        </AvatarBadge>
      )}
    </Avatar>
  );
});

<MarkdownEditor
  extensions={completionWith([mentions], {
    optionClass: (option) => (people.has(option) ? completionRowClass.drawn : ""),
    addToOptions: [avatar],
  })}
/>`;

const UNDER_BARS = `import { useScrollInsets } from "@orz/ui/hooks/scroll-insets";

const bar = useRef<HTMLDivElement>(null);
useScrollInsets({ top: [bar] });

<Banner ref={bar} className="sticky top-0 z-30">…</Banner>
<Frame className="fixed inset-x-4 bottom-4 z-20 translate-y-0 overflow-clip">
  <FrameBar aria-label="Comment">…</FrameBar>
  <MarkdownEditor extensions={extensions} />
</Frame>`;

const COMPLETION_ICONS = `import { completionRowClass, completionWith, reactOption } from "@orz/ui-codemirror/extensions/completion";
import { applyWithSpace } from "@orz/ui-codemirror/extensions/completion-space";

// CodeMirror owns the Completion shape, so whose row it is lives beside it.
const tasks = new WeakMap<Completion, Task>();

const references: CompletionSource = (context) => {
  const match = context.matchBefore(/#\\d*$/);
  if (match === null) return null;
  const options = recent.map((task) => {
    const option = { label: \`#\${task.id}\`, detail: task.title, apply: applyWithSpace(\`#\${task.id}\`) };
    tasks.set(option, task);
    return option;
  });
  return { from: match.from, options };
};

// In the type icon's column, sized to it and centred on the row's line.
const statusIcon = reactOption(20, "cm-completionStatus", (option) => {
  const task = tasks.get(option);
  if (task === undefined) return null;
  return task.status === "closed" ? <CircleCheckIcon aria-hidden /> : <CircleDotIcon aria-hidden />;
});

// After the detail, at the row's end, on the detail's baseline.
const statusPill = reactOption(90, "cm-completionPill", (option) => {
  const task = tasks.get(option);
  return task === undefined ? null : <StatusDot status={task.status} />;
});

<MarkdownEditor
  extensions={completionWith([references], {
    optionClass: (option) => (tasks.has(option) ? completionRowClass.icon : ""),
    addToOptions: [statusIcon, statusPill],
  })}
/>`;

const TAG_COMPLETION = `import { completionWith } from "@orz/ui-codemirror/extensions/completion";

// tagCompletionSource and snippetFieldKeys come with every completionWith.
<MarkdownEditor extensions={completionWith([])} />`;

const SLASH_COMMANDS = `const registry = createCommandRegistry<Command>([
  /* close, label (foundByValue: true), assign, move… */
  {
    name: "me",
    detail: "say what you are doing",
    args: [{ name: "text", value: { kind: "free" }, rest: true, verbatim: true }],
    summarize: () => "me",
    compile: ([text]) => ({ type: "me", text: String(text) }),
  },
]);

// The options carry what the app draws them from: { value: "Done", badge: { intent: "success" } },
// { value: "bug", color: "red" }, { value: "alice", hint: "Maintainer", person }.
const providers: ValueProviders = { status, label, member };

// CodeMirror owns the Completion shape, so what a row draws lives beside it.
const people = new WeakMap<Completion, Person>();
const faces = new WeakMap<Completion, ReactNode>();

const extensions = [
  completionWith(
    [
      commandCompletionSource(() => registry, () => providers, {
        argumentOption: (completion, { option, spec }) => {
          if (spec.kind !== "named") return completion;
          if (spec.source === "member") people.set(completion, (option as Member).person);
          if (spec.source === "status") faces.set(completion, <Badge {...(option as Status).badge}>{option.value}</Badge>);
          if (spec.source === "label") faces.set(completion, <Badge variant="marker" color={(option as Label).color}>{option.value}</Badge>);
          return completion;
        },
      }),
    ],
    {
      optionClass: (option) =>
        people.has(option) ? completionRowClass.drawn : faces.has(option) ? completionRowClass.face : "",
      addToOptions: [
        reactOption(20, "cm-completionAvatar", (option) => {
          const person = people.get(option);
          return person === undefined ? null : <Avatar size="sm" aria-hidden><AvatarFallback>{person.name[0]}</AvatarFallback></Avatar>;
        }),
        reactOption(20, "cm-completionFace", (option) => faces.get(option) ?? null),
      ],
    },
  ),
  commandDecoration(() => registry, () => providers),
];

<MarkdownEditor
  extensions={extensions}
  onChange={(value) => setParsed(parseCommandLines(value, registry, providers))}
/>`;

const CODE_CONTEXT = `import { syntaxTree } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { inCodeContext, inLiteralContext } from "@orz/ui-codemirror/extensions/code-context";
import { useMemo } from "react";

// Built once: MarkdownEditor keeps its extensions as long as \`extensions\` keeps
// its identity, and a new one installs every extension again.
const report = useMemo(
  () =>
    EditorView.updateListener.of((update) => {
      if (!update.selectionSet && !update.docChanged) return;
      const tree = syntaxTree(update.state);
      const pos = update.state.selection.main.head;
      setContext({ literal: inLiteralContext(tree, pos), code: inCodeContext(tree, pos) });
    }),
  [],
);

<MarkdownEditor extensions={report} />`;

const CONTEXT_SAMPLE = [
  "Prose, `inline code` and <b>inline html</b>.",
  "",
  "```js",
  "fenced code",
  "```",
  "",
  "<details>",
  "raw HTML block",
  "</details>",
  "",
  "<!-- a comment -->",
  "",
].join("\n");

const meta = {
  title: "ui-codemirror/MarkdownEditor",
  component: MarkdownEditor,
  decorators: [withWidth("max-w-xl")],
  args: {
    ariaLabel: "Comment",
    placeholder: "Write a comment… (Mod-Enter submits, Escape cancels)",
    className: "min-h-32 max-h-80",
    onSubmit: fn(),
    onCancel: fn(),
  },
  argTypes: {
    extensions: { control: false },
    staging: { control: false },
    isImage: { control: false },
    imagePairOffers: {
      control: "inline-radio",
      options: [undefined, "staged"],
    },
  },
  parameters: { guidelines: "/guidelines/patterns/writing-markdown/" },
} satisfies Meta<typeof MarkdownEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  args: {
    initialValue:
      "# A heading\n\nSome **bold**, some _italic_, a [link](https://example.com) and `code`.\n\n> A quote\n",
  },
};

/**
 * `plain` mounts a native textarea instead of CodeMirror, read once at
 * mount: the same handle, Mod-Enter and Escape, dirty tracking and paste and
 * drop callbacks, without highlighting, completion or paste conversion.
 */
export const Plain: Story = {
  args: {
    plain: true,
    initialValue: "A native textarea, for a reader who asked for one.\n",
  },
};

const STAGED_FILES = `import { MarkdownEditor } from "@orz/ui-codemirror/components/markdown-editor";
import { stagedFileDrag, useStagedFiles } from "@orz/ui-codemirror/hooks/use-staged-files";

// Uploading is yours; nothing goes up until a send calls resolve.
const staging = useStagedFiles({
  upload: (file) => uploadFile(file), // resolves to { url, filename? }
});

<MarkdownEditor
  staging={staging.editor}
  onSubmit={async (text) => {
    send(await staging.resolve(text)); // placeholders become the uploads' links
    staging.clear();
  }}
/>
{staging.staged.map((item) => (
  <Button key={item.key} {...stagedFileDrag(item.key)} onClick={() => staging.remove(item.key)}>
    {item.file.name}
  </Button>
))}
<Button onClick={() => input.current?.click()}>Attach files</Button>
<input ref={input} type="file" multiple hidden onChange={(e) => staging.stage(e.target.files ?? [])} />`;

/**
 * `staging` with `useStagedFiles`: paste, drop or attach a file and it goes
 * into the text as a placeholder where the caret is, drawn as a chip the caret
 * steps over: an image's thumbnail or another file's icon, then its name,
 * which a pasted screenshot goes without. Press a chip, or select it with
 * Shift+←/→, and a toolbar above it edits its text as Markdown or removes it.
 * The buttons below list what the text places; one removes its file from the
 * text, and dragging one into the text places it once more. Mod-Enter uploads
 * (here, pretends to) and shows the text that would be sent.
 */
export const StagedFiles: Story = {
  args: {
    initialValue: "Here is the screenshot: ",
    placeholder: "Paste or drop a file",
  },
  parameters: { docs: { source: { code: STAGED_FILES, language: "tsx" } } },
  render: function Render(args) {
    const staging = useStagedFiles({
      upload: (file) =>
        new Promise<{ url: string }>((resolve) =>
          setTimeout(
            () =>
              resolve({
                url: `https://files.example/${encodeURIComponent(file.name)}`,
              }),
            300,
          ),
        ),
    });
    const input = useRef<HTMLInputElement>(null);
    const [sent, setSent] = useState<string | null>(null);
    return (
      <div className="grid gap-3">
        <MarkdownEditor
          {...args}
          staging={staging.editor}
          onSubmit={async (text) => {
            setSent(await staging.resolve(text));
            staging.clear();
          }}
        />
        <div className="flex flex-wrap gap-2">
          {staging.staged.map((item) => (
            <Button
              key={item.key}
              variant="outline"
              size="sm"
              aria-label={`Remove ${item.file.name}`}
              onClick={() => staging.remove(item.key)}
              {...stagedFileDrag(item.key)}
            >
              {item.file.name}
              <XIcon data-icon="inline-end" />
            </Button>
          ))}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => input.current?.click()}
          >
            <PaperclipIcon data-icon="inline-start" />
            Attach files
          </Button>
          <input
            ref={input}
            type="file"
            multiple
            hidden
            onChange={(event) => {
              staging.stage(event.target.files ?? []);
              event.target.value = "";
            }}
          />
        </div>
        {sent !== null && (
          <pre className="overflow-auto rounded-lg bg-muted p-3 text-ui-sm whitespace-pre-wrap">
            {sent}
          </pre>
        )}
      </div>
    );
  },
};

const STAGED_FILE_STATES = `// As StagedFiles, with an upload that takes its time over an image and refuses anything else.
const staging = useStagedFiles({
  upload: async (file) => {
    if (!file.type.startsWith("image/")) {
      await wait(1000);
      throw new Error("Upload refused");
    }
    await wait(4000);
    return { url: \`https://files.example/\${encodeURIComponent(file.name)}\` };
  },
});
const [error, setError] = useState<string | null>(null);

<MarkdownEditor
  staging={staging.editor}
  onSubmit={async (text) => {
    setError(null);
    try {
      send(await staging.resolve(text));
      staging.clear();
    } catch (failure) {
      setError((failure as Error).message); // "paper.pdf: Upload refused"
    }
  }}
/>
{error !== null && <FieldError>{error}</FieldError>}`;

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** A fixture file as a paste or a picker hands it over, under `name`. */
async function fixtureFile(
  fixtureName: string,
  name = fixtureName,
): Promise<File> {
  const source = fixture(fixtureName);
  const blob = await (await fetch(source.url ?? "")).blob();
  return new File([blob], name, { type: source.mime });
}

/**
 * A pasted screenshot, an image with a name of its own and a PDF, staged on
 * load, and an upload that takes four seconds over each image and refuses the
 * PDF. Mod-Enter sends: each chip shows its file uploading in turn, the PDF's
 * then shows that it failed, and the error the send threw shows below.
 */
export const StagedFileStates: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    initialValue: "The bar no longer covers the text: ",
    placeholder: "Paste or drop a file",
  },
  parameters: {
    docs: { source: { code: STAGED_FILE_STATES, language: "tsx" } },
  },
  render: function Render(args) {
    const staging = useStagedFiles({
      upload: async (file) => {
        if (!file.type.startsWith("image/")) {
          await wait(1000);
          throw new Error("Upload refused");
        }
        await wait(4000);
        return {
          url: `https://files.example/${encodeURIComponent(file.name)}`,
        };
      },
    });
    const stage = useRef(staging.stage);
    stage.current = staging.stage;
    const [error, setError] = useState<string | null>(null);
    const [sent, setSent] = useState<string | null>(null);
    useEffect(() => {
      let live = true;
      void Promise.all([
        fixtureFile("gradient.png", "image.png"),
        fixtureFile("settings-after.svg"),
        fixtureFile("paper.pdf"),
      ]).then(([shot, image, pdf]) => {
        if (!live) return;
        stage.current([shot], { fromClipboard: true });
        stage.current([image, pdf]);
      });
      return () => {
        live = false;
      };
    }, []);
    return (
      <div className="grid gap-3">
        <MarkdownEditor
          {...args}
          staging={staging.editor}
          onSubmit={async (text) => {
            setError(null);
            try {
              setSent(await staging.resolve(text));
              staging.clear();
            } catch (failure) {
              setError((failure as Error).message);
            }
          }}
        />
        {error !== null && <FieldError>{error}</FieldError>}
        {sent !== null && (
          <pre className="overflow-auto rounded-lg bg-muted p-3 text-ui-sm whitespace-pre-wrap">
            {sent}
          </pre>
        )}
      </div>
    );
  },
};

/**
 * Copy part of a web page or a document and paste it here: links, emphasis, lists, tables and
 * code come through as Markdown, and a toolbar above its last line switches it to plain text,
 * escaped text that is drawn as it was written, or a quote (Mod-. reaches it from the keyboard).
 * Mod-Shift-V pastes plain text, Mod-Alt-V a quote. Built into every MarkdownEditor.
 */
export const PasteAs: Story = {
  args: {
    placeholder: "Paste formatted text from a page here",
  },
};

/**
 * Mod-Shift-. quotes the lines a selection touches, under every cursor, and unquotes them when
 * they are all quoted already. Built into every MarkdownEditor.
 */
export const QuoteToggle: Story = {
  args: {
    initialValue:
      "Select these lines and press Mod-Shift-.\n\nThe blank line between them stays inside the quote.\n\n> Already quoted: press it here to unquote.\n",
  },
};

/**
 * Two images with `→` or `->` between them, alone in a paragraph, get a green
 * arrow: a renderer that knows the convention shows them as one comparison.
 * Copy `![after](/after.png)` and paste it on the empty last line, and the
 * paste's toolbar ends with an offer to join it to the image above (Mod-.
 * reaches the toolbar); drop it there, or a screenshot, and the offer is a
 * toolbar of its own. Built into every MarkdownEditor.
 */
export const ImagePairs: Story = {
  args: {
    initialValue:
      "![before](/before.png) → ![after](/after.png)\n\nNot a pair: see ![a](/a.png) -> ![b](/b.png) here.\n\n![before](/before.png)\n\n",
  },
};

const IMAGE_PAIR_OFFERS = `import { MarkdownEditor } from "@orz/ui-codemirror/components/markdown-editor";
import { useStagedFiles } from "@orz/ui-codemirror/hooks/use-staged-files";

const staging = useStagedFiles({ upload: (file) => uploadFile(file) });

// Or a function of each image just put in: (image) => image.url.startsWith("https://files.example/")
<MarkdownEditor staging={staging.editor} imagePairOffers="staged" />`;

/**
 * `imagePairOffers="staged"` offers to join only a file the editor staged. Paste or drop a
 * screenshot on the empty last line and the toolbar offers to compare it with the image above;
 * paste `![after](/after.png)` there as text and the paste's toolbar has no such offer. The first
 * line's arrow stays green: every pair is marked, whichever images count.
 */
export const ImagePairOffers: Story = {
  args: {
    imagePairOffers: "staged",
    initialValue:
      "![before](/before.png) → ![after](/after.png)\n\n![before](/before.png)\n\n",
  },
  parameters: {
    docs: { source: { code: IMAGE_PAIR_OFFERS, language: "tsx" } },
  },
  render: function Render(args) {
    const staging = useStagedFiles({
      upload: async (file) => ({
        url: `https://files.example/${encodeURIComponent(file.name)}`,
      }),
    });
    return <MarkdownEditor {...args} staging={staging.editor} />;
  },
};

const IS_IMAGE = `import { MarkdownEditor } from "@orz/ui-codemirror/components/markdown-editor";
import { imagePairs, markdownEmbeds, pairableImage } from "@orz/ui-markdown";

// The resolver the text is read with says which addresses are images.
const plugins = [imagePairs({ resolve }), markdownEmbeds({ resolve })];
const isImage = pairableImage({ resolve });

<MarkdownEditor isImage={isImage} />`;

/**
 * `isImage` says which addresses are images, where the app's Markdown embeds other files as images
 * too. The two pictures' arrow is green and the two source files' is not, as neither is shown as a
 * comparison, and nothing offers to join them.
 */
export const IsImage: Story = {
  args: {
    isImage: pairableImage({ resolve }),
    initialValue:
      "![before](files/settings-before.svg) → ![after](files/settings-after.svg)\n\n![before](files/pause.diff) → ![after](files/fetch-task.ts)\n",
  },
  parameters: { docs: { source: { code: IS_IMAGE, language: "tsx" } } },
};

const people = new WeakMap<CompletionOption, TaskPerson>();

/** The people who are programs, whose avatar wears a bot. */
const AGENTS = new Set(["bot-one", "claude-agent"]);

const mentions: CompletionSource = (context) => {
  const match = context.matchBefore(/@\w*$/);
  if (match === null) return null;
  const options: CompletionOption[] = TASK_PEOPLE.map((person) => {
    const option: CompletionOption = {
      label: `@${person.login}`,
      detail: person.name,
      type: "mention",
      apply: applyWithSpace(`@${person.login}`),
    };
    people.set(option, person);
    return option;
  });
  return { from: match.from, options, validFor: /^@\w*$/ };
};

const avatar = reactOption(20, "cm-completionAvatar", (option) => {
  const person = people.get(option);
  if (person === undefined) return null;
  return (
    <Avatar size="sm" aria-hidden>
      <AvatarFallback>{person.name.slice(0, 1).toUpperCase()}</AvatarFallback>
      {AGENTS.has(person.login) && (
        <AvatarBadge>
          <BotIcon />
        </AvatarBadge>
      )}
    </Avatar>
  );
});

const completion = completionWith([mentions], {
  optionClass: (option) => (people.has(option) ? completionRowClass.drawn : ""),
  addToOptions: [avatar],
});

/**
 * Type `@` for the stub mention source. A person's row draws an avatar with
 * React (`reactOption`) where the type icon stands, sized to the row's line
 * (`completionRowClass.drawn`); an agent's wears an `AvatarBadge`, which
 * stands it a step larger. An accepted mention leaves a space that
 * punctuation typed next replaces.
 */
export const Completion: Story = {
  args: {
    initialValue: "Thanks ",
    extensions: completion,
  },
  parameters: { docs: { source: { code: COMPLETION, language: "tsx" } } },
};

const tasks = new WeakMap<CompletionOption, Task>();

const STATUS: Record<TaskStatus, { name: string; dot: string }> = {
  todo: { name: "Todo", dot: "bg-muted-foreground" },
  "in-progress": { name: "In Progress", dot: "bg-warning" },
  review: { name: "Review", dot: "bg-primary" },
  closed: { name: "Done", dot: "bg-success" },
};

const references =
  (count: number): CompletionSource =>
  (context) => {
    const match = context.matchBefore(/#\d*$/);
    if (match === null) return null;
    const options = TASKS.slice(0, count).map((task) => {
      const option: CompletionOption = {
        label: `#${task.id}`,
        detail: task.title,
        apply: applyWithSpace(`#${task.id}`),
      };
      tasks.set(option, task);
      return option;
    });
    return { from: match.from, options, validFor: /^#\d*$/ };
  };

const statusIcon = reactOption(20, "cm-completionStatus", (option) => {
  const task = tasks.get(option);
  if (task === undefined) return null;
  return task.status === "closed" ? (
    <CircleCheckIcon aria-hidden className="text-muted-foreground" />
  ) : (
    <CircleDotIcon aria-hidden />
  );
});

const statusPill = reactOption(90, "cm-completionPill", (option) => {
  const task = tasks.get(option);
  if (task === undefined) return null;
  const { name, dot } = STATUS[task.status];
  return (
    <span className="flex items-baseline gap-1.5 text-muted-foreground">
      <span aria-hidden className={`size-2 self-center rounded-full ${dot}`} />
      {name}
    </span>
  );
});

const taskRowsOf = (count: number) =>
  completionWith([references(count)], {
    optionClass: (option) => (tasks.has(option) ? completionRowClass.icon : ""),
    addToOptions: [statusIcon, statusPill],
  });

const taskRows = taskRowsOf(12);
const sixRows = taskRowsOf(6);

/**
 * Type `#` for a task. Each row draws the task's status icon with React where
 * the type icon stands, and its status at the end of the row; the reference
 * stays code, and the row keeps the plain rows' height and baseline
 * (`completionRowClass.icon`).
 */
export const CompletionWithIcons: Story = {
  args: {
    initialValue: "Same cause as ",
    extensions: taskRows,
  },
  parameters: {
    docs: { source: { code: COMPLETION_ICONS, language: "tsx" } },
  },
};

/**
 * The popup inside a centred dialog, whose transform makes CodeMirror place it
 * `absolute`: type `@` on the last line, and it flips above the line, or
 * shortens, to stay inside the dialog instead of being cut by the editor or by
 * the dialog's own box.
 */
export const CompletionInDialog: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    initialValue: "Thanks\n\n\n\n",
    extensions: completion,
    className: "min-h-32",
  },
  decorators: [
    (Story) => (
      <Dialog open>
        <DialogContent>
          <DialogTitle>Finish review</DialogTitle>
          <DialogDescription>A summary for the review.</DialogDescription>
          <Story />
        </DialogContent>
      </Dialog>
    ),
  ],
  parameters: { docs: { source: { code: COMPLETION, language: "tsx" } } },
};

/**
 * A panel at the foot of a phone's page, in a window as short as the keyboard leaves it, behind the
 * bar the page pins over the text. The page tells `useScrollInsets` of the bar and nothing more: the
 * list ends under it with the picked row in sight, scrolls the rest, and is no wider than the panel,
 * which cuts what stands out of it. The panel is moved into place, as one that rises is, so
 * CodeMirror places the list `absolute`, as it always does on iOS.
 */
export const CompletionUnderBars: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    initialValue: `${"\n".repeat(12)}#`,
    extensions: taskRows,
    className: "max-h-[70dvh]",
  },
  parameters: {
    layout: "fullscreen",
    docs: { source: { code: UNDER_BARS, language: "tsx" } },
    viewport: {
      options: {
        typing: {
          name: "Phone, keyboard up",
          type: "mobile",
          styles: { width: "390px", height: "360px" },
        },
      },
    },
  },
  globals: { viewport: { value: "typing", isRotated: false } },
  render: function Render(args) {
    const bar = useRef<HTMLDivElement>(null);
    useScrollInsets({ top: [bar] });
    return (
      <div className="min-h-[200vh]">
        <Banner ref={bar} className="sticky top-0 z-30 px-4 py-9">
          <span className="font-medium">Review design.md</span>
        </Banner>
        <Frame className="fixed inset-x-4 bottom-4 z-20 translate-y-0 overflow-clip">
          <FrameBar aria-label="Comment">
            <ToolbarItem flex>
              <ToolbarItemText>Comment on line 5</ToolbarItemText>
            </ToolbarItem>
          </FrameBar>
          <MarkdownEditor {...args} />
        </Frame>
      </div>
    );
  },
  play: async ({ canvas, canvasElement }) => {
    const view = EditorView.findFromDOM(canvasElement);
    if (view === null) throw new Error("no editor");
    view.focus();
    view.dispatch({
      selection: { anchor: view.state.doc.length },
      scrollIntoView: true,
    });
    startCompletion(view);
    const list = await canvas.findByRole("listbox");
    const picked = await canvas.findByRole("option", { selected: true });
    await waitFor(() => {
      const box = picked.getBoundingClientRect();
      for (const y of [box.top + 3, box.bottom - 3])
        expect(picked).toContainElement(
          document.elementFromPoint(box.left + 24, y) as HTMLElement,
        );
      const { right, top } = list.getBoundingClientRect();
      expect(list).toContainElement(
        document.elementFromPoint(right - 12, top + 12) as HTMLElement,
      );
    });
  },
};

/**
 * A list by the window's edge, in a window so short that the page scrolled under it takes some of its
 * height and gives it back. It comes up as wide as its rows are, what React draws in them included,
 * and keeps that width: a scroll bar that comes with a shorter list takes its room from the rows.
 */
export const CompletionWidth: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    initialValue: "Same cause as #",
    extensions: sixRows,
  },
  parameters: {
    docs: { source: { code: COMPLETION_ICONS, language: "tsx" } },
    viewport: {
      options: {
        typing: {
          name: "Phone, keyboard up",
          type: "mobile",
          styles: { width: "390px", height: "360px" },
        },
      },
    },
  },
  globals: { viewport: { value: "typing", isRotated: false } },
  decorators: [
    (Story) => (
      <div className="py-[100vh]">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvas, canvasElement }) => {
    const view = EditorView.findFromDOM(canvasElement);
    if (view === null) throw new Error("no editor");
    const end = view.state.doc.length;
    const caretAt = (y: number) => {
      const line = view.coordsAtPos(end);
      if (line === null) throw new Error("the caret's line is not drawn");
      window.scrollBy({ top: line.top - y, behavior: "instant" });
    };
    view.focus();
    view.dispatch({ selection: { anchor: end } });
    caretAt(20);
    // Once unwatched: the first list on a page may come before its words' face.
    startCompletion(view);
    await canvas.findByRole("listbox");
    await document.fonts.ready;
    closeCompletion(view);

    const boxes: DOMRect[] = [];
    const watch = async (frames: number) => {
      for (let i = 0; i < frames; i++) {
        await new Promise(requestAnimationFrame);
        const list = canvas.queryByRole("listbox")?.getBoundingClientRect();
        // It waits off the window's top until it is placed.
        if (list !== undefined && list.bottom > 0) boxes.push(list);
      }
    };
    startCompletion(view);
    await waitFor(async () => {
      await watch(1);
      expect(boxes).not.toHaveLength(0);
    });
    await watch(20);
    for (const y of [60, 100, 140, 180, 100, 20]) {
      caretAt(y);
      await watch(4);
    }
    await watch(10);
    const heights = boxes.map((box) => Math.round(box.height));
    expect(Math.min(...heights)).toBeLessThan(Math.max(...heights));
    expect([...new Set(boxes.map((box) => box.width.toFixed(1)))]).toHaveLength(
      1,
    );
    for (const { right } of boxes)
      expect(right).toBeLessThanOrEqual(window.innerWidth);
  },
};

/**
 * Every `completionWith` carries `tagCompletionSource` and `snippetFieldKeys`.
 * `<det` at the start of a line offers the `<details>` template, Tab moves
 * from Title to Body, and the template never triggers inside code.
 */
export const TagCompletion: Story = {
  args: {
    extensions: completionWith([]),
    placeholder: "Type <det on its own line, then Tab through the fields",
  },
  parameters: { docs: { source: { code: TAG_COMPLETION, language: "tsx" } } },
};

type DemoCommand =
  | { type: "close" }
  | { type: "label"; name: string }
  | { type: "hide_all"; force: boolean }
  | { type: "assign"; logins: readonly string[] }
  | { type: "move"; status: string; assignee?: string }
  | { type: "me"; text: string };

// Each option carries what the app draws it from: a status its badge's look,
// a label its colour, a member who they are.
type StatusOption = ValueOption & {
  badge: { variant: "outline" } | { intent: "warning" | "success" };
};
type LabelOption = ValueOption & { color: string };
type MemberOption = ValueOption & { person: TaskPerson };

const STATUSES: readonly StatusOption[] = [
  { value: "Todo", badge: { variant: "outline" } },
  { value: "In Progress", badge: { intent: "warning" } },
  { value: "Done", badge: { intent: "success" } },
];

const providers: ValueProviders = {
  label: {
    options: TASK_LABELS.map(
      (value): LabelOption => ({
        value,
        color: TASK_LABEL_COLORS[value] ?? "",
      }),
    ),
  },
  status: { options: STATUSES },
  member: {
    options: TASK_PEOPLE.map(
      (person): MemberOption => ({
        value: person.login,
        hint: person.role,
        person,
      }),
    ),
  },
};

// A status's or a label's badge stands in the row for its name.
const faces = new WeakMap<CompletionOption, ReactNode>();
const face = reactOption(20, "cm-completionFace", (option) => {
  return faces.get(option) ?? null;
});

const drawArgument = (
  completion: CompletionOption,
  { option, spec }: CommandArgument,
) => {
  if (spec.kind !== "named") return completion;
  if (spec.source === "member" && "person" in option) {
    people.set(completion, (option as MemberOption).person);
  } else if (spec.source === "status") {
    const { badge } = option as StatusOption;
    faces.set(completion, <Badge {...badge}>{option.value}</Badge>);
  } else if (spec.source === "label") {
    const { color } = option as LabelOption;
    faces.set(
      completion,
      <Badge variant="marker" color={color}>
        {option.value}
      </Badge>,
    );
  }
  return completion;
};

const member = { kind: "named", source: "member", special: ["@me"] } as const;

const registry = createCommandRegistry<DemoCommand>([
  {
    name: "close",
    detail: "→ Done",
    args: [],
    summarize: () => "close",
    compile: () => ({ type: "close" }),
  },
  {
    name: "label",
    detail: "add a label",
    args: [
      { name: "label", value: { kind: "named", source: "label" }, rest: true },
    ],
    foundByValue: true,
    summarize: ([name]) => `label ${name}`,
    compile: ([name]) => ({ type: "label", name: String(name) }),
  },
  {
    name: "hide-all",
    detail: "hide every comment before this one",
    args: [
      {
        name: "force",
        value: { kind: "enum", values: ["force"] },
        optional: true,
      },
    ],
    summarize: ([force]) =>
      force === undefined ? "hide every comment" : "hide every comment, force",
    compile: ([force]) => ({ type: "hide_all", force: force === "force" }),
  },
  {
    name: "assign",
    detail: "assign people",
    args: [{ name: "login", value: member, multiple: true }],
    summarize: ([logins]) => `assign ${[logins ?? []].flat().join(", ")}`,
    compile: ([logins]) => ({ type: "assign", logins: [logins ?? []].flat() }),
  },
  {
    name: "move",
    detail: "change status, and maybe the assignee",
    args: [
      { name: "status", value: { kind: "named", source: "status" } },
      { name: "assignee", value: member, optional: true },
    ],
    summarize: ([status]) => `move to ${status}`,
    compile: ([status, assignee]) => ({
      type: "move",
      status: String(status),
      ...(assignee === undefined ? {} : { assignee: String(assignee) }),
    }),
  },
  {
    name: "me",
    detail: "say what you are doing",
    args: [
      { name: "text", value: { kind: "free" }, rest: true, verbatim: true },
    ],
    summarize: () => "me",
    compile: ([text]) => ({ type: "me", text: String(text) }),
  },
]);

const getRegistry = () => registry;
const getProviders = () => providers;
const commands = [
  completionWith(
    [
      commandCompletionSource(getRegistry, getProviders, {
        argumentOption: drawArgument,
      }),
    ],
    {
      optionClass: (option) =>
        people.has(option)
          ? completionRowClass.drawn
          : faces.has(option)
            ? completionRowClass.face
            : "",
      addToOptions: [avatar, face],
    },
  ),
  commandDecoration(getRegistry, getProviders),
];

const SLASH_DRAFT = [
  "Shipping this.",
  "/close",
  "/label nope",
  "/assign {alice,bot-one}",
  "/move 'In Progress' @me",
  '/me "LGTM" from me',
  "",
].join("\n");

/**
 * Type `/` at the start of a line for the command panel. A recognized line's
 * name is set in semibold; in a broken one the argument that names nothing
 * takes a wave once you stop typing, and the parse below is what a submit
 * would see. Arguments are shell words, so
 * `'In Progress'` is one; `/assign {alice,bot-one}` expands to a list
 * because its argument is declared `multiple`, and `/label` takes the rest
 * of the line unquoted. `/me` takes it `verbatim`, so its text keeps the
 * quotes it opens with. `argumentOption` draws each argument row as the
 * value is drawn elsewhere: a status as its badge, a label as its chip, a
 * person with their avatar. `/label` is `foundByValue`, so `/bug` offers
 * `/label bug`, its value drawn by `argumentOption` after the command.
 */
export const SlashCommands: Story = {
  args: { initialValue: SLASH_DRAFT, extensions: commands },
  parameters: { docs: { source: { code: SLASH_COMMANDS, language: "tsx" } } },
  render: function Render(args) {
    const [parsed, setParsed] = useState<ParsedDraft<DemoCommand>>(() =>
      parseCommandLines(SLASH_DRAFT, registry, providers),
    );
    return (
      <div className="grid gap-3">
        <MarkdownEditor
          {...args}
          onChange={(value) =>
            setParsed(parseCommandLines(value, registry, providers))
          }
        />
        <pre className="overflow-auto rounded-lg bg-muted p-3 text-ui-sm">
          {JSON.stringify(parsed, null, 2)}
        </pre>
      </div>
    );
  },
};

/**
 * Both predicates are true in code and comments. Only `inCodeContext` is also
 * true in raw HTML, which is why mention and command sources use it and tag
 * templates use `inLiteralContext`.
 */
export const CodeContext: Story = {
  args: { initialValue: CONTEXT_SAMPLE },
  parameters: { docs: { source: { code: CODE_CONTEXT, language: "tsx" } } },
  render: function Render(args) {
    const [where, setWhere] = useState<{
      literal: boolean;
      code: boolean;
    } | null>(null);
    // Built once: MarkdownEditor keeps its extensions as long as `extensions`
    // keeps its identity, and a new one installs every extension again.
    const report = useMemo(
      () =>
        EditorView.updateListener.of((update) => {
          if (!update.selectionSet && !update.docChanged) return;
          const tree = syntaxTree(update.state);
          const pos = update.state.selection.main.head;
          setWhere({
            literal: inLiteralContext(tree, pos),
            code: inCodeContext(tree, pos),
          });
        }),
      [],
    );
    return (
      <div className="grid gap-3">
        <MarkdownEditor {...args} extensions={report} />
        <p className="text-muted-foreground text-ui">
          {where === null ? (
            "Move the caret to see where it is."
          ) : (
            <>
              inLiteralContext:{" "}
              <code className="text-foreground">{String(where.literal)}</code>
              {" · "}inCodeContext:{" "}
              <code className="text-foreground">{String(where.code)}</code>
            </>
          )}
        </p>
      </div>
    );
  },
};

const MATRIX_COMMANDS = [
  "/close",
  "/label bug",
  "/label nope",
  "/move 'In Progress' @me",
  "/swap",
  "/swap Done @me",
  "",
].join("\n");

// `/swap` takes known words and still names nothing, so its line is broken with no one argument
// to blame.
const matrixRegistry = createCommandRegistry<DemoCommand>([
  ...registry.commands,
  {
    name: "swap",
    detail: "names nothing here",
    args: [
      {
        name: "status",
        value: { kind: "named", source: "status" },
        optional: true,
      },
      { name: "login", value: member, optional: true },
    ],
    summarize: () => "swap",
    compile: () => null,
  },
]);
const matrixCommands = commandDecoration(() => matrixRegistry, getProviders);

const EITHER_WAY_DOC = `# Release notes

The fetch task now retries once before it gives up.
مهمة الجلب تعيد المحاولة مرة واحدة قبل أن تتوقف، ثم تكتب السبب في السجل، وهذا السطر طويل يلتف إلى سطر ثان.
\`fetch-task.ts\` هو الملف الذي تغيّر.

- An item
- עוד פריט ברשימה.
> اقتباس.

\`\`\`ts
const greeting = "مرحبا";
\`\`\`
`;

/**
 * English, Arabic and Hebrew in one document, on a page read from the left and in a part read from the
 * right, and in the native textarea: each line starts at its own side, code from the left.
 */
export const EitherWay: Story = {
  tags: ["edge", "!autodocs"],
  args: { initialValue: EITHER_WAY_DOC, className: "min-h-32" },
  render: (args) => (
    <div className="grid gap-4">
      <MarkdownEditor {...args} ariaLabel="From the left" />
      <div dir="rtl" className="grid gap-4">
        <MarkdownEditor {...args} ariaLabel="From the right" />
        <MarkdownEditor {...args} plain ariaLabel="A textarea" />
      </div>
    </div>
  ),
};

/**
 * Each frame, plain and read-only, as CodeMirror and as a textarea, and each way a command line
 * is marked, for the computed-style probe.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  args: { className: undefined },
  render: (args) => (
    <div className="grid gap-4">
      {[false, true].flatMap((plain) =>
        (["field", "document"] as const).flatMap((variant) =>
          [false, true].map((readOnly) => {
            const name = [
              plain ? "A textarea" : "An editor",
              `as a ${readOnly ? "read-only " : ""}${variant}`,
            ].join(" ");
            return (
              <MarkdownEditor
                {...args}
                key={name}
                plain={plain}
                variant={variant}
                readOnly={readOnly}
                ariaLabel={name}
                initialValue={name}
              />
            );
          }),
        ),
      )}
      <MarkdownEditor
        {...args}
        ariaLabel="Command lines"
        initialValue={MATRIX_COMMANDS}
        extensions={matrixCommands}
      />
    </div>
  ),
};

const PICTURE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="9"><path fill="#4a8" d="M0 0h16v9H0z"/></svg>';

/** A staged file as the hook hands it to the editor, in one state for good. */
function stagedFile(
  key: string,
  name: string,
  state: Partial<Pick<StagedFile, "status" | "error" | "renamed">> = {},
): StagedFile {
  const image = name.endsWith(".svg");
  const file = image
    ? new File([PICTURE], name, { type: "image/svg+xml" })
    : new File(["%PDF-1.7"], name, { type: "application/pdf" });
  const token = `${image ? "!" : ""}[${name}](staged:${key})`;
  return { key, file, token, renamed: false, ...state };
}

const REFUSED = { status: "failed", error: "Upload refused" } as const;

const MATRIX_FILES = {
  icon: stagedFile("1-m", "plan.pdf"),
  thumbnail: stagedFile("2-m", "bars.svg"),
  nameless: stagedFile("3-m", "shot.svg", { renamed: true }),
  long: stagedFile("4-m", "settings-panel-after.pdf"),
  uploadingIcon: stagedFile("5-m", "up.pdf", { status: "uploading" }),
  uploadingThumbnail: stagedFile("6-m", "up.svg", { status: "uploading" }),
  uploadingNameless: stagedFile("7-m", "paste.svg", {
    status: "uploading",
    renamed: true,
  }),
  failedIcon: stagedFile("8-m", "no.pdf", REFUSED),
  failedThumbnail: stagedFile("9-m", "no.svg", REFUSED),
  selected: stagedFile("10-m", "held.pdf"),
  selectedFailed: stagedFile("11-m", "lost.pdf", REFUSED),
  pressed: stagedFile("12-m", "pressed.pdf"),
};

const MATRIX_STAGING: EditorFileStaging = {
  bind: () => {},
  sync: () => {},
  knows: (key) => Object.values(MATRIX_FILES).some((file) => file.key === key),
  entry: (key) => Object.values(MATRIX_FILES).find((file) => file.key === key),
  paste: () => {},
  drop: () => false,
  dragOver: () => {},
  copyText: (text) => text,
  pasteText: (text) => text,
};

/**
 * A staged file's chip in each state: with an icon, a thumbnail, a thumbnail alone and a name cut
 * short; each of the first three uploading; failed; under a selection, its spaces too; and
 * pressed, its toolbar open.
 */
export const MatrixStagedFiles: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: { className: undefined, staging: MATRIX_STAGING },
  render: ({ staging, ...args }) => {
    const { selected, selectedFailed, pressed, ...rest } = MATRIX_FILES;
    return (
      <div className="grid gap-4">
        <MarkdownEditor
          {...args}
          staging={staging}
          ariaLabel="Chips"
          initialValue={Object.values(rest)
            .map((file) => `- ${file.token} text`)
            .join("\n")}
        />
        <MarkdownEditor
          {...args}
          staging={staging}
          ariaLabel="Selected chips"
          initialValue={`Selected ${selected.token} and ${selectedFailed.token} text`}
          onView={(view) =>
            view?.dispatch({
              selection: { anchor: 0, head: view.state.doc.length },
            })
          }
        />
        <MarkdownEditor
          {...args}
          staging={staging}
          ariaLabel="A pressed chip"
          initialValue={`The toolbar opens over this line.\n${pressed.token} text`}
        />
      </div>
    );
  },
  play: async ({ canvas }) => {
    const chip = await canvas.findByTitle(MATRIX_FILES.pressed.file.name);
    await fireEvent.pointerDown(chip);
    await fireEvent.click(chip);
    await canvas.findByRole("toolbar", { name: "File: pressed.pdf" });
  },
};

// Two people, one of them a program, whose avatar wears a badge.
const MATRIX_PEOPLE = TASK_PEOPLE.slice(0, 2);

const MATRIX_ROWS: readonly CompletionOption[] = [
  ...MATRIX_PEOPLE.map((person) => {
    const option = { label: `@${person.login}`, detail: person.name };
    people.set(option, person);
    return option;
  }),
  ...STATUSES.map(({ value, badge }) => {
    const option = { label: value };
    faces.set(option, <Badge {...badge}>{value}</Badge>);
    return option;
  }),
  { label: "plain", detail: "Neither drawn nor given an icon" },
];

const matrixRows = completionWith(
  [(context) => ({ from: context.pos, options: MATRIX_ROWS, filter: false })],
  {
    optionClass: (option) =>
      people.has(option)
        ? completionRowClass.drawn
        : faces.has(option)
          ? completionRowClass.face
          : "",
    addToOptions: [avatar, face],
  },
);

/**
 * The completion panel open on load: a person's row, an agent's, whose avatar wears a badge, a
 * row for each look of a status's badge, and a plain one.
 */
export const MatrixCompletion: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: {
    ariaLabel: "Completion",
    initialValue: "Every kind of row",
    extensions: matrixRows,
  },
  play: async ({ canvas, canvasElement }) => {
    const view = EditorView.findFromDOM(canvasElement);
    if (view === null) throw new Error("no editor");
    startCompletion(view);
    await canvas.findByRole("listbox");
  },
};
