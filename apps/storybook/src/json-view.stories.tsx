import serviceToml from "@orz/fixtures/config/service.toml?raw";
import requestText from "@orz/fixtures/json/agent-request.json?raw";
import requestJson5 from "@orz/fixtures/json/agent-request.json5?raw";
import {
  deepNesting,
  hugeString,
  largeArray,
  largeObject,
} from "@orz/fixtures/json/large.ts";
import rightToLeftJson5 from "@orz/fixtures/json/right-to-left.json5?raw";
import manifestsYaml from "@orz/fixtures/yaml/manifests.yaml?raw";
import pipelineYaml from "@orz/fixtures/yaml/pipeline.yaml?raw";
import {
  agentTraceSummary,
  type JsonDocument,
  type JsonSummary,
  JsonView,
  parseJson,
} from "@orz/ui-json";
import { parseToml } from "@orz/ui-json/toml";
import { parseYaml } from "@orz/ui-json/yaml";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fireEvent, fn, within } from "storybook/test";
import { argsUpdater } from "./args.ts";
import { withHeight, withRtl, withWidth } from "./decorators.tsx";

const REQUEST = JSON.parse(requestText) as Record<string, unknown>;
// The Playground's value, short enough that Show code stays readable.
const SAMPLE = {
  model: REQUEST.model,
  stream: REQUEST.stream,
  max_tokens: REQUEST.max_tokens,
  temperature: REQUEST.temperature,
  messages: REQUEST.messages,
  metadata: REQUEST.metadata,
};

const json5Document = (text: string): JsonDocument => {
  const parsed = parseJson(text, { dialect: "json5" });
  return parsed.ok ? parsed.document : { value: null };
};

const DOCUMENT = json5Document(requestJson5);
const RIGHT_TO_LEFT = json5Document(rightToLeftJson5);

const JSON5_COMMENTS = `import { JsonView, parseJson } from "@orz/ui-json";

const parsed = parseJson(text, { dialect: "json5" });

{parsed.ok && <JsonView document={parsed.document} />}`;

const yamlDocument = async (text: string) => {
  const parsed = await parseYaml(text);
  return parsed.ok ? parsed.document : { value: null };
};

const PIPELINE = await yamlDocument(pipelineYaml);
const MANIFESTS = await yamlDocument(manifestsYaml);
const RECURSIVE = await yamlDocument(
  "# a list that holds itself\nloop: &loop\n  - first\n  - *loop\nagain: *loop\n",
);

const YAML = `import { JsonView } from "@orz/ui-json";
import { parseYaml } from "@orz/ui-json/yaml";

const parsed = await parseYaml(text);

{parsed.ok && <JsonView document={parsed.document} />}`;

const tomlDocument = async (text: string) => {
  const parsed = await parseToml(text);
  return parsed.ok ? parsed.document : { value: null };
};

const SERVICE = await tomlDocument(serviceToml);
const SCATTERED = await tomlDocument(
  '[server]\nhost = "0.0.0.0"\nport = 8080\n\n[logging]\nlevel = "info"\n\n[server.tls]\nenabled = false\n',
);

const TOML = `import { JsonView } from "@orz/ui-json";
import { parseToml } from "@orz/ui-json/toml";

const parsed = await parseToml(text);

{parsed.ok && <JsonView document={parsed.document} />}`;

const DEEP_NESTING = `// { level: 1, next: { level: 2, next: … { level: 5000, next: null } } }
<JsonView value={value} />`;

