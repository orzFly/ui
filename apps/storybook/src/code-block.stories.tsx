import {
  CodeBlock,
  CodeWorkerProvider as CodeWorkerProviderView,
  FenceFrame,
  fenceFilename,
} from "@orz/ui-code";
import PierreWorker from "@pierre/diffs/worker/worker.js?worker";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { withWidth } from "./decorators.tsx";

const SNIPPET = `/** 取消当前操作，返回上一层。 */
export function cancel(reason?: string): void {
  console.info("cancelled", reason ?? "没有原因");
}`;

const WHOLE_FILE = `import { createStore } from "./store.ts";

export interface Task {
  id: number;
  title: string;
  done: boolean;
}

type Filter = "all" | "open" | "done";

const tasks = createStore<Task[]>([]);

export function addTask(title: string): Task {
  const task = { id: Date.now(), title, done: false };
  tasks.update((list) => [...list, task]);
  return task;
}

export function toggle(id: number): void {
  tasks.update((list) =>
    list.map((task) => (task.id === id ? { ...task, done: !task.done } : task)),
  );
}

export function visible(filter: Filter): Task[] {
  const list = tasks.get();
  switch (filter) {
    case "open":
      return list.filter((task) => !task.done);
    case "done":
      return list.filter((task) => task.done);
    default:
      return list;
  }
}

export function clearDone(): number {
  const before = tasks.get().length;
  tasks.update((list) => list.filter((task) => !task.done));
  return before - tasks.get().length;
}
`;

const LONG_LINES = `export async function syncAttachments(store: AttachmentStore, remote: RemoteClient): Promise<SyncReport> {
  const pending = await store.list({ state: "pending", limit: 50, orderBy: "createdAt" });
  for (const attachment of pending) {
    if (attachment.size > remote.maxUploadBytes) {
      report.skipped.push({ id: attachment.id, reason: \`larger than \${remote.maxUploadBytes} bytes\` });
      continue;
    }
    await remote.upload(attachment.id, await store.read(attachment.id), { retries: 3 });
  }
}`;

const FENCES = [
  {
    tag: "python",
    code: 'def greet(name: str) -> str:\n    return f"hello, {name}"',
  },
  { tag: "rust", code: 'fn main() {\n    println!("hello, world");\n}' },
  { tag: "shell", code: "pnpm install && pnpm test" },
  { tag: "zzz", code: "An unknown tag falls back to plain text." },
];

// About 1 MB of code: enough that tokenizing it on the main thread holds the tab for seconds.
const LONG_FILE = Array.from({ length: 900 }, (_, i) =>
  WHOLE_FILE.replaceAll("Task", `Task${i}`),
).join("\n");

const newPierreWorker = () => new PierreWorker();

const WORKER_SNIPPET = `import { CodeBlock, CodeWorkerProvider } from "@orz/ui-code";
// Vite's worker import; another bundler starts @pierre/diffs/worker/worker.js its own way.
import PierreWorker from "@pierre/diffs/worker/worker.js?worker";

// Once, at the app's root: codeContent's files tokenize off the main thread below it.
<CodeWorkerProvider workerFactory={() => new PierreWorker()}>
  {/* A CodeBlock asks for it with offThread, and caps its height: it virtualizes against its box. */}
  <CodeBlock filename="tasks.ts" contents={text} lineNumbers offThread className="max-h-96 overflow-auto" />
</CodeWorkerProvider>`;

const meta = {
  title: "ui-code/CodeBlock",
  component: CodeBlock,
  args: { filename: "snippet.ts", contents: SNIPPET },
  parameters: { guidelines: "/guidelines/patterns/code-blocks/" },
} satisfies Meta<typeof CodeBlock>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** Inside a `FenceFrame`, which carries Copy and the edge, the block turns its own Copy off. */
export const InFenceFrame: Story = {
  args: { copy: false },
  decorators: [
    (Story, { args }) => (
      <FenceFrame text={args.contents} lang="ts">
        <Story />
      </FenceFrame>
    ),
  ],
};

export const LineNumbers: Story = {
  args: { filename: "tasks.ts", contents: WHOLE_FILE, lineNumbers: true },
};

/**
 * In a narrow column a long line wraps. Each row it wraps onto starts past the line's own
 * indentation, behind a faint ↳, so it reads as the same statement at any depth.
 */
export const Wrapping: Story = {
  args: { filename: "sync.ts", contents: LONG_LINES },
  decorators: [withWidth("max-w-sm")],
};

export const FenceTags: Story = {
  decorators: [withWidth("max-w-xl")],
  render: (args) => (
    <div className="grid gap-4">
      {FENCES.map(({ tag, code }) => (
        <div key={tag} className="grid gap-1">
          <p className="text-muted-foreground text-ui">
            <code>{tag}</code> → <code>{fenceFilename(tag)}</code>
          </p>
          <CodeBlock {...args} filename={fenceFilename(tag)} contents={code} />
        </div>
      ))}
    </div>
  ),
};

/**
 * Without the provider, these lines would hold the tab while they tokenize; with it, they show at
 * once and their colours follow.
 */
export const CodeWorkerProvider: Story = {
  args: {
    filename: "tasks.ts",
    contents: LONG_FILE,
    lineNumbers: true,
    offThread: true,
    className: "max-h-96 overflow-auto",
  },
  render: (args) => (
    <CodeWorkerProviderView workerFactory={newPierreWorker}>
      <CodeBlock {...args} />
    </CodeWorkerProviderView>
  ),
  parameters: { docs: { source: { code: WORKER_SNIPPET, language: "tsx" } } },
};

/**
 * Each block is its plain text until it nears the window, so a page of them opens at once;
 * `eager` draws them all.
 */
export const ManyBlocks: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-4">
      {Array.from({ length: 200 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list
        <CodeBlock key={i} {...args} contents={`// ${i + 1}\n${SNIPPET}`} />
      ))}
    </div>
  ),
};

export const Empty: Story = {
  tags: ["edge", "!autodocs"],
  args: { filename: "empty.txt", contents: "" },
};