/** picotera's Chinese strings, as an app that speaks Chinese passes them. */
const CHINESE = {
  toolbar: "文档",
  collapseAll: "折叠全部",
  expandAll: "展开全部",
  copyDocument: "复制",
  wrap: "自动换行",
  inspectDocument: "单独查看",
  search: "搜索键名或值",
  searchPlaceholder: "搜索",
  matches: (n: number) => `${n} 命中`,
  items: (n: number) => `[${n} 项]`,
  chars: (n: string) => `${n} 字符`,
  rowActions: (path: string) => `${path} 的操作`,
  itemRange: (from: number, to: number) => `第 ${from} 到 ${to} 项`,
  keyRange: (first: string, last: string) => `键 ${first} 到 ${last}`,
  keySelected: "已选中键名",
  valueSelected: "已选中值",
  copy: "复制",
  copyAsJson: "复制为 JSON",
  copyCompact: "复制为紧凑 JSON",
  copySource: "复制原文",
  copyPath: "复制路径",
  copyKey: "复制键名",
  goToAnchor: "跳到锚点",
  inspect: "单独查看",
  expandSubtree: "展开子树",
  collapseSubtree: "折叠子树",
  selectMembers: "选择多项…",
  copyMembers: (n: number) => `复制 ${n} 项`,
  copied: "已复制",
  copiedValue: "已复制",
  copiedJson: "已复制 JSON",
  copiedSource: "已复制原文",
  copiedPath: "已复制路径",
  copiedKey: "已复制键名",
  copiedMembers: (n: number) => `已复制 ${n} 项`,
  cannotSerialise: "无法序列化",
  rowBudget: (limit: string) =>
    `已达 ${limit} 行上限，其余节点未列出 — 折叠部分节点后再展开。`,
  expandBudget: "部分子树过深未展开，避免一次渲染过多节点。",
  searchBudget: "搜索未扫描完整文档，可能还有未列出的命中。",
  dismiss: "知道了",
  inspectTitle: "单独查看",
  close: "关闭",
  download: "下载",
  parseAsJson: "解析为 JSON",
  showText: "查看原文",
  notJson: "不是合法的 JSON",
};

const meta = {
  title: "ui-json/JsonView",
  component: JsonView,
  parameters: { guidelines: "/guidelines/patterns/code-blocks/" },
  args: {
    value: SAMPLE,
    defaultExpandDepth: 3,
    maxHeight: 480,
    fill: false,
    inspectRoot: true,
    defaultWrap: false,
  },
  argTypes: {
    value: { control: "object" },
    document: { control: false },
    summary: { control: false },
    labels: { control: false },
    selection: { control: "object" },
  },
  decorators: [withWidth("max-w-3xl")],
} satisfies Meta<typeof JsonView>;

export default meta;
type Story = StoryObj<typeof meta>;

/** `name` heads the block, as a file's name does; without one the header shows the format. */
export const Playground: Story = { args: { name: "request.json" } };

/**
 * `defaultExpandDepth` counts the root as the first level: `1` lists its members, all closed;
 * `Infinity` opens every level, short of one that would pass the row budget.
 */
export const ExpandDepth: Story = {
  render: (args) => (
    <div className="grid gap-4 md:grid-cols-2">
      <JsonView {...args} defaultExpandDepth={1} />
      <JsonView {...args} defaultExpandDepth={Infinity} />
    </div>
  ),
};

/**
 * A JSON5 document through `parseJson`: its comments are rows of their own, before the member
 * they belong to or after a container's last child, and a comment after a value trails its row.
 * Numbers and strings show as written (`0x2000`, `+2`).
 */
export const Json5Comments: Story = {
  args: { document: DOCUMENT, value: undefined },
  parameters: {
    docs: { source: { code: JSON5_COMMENTS, language: "tsx" } },
  },
};

/**
 * A YAML document through `parseYaml`: its `#` comments place as JSON5's do, and its anchors,
 * aliases and tags show before the value as YAML writes them. An alias such as `<<: *defaults`
 * opens onto what it names; its menu's Go to anchor selects the anchor.
 */
export const Yaml: Story = {
  args: { document: PIPELINE, value: undefined },
  parameters: {
    docs: { source: { code: YAML, language: "tsx" } },
  },
};

/**
 * A TOML document through `parseToml`: each `[table]` header is the member it names and each
 * `[[array]]` item an item of its array, its `#` comments placed as YAML's are. Numbers keep
 * their text (`0x1F`, `1_500`, `inf`), and dates and times show as written. Copy source on a
 * table written in more than one place copies each place.
 */
export const Toml: Story = {
  args: { document: SERVICE, value: undefined },
  parameters: {
    docs: { source: { code: TOML, language: "tsx" } },
  },
};

/**
 * A controlled selection. Click a key, a value or a row's gutter, Shift+click or drag for a range
 * of siblings; the `selection` control follows, and editing it moves the selection.
 */
export const Selection: Story = {
  args: {
    selection: { type: "members", anchor: "$.stream", focus: "$.temperature" },
    onSelectionChange: fn(),
  },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    return (
      <JsonView
        {...args}
        onSelectionChange={(selection) => {
          updateArgs({ selection });
          args.onSelectionChange?.(selection);
        }}
      />
    );
  },
};

/** Soft wrap: strings wrap within the view, and a preview is cut at 1000 characters, not 160. */
export const Wrap: Story = {
  args: { value: REQUEST, wrap: true, onWrapChange: fn() },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    return (
      <JsonView
        {...args}
        onWrapChange={(wrap) => {
          updateArgs({ wrap });
          args.onWrapChange?.(wrap);
        }}
      />
    );
  },
};

/**
 * `agentTraceSummary` reads a collapsed message or tool call in an LLM request: `user "List the
 * files…"`, `Bash(command="ls -la")`. Two levels open, so each message stays collapsed and reads
 * as its summary.
 */
export const AgentTraceSummary: Story = {
  args: { value: REQUEST, summary: agentTraceSummary, defaultExpandDepth: 2 },
};

/** Every string through `labels`: here picotera's Chinese. */
export const Labels: Story = {
  args: {
    value: REQUEST,
    summary: agentTraceSummary,
    labels: CHINESE,
    defaultExpandDepth: 2,
  },
};

/** With `fill` the view takes its parent's height. */
export const Fill: Story = {
  args: { value: REQUEST, fill: true },
  decorators: [withHeight(320)],
};

/**
 * A hundred thousand items at the root: they show in buckets of a thousand, the first open. A
 * search for `retry` meets the search's budget before the end, and still lists what it found.
 */
export const LargeDocument: Story = {
  tags: ["edge", "!autodocs"],
  args: { value: largeArray(100000) },
};

/** 5000 keys: an object's buckets are named by their first and last keys. */
export const LargeObject: Story = {
  tags: ["edge", "!autodocs"],
  args: { value: largeObject() },
};

/** 5000 levels deep: every walk runs on its own stack, so Expand all reaches the bottom. */
export const DeepNesting: Story = {
  tags: ["edge", "!autodocs"],
  args: { value: deepNesting() },
  // Storybook infers an arg's type, and the JSX printer writes a prop, by recursing through the
  // value a call per level, and both overflow the stack at this depth: a declared type and a
  // written snippet keep either from walking it.
  argTypes: {
    value: { type: { name: "other", value: "unknown" }, control: false },
  },
  parameters: {
    docs: { source: { code: DEEP_NESTING, language: "tsx" } },
  },
};

/** One 5 MB string: its row is cut from a bounded slice, and Inspect windows the whole text. */
export const HugeString: Story = {
  tags: ["edge", "!autodocs"],
  args: { value: hugeString() },
};

/** A stream of three YAML documents: the root lists them, a row each. */
export const YamlStream: Story = {
  tags: ["edge", "!autodocs"],
  args: { document: MANIFESTS, value: undefined },
  parameters: {
    docs: { source: { code: YAML, language: "tsx" } },
  },
};

/** An alias inside the node it names holds itself: its row is a leaf, and Expand all stops there. */
export const RecursiveAlias: Story = {
  tags: ["edge", "!autodocs"],
  args: { document: RECURSIVE, value: undefined },
  parameters: {
    docs: { source: { code: YAML, language: "tsx" } },
  },
};

/** `server` is written in two places with `[logging]` between: Copy source gives both, not `[logging]`. */
export const TomlScatteredTable: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    document: SCATTERED,
    value: undefined,
    selection: { type: "value", path: "$.server" },
  },
  parameters: {
    docs: { source: { code: TOML, language: "tsx" } },
  },
};

/** A document as the props of a view, in place of the `value` its `args` hold. */
const shown = (document: JsonDocument) => ({ document, value: undefined });

const MATRIX = {
  kinds: json5Document(`// above the root
{
  "text": "short", // after a value
  "cut": "${"cut ".repeat(41).trim()}",
  "count": 3,
  "on": true,
  "none": null,
  "list": [{ "in": 1 }, [2, 3], {}, []],
  // after the last
}`),
  marks: await yamlDocument(
    "anchored: &x\n  in: 1\nalias: *x\ntagged: !!binary aGk=\n",
  ),
  members: json5Document(`{
  "before": 0,
  "first": 1,
  // inside the range
  "open": { "in": 2 },
  "last": 3,
  "after": 4,
}`),
  wrapped: json5Document(`{
  // a comment of enough words to run onto a second line where the view is this narrow
  "prose": "A string of enough words to run onto a second line where the view is this narrow.", // trails it
  "picked": "Another string of enough words to run onto a second line, and this one is selected.",
  "pair": [1, 2],
}`),
};

/** What `summary` reads from a member of `SUMMARISED`, by its `is`. */
const SUMMARIES: Record<string, JsonSummary> = {
  call: {
    tags: [
      { key: "tool", text: "tool", emphasis: true },
      { key: "cached", text: "cached" },
    ],
    name: "Bash",
    args: [
      { kind: "punct", text: "(" },
      { kind: "key", text: "command=" },
      { kind: "value", text: '"ls -la"' },
      { kind: "punct", text: ", " },
      { kind: "name", text: "dry" },
      { kind: "punct", text: ")" },
    ],
    text: null,
  },
  said: {
    tags: [{ key: "role", text: "user" }],
    name: null,
    args: null,
    text: "List the files in the folder",
  },
  named: { tags: [], name: "a name of its own", args: null, text: null },
  inked: {
    tags: [{ key: "a", text: "an emphasised tag", emphasis: true }],
    name: null,
    args: null,
    text: null,
  },
  muted: {
    tags: [{ key: "a", text: "a plain tag" }],
    name: null,
    args: null,
    text: null,
  },
};
const SUMMARISED = {
  call: { is: "call" },
  said: { is: "said" },
  named: { is: "named" },
  inked: { is: "inked" },
  muted: { is: "muted" },
  bare: { is: "bare" },
};
const summaryOf = (record: Record<string, unknown>) =>
  SUMMARIES[String(record.is)] ?? null;

const LONG_KEY = "a key that is longer than half of the view it stands in";
const BUCKETS = Array.from({ length: 1001 }, () => 0);
// Together past the rows a view opens at once.
const TOO_MANY = Object.fromEntries(
  Array.from({ length: 21 }, (_, i) => [
    `list${i}`,
    Array.from({ length: 1000 }, () => i),
  ]),
);

/**
 * Each thing a row draws and each state it is in, once, in small views without a header: every
 * kind of value, comment, mark and summary, each selection, wrapped and not, and buckets. Then a
 * search's marks and count, the warning strip, and a filled view without a frame. The view with a
 * key selected holds the focus, so its row is ringed.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: { value: undefined, defaultExpandDepth: 2 },
  render: (args) => {
    const bare = { ...args, toolbar: () => null };
    return (
      <div className="grid grid-cols-2 items-start gap-4">
        <JsonView
          {...bare}
          {...shown(MATRIX.kinds)}
          labels={{ toolbar: "Kinds" }}
        />
        <JsonView
          {...bare}
          {...shown(MATRIX.wrapped)}
          labels={{ toolbar: "Wrapped" }}
          defaultWrap
          defaultSelection={{ type: "value", path: "$.picked" }}
        />
        <JsonView
          {...bare}
          {...shown({ value: SUMMARISED })}
          labels={{ toolbar: "Summaries" }}
          defaultExpandDepth={1}
          summary={summaryOf}
        />
        <JsonView
          {...bare}
          {...shown({ value: SUMMARISED })}
          labels={{ toolbar: "Wrapped summaries" }}
          defaultExpandDepth={1}
          summary={summaryOf}
          defaultWrap
          defaultSelection={{
            type: "members",
            anchor: "$.call",
            focus: "$.said",
          }}
        />
        <JsonView
          {...bare}
          {...shown(MATRIX.members)}
          labels={{ toolbar: "Members selected" }}
          defaultSelection={{
            type: "members",
            anchor: "$.first",
            focus: "$.last",
          }}
        />
        <JsonView
          {...bare}
          {...shown({ value: { held: { a: 1, b: [2] }, next: 3 } })}
          labels={{ toolbar: "Value selected" }}
          defaultSelection={{ type: "value", path: "$.held" }}
        />
        <JsonView
          {...bare}
          {...shown({ value: { picked: "a key", next: 4 } })}
          labels={{ toolbar: "Key selected" }}
          defaultSelection={{ type: "key", path: "$.picked" }}
        />
        <JsonView
          {...bare}
          {...shown({ value: { [LONG_KEY]: "a value" } })}
          labels={{ toolbar: "Wrapped key" }}
          defaultWrap
          defaultSelection={{ type: "key", path: `$["${LONG_KEY}"]` }}
        />
        <JsonView
          {...bare}
          {...shown({ value: BUCKETS })}
          labels={{ toolbar: "Buckets selected" }}
          maxHeight={44}
          defaultSelection={{ type: "value", path: "$" }}
        />
        <JsonView
          {...bare}
          {...shown({ value: BUCKETS })}
          labels={{ toolbar: "Wrapped buckets" }}
          maxHeight={44}
          defaultWrap
        />
        <JsonView
          {...bare}
          {...shown(MATRIX.marks)}
          labels={{ toolbar: "Marks" }}
          defaultExpandDepth={1}
        />
        <div className="h-20">
          <JsonView
            {...bare}
            {...shown({ value: { filled: true } })}
            labels={{ toolbar: "Filled" }}
            fill
            frame={false}
          />
        </div>
        <JsonView
          {...args}
          {...shown({ value: { alpha: "final", other: 5 } })}
          labels={{ toolbar: "Searched" }}
          className="col-span-2"
        />
        <JsonView
          {...args}
          {...shown({ value: TOO_MANY })}
          labels={{ toolbar: "Past the budget" }}
          defaultExpandDepth={1}
          maxHeight={44}
        />
      </div>
    );
  },
  play: async ({ canvas, userEvent }) => {
    const buttons = canvas.getAllByRole("button", { name: "Expand all" });
    await userEvent.click(buttons.at(-1) as HTMLElement);
    await canvas.findByRole("button", { name: "Dismiss" });
    const [search] = canvas.getAllByRole("searchbox");
    await userEvent.type(search as HTMLElement, "al");
    await canvas.findByText("1 match");
    canvas.getByRole("tree", { name: "Key selected" }).focus();
  },
};

/** The ⋯ of the keyboard's row with its menu open. */
export const MatrixMenu: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: {
    value: { picked: "a key", next: 1 },
    defaultSelection: { type: "key", path: "$.picked" },
    toolbar: () => null,
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Actions for $.picked" }),
    );
    await within(canvasElement.ownerDocument.body).findByRole("menu");
  },
};

/** The ⋯ of a selection, which stands in for its rows', with its menu open. */
export const MatrixSelectionMenu: Story = {
  ...MatrixMenu,
  args: {
    ...MatrixMenu.args,
    defaultSelection: { type: "value", path: "$.picked" },
  },
};

/** The menu a right-click opens, where it landed. */
export const MatrixPointMenu: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: { value: { picked: "a key", next: 1 }, toolbar: () => null },
  play: async ({ canvas, canvasElement }) => {
    await fireEvent.contextMenu(canvas.getByText("picked"), {
      clientX: 160,
      clientY: 60,
    });
    await within(canvasElement.ownerDocument.body).findByRole("menu");
  },
};

const BROKEN = `[1, 2,
  "${"a line of text long enough to wrap in the dialog, ".repeat(4).trim()}"`;

/** Opens the view's Inspect dialog and presses `press` in it. */
const inspect =
  (press?: string): Story["play"] =>
  async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Inspect document" }),
    );
    const dialog = await within(canvasElement.ownerDocument.body).findByRole(
      "dialog",
    );
    if (press !== undefined) {
      await userEvent.click(
        within(dialog).getByRole("button", { name: press }),
      );
    }
  };

/** Inspect on a string: its text wrapped, and that it is no JSON, which Parse as JSON found. */
export const MatrixInspectText: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: { value: BROKEN },
  play: inspect("Parse as JSON"),
};

/** The same text with its lines as they are, below the `sm` breakpoint. */
export const MatrixInspectLinesOnAPhone: Story = {
  ...MatrixInspectText,
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: false },
  },
  play: inspect("Wrap lines"),
};

/** Inspect on a number. */
export const MatrixInspectScalar: Story = {
  ...MatrixInspectText,
  args: { value: 42 },
  play: inspect(),
};

/** Inspect on an object: a tree of its own, which fills the dialog. */
export const MatrixInspectTree: Story = {
  ...MatrixInspectText,
  args: { value: { inside: [1] }, defaultExpandDepth: 1 },
  play: inspect(),
};

/**
 * Keys, strings and comments in Arabic and Hebrew on a page read from the right: the bar turns
 * with the page, the rows are read from the left as any source text is, and each key and string
 * takes its own direction, its colon and its quotes in their places.
 */
export const RightToLeft: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    value: undefined,
    document: RIGHT_TO_LEFT,
    defaultExpandDepth: 1,
    summary: agentTraceSummary,
  },
  decorators: [withRtl],
};
