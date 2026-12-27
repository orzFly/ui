import { largeLog, link } from "@orz/fixtures/logs.ts";
import { Toolbar } from "@orz/ui/components/toolbar";
import { AnsiView, type LevelMatch, type LogLevel } from "@orz/ui-ansi";
import {
  ContentCollapse,
  ContentCollapseBody,
  ContentFrame,
} from "@orz/ui-content/attachment";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fireEvent, fn, within } from "storybook/test";
import { withWidth } from "./decorators.tsx";

const E = "\x1b[";

function hue(i: number, n: number): string {
  const h = (i / n) * 6;
  const f = (k: number) =>
    Math.round(255 * Math.max(0, Math.min(1, Math.abs(((h + k) % 6) - 3) - 1)));
  return `${E}48:2::${f(0)}:${f(4)}:${f(2)}m `;
}

const SAMPLE = [
  `${E}1m$ pnpm build${E}0m`,
  `${E}2m> tsc -p tsconfig.build.json${E}22m`,
  `docs: ${link("https://example.com/docs", "https://example.com/docs")}`,
  `[${E}32m#####${E}0m               ]  25%\r[${E}32m##########${E}0m          ]  50%\r[${E}32m####################${E}0m] 100% ${E}1;32mdone${E}0m`,
  `${E}33mwarning${E}0m: unused import ${E}1m'useMemo'${E}22m in ${E}4msrc/app.tsx${E}24m`,
  `${E}31;1merror${E}0m${E}1m TS2322:${E}0m Type 'string' is not assignable to type 'number'.`,
  `${E}4:3m${E}58;5;9mcurly underline${E}59;24m, ${E}9mstrike${E}29m, ${E}3mitalic${E}23m, ${E}7m inverse ${E}27m, ${E}53moverline${E}55m`,
  `16: ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `${E}4${i}m  `).join("")}${E}0m ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `${E}10${i}m  `).join("")}${E}0m`,
  `256: ${Array.from({ length: 36 }, (_, i) => `${E}48;5;${16 + i * 6}m `).join("")}${E}0m${Array.from({ length: 24 }, (_, i) => `${E}48;5;${232 + i}m `).join("")}${E}0m`,
  `24-bit: ${Array.from({ length: 48 }, (_, i) => hue(i, 48)).join("")}${E}0m`,
  `${E}90m  at render (src/app.tsx:12:7)${E}0m`,
  `Tests: ${E}32m41 passed${E}0m, ${E}31m1 failed${E}0m, 42 total`,
  `this text is erased${E}2K\rtext written after an erase-line`,
  `${E}1;36mInfo${E}0m bold cyan, ${E}1;34mbold blue${E}0m (the bold-is-bright toggle changes these)`,
].join("\n");

const LOG_SAMPLE = [
  "2026-10-23 09:14:02.118 INFO  [main] c.e.app.Server - Starting server on port 8080",
  "2026-10-23 09:14:02.240 DEBUG [main] c.e.app.Config - loaded 42 keys from config.yaml",
  "2026-10-23 09:14:02.512 INFO  [main] c.e.app.Server - Listening on http://app.example:8080",
  "2026-10-23 09:14:03.007 WARN  [pool-1] c.e.db.Pool - connection slow: 812 ms to db.example",
  "2026-10-23 09:14:03.990 TRACE [pool-1] c.e.db.Pool - acquire #17 -> conn-3",
  "2026-10-23 09:14:04.101 ERROR [req-81] c.e.api.Handler - request failed: GET /api/items/7",
  "java.lang.IllegalStateException: item 7 has no owner",
  "\tat com.example.api.Handler.load(Handler.java:88)",
  "\tat com.example.api.Handler.handle(Handler.java:41)",
  "\t... 23 more",
  "Caused by: java.sql.SQLException: timeout after 5000 ms in pool",
  "\tat com.example.db.Pool.acquire(Pool.java:120)",
  'level=info ts=2026-10-23T09:14:05Z msg="cache warmed" entries=1200',
  'level=warn ts=2026-10-23T09:14:06Z msg="retrying upload" attempt=2',
  '{"level":"error","time":"2026-10-23T09:14:07Z","msg":"upload failed","err":"EOF"}',
  '{"level":30,"time":1761210848000,"msg":"worker pool started","pid":4121}',
  "[2026-10-23T09:14:09Z WARN  app::sync] queue depth 512 exceeds soft limit",
  "<3>Oct 23 09:14:10 host-one kernel: disk I/O error on sdb",
  "E1023 09:14:11.000123    4121 controller.go:212] reconcile failed: not found",
  "npm warn deprecated inflight@1.0.6: This module is not supported",
  `${E}1m${E}33mwarning${E}0m${E}1m: unused variable: \`pool\`${E}0m`,
  "Traceback (most recent call last):",
  '  File "worker.py", line 12, in <module>',
  "ValueError: no errors expected here",
  "Done in 3.2s.",
  "2026-10-23 09:14:12.310 FATAL [main] c.e.app.Server - out of memory, shutting down",
].join("\n");

const LVL: readonly LogLevel[] = [
  "fatal",
  "error",
  "warn",
  "info",
  "debug",
  "trace",
];

/** Reads an app's own `lvl:<0–5>` prefix, 0 being fatal. */
function lvlPrefix(text: string): LevelMatch | null {
  const m = /^lvl:([0-5])\b/.exec(text);
  if (!m) return null;
  return { level: LVL[Number(m[1])], from: 0, to: m[0].length };
}

const CUSTOM = [
  "lvl:3 sync started",
  "lvl:4 cursor at 1200",
  "lvl:2 remote is 3 commits ahead",
  "lvl:1 push rejected: non-fast-forward",
  "  hint: fetch first",
  "lvl:3 retrying in 5 s",
  "lvl:5 tick",
  "lvl:0 store is corrupt, giving up",
  "sync stopped",
].join("\n");

const DETECTOR_SOURCE = `import { AnsiView, type LevelDetector, type LogLevel } from "@orz/ui-ansi";

const LVL: readonly LogLevel[] = ["fatal", "error", "warn", "info", "debug", "trace"];

// Reads an app's own \`lvl:<0–5>\` prefix, 0 being fatal.
const lvlPrefix: LevelDetector = (text) => {
  const m = /^lvl:([0-5])\\b/.exec(text);
  if (!m) return null;
  return { level: LVL[Number(m[1])], from: 0, to: m[0].length };
};

<AnsiView text={log} chrome="file" filename="sync.log" levels={lvlPrefix} />`;

const LARGE = largeLog(200_000);

/** Each level, a line that inherits one, one without any, and lines that bring their own colours. */
const MATRIX_LEVELS = [
  "09:14:01 FATAL disk is gone",
  "09:14:02 ERROR request failed",
  "    at load (handler.ts:88)",
  "09:14:03 WARN  slow query",
  "09:14:04 INFO  ready",
  "09:14:05 DEBUG loaded 42 keys",
  "09:14:06 TRACE tick",
  "09:14:07 INFO  after what is hidden",
  `09:14:08 WARN  ${E}32mits own green${E}0m`,
  `09:14:09 DEBUG ${E}33mits own yellow${E}0m`,
  `09:14:10 ${E}2mERROR${E}0m a dim level word`,
].join("\n");

/** Each way a wrapped line goes on. */
const MATRIX_WRAP = [
  '09:14:01 ERROR migration failed: column "owner_id" contains null values, which the new constraint does not allow',
  "    at com.example.migrate.Runner.apply(Runner.java:212) by way of com.example.migrate.Plan.run(Plan.java:88)",
  `${" ".repeat(30)}deep enough that the rows after the first start half way across the view`,
  "09:14:02 TRACE tick",
  `09:14:03 INFO  /srv/${"releases/".repeat(12)}current`,
  "09:14:04 WARN  部署已经暂停，等待数据库连接恢复之后再继续执行剩下的步骤 请检查 host-one 的磁盘空间",
  `09:14:05 DEBUG ${E}44ma ground of its own that runs on past the edge of the view and into the next row${E}0m`,
  "09:14:06 INFO  retried, and it still contains null values",
].join("\n");

/** Each way a run is drawn: the palettes, a ground, inverse, hidden, weight, underlines, a link. */
const MATRIX_RUNS = [
  "plain words",
  `${E}31mred${E}0m ${E}38;5;208morange${E}0m ${E}38;2;255;105;180mpink${E}0m ${E}2mdim${E}0m ${E}2;32mdim green${E}0m`,
  `${E}44m a ground ${E}0m ${E}7m inverse ${E}0m ${E}8mhidden${E}0m ${E}1mbold${E}0m ${E}3mitalic${E}0m`,
  `${E}4mone${E}0m ${E}4:2mtwo${E}0m ${E}4:3mcurly${E}0m ${E}4:4mdotted${E}0m ${E}4:5mdashed${E}0m ${E}4;58;5;9mred line${E}0m ${E}9mstruck${E}0m`,
  link("https://example.com/docs", "a link"),
].join("\n");

/**
 * Text with ANSI escapes drawn on a block: palette 0–15 follow the page's theme,
 * 256-colour and 24-bit stay absolute. `levels` detects each line's log level, colours rows by it
 * and, in file chrome, filters by level and searches.
 */
const meta = {
  title: "ui-ansi/AnsiView",
  component: AnsiView,
  args: { text: SAMPLE, chrome: "pane" },
  decorators: [withWidth("max-w-4xl")],
} satisfies Meta<typeof AnsiView>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The terminal pane alone, as a fence's block holds it: no header of its own. With `toolbar` it
 * hands Wrap lines, and the text Copy copies, to the bar around it.
 */
export const Playground: Story = {};

/**
 * A file on its own, a block: its header names it and holds the line count, the search, Wrap
 * lines, Download and Copy; its lines are numbered.
 */
export const File: Story = {
  args: { chrome: "file", filename: "build.log", downloadUrl: "#" },
};

/**
 * With `onOpen`, the name is a link to `href`, and ⤢ joins the header: a plain click on either
 * opens the viewer.
 */
export const Open: Story = {
  args: {
    chrome: "file",
    filename: "build.log",
    downloadUrl: "#",
    href: "#",
    onOpen: fn(),
  },
};

/**
 * A `.log` attachment: every shape the default detector reads, a Java trace and a Python one. The
 * level chips are the header's second row, the line count at their end.
 */
export const Levels: Story = {
  args: {
    text: LOG_SAMPLE,
    chrome: "file",
    levels: true,
    filename: "server.log",
    downloadUrl: "#",
  },
};

/** A detector function in place of the default, for logs with their own shape. */
export const CustomDetector: Story = {
  args: {
    text: CUSTOM,
    chrome: "file",
    filename: "sync.log",
    levels: lvlPrefix,
  },
  parameters: { docs: { source: { code: DETECTOR_SOURCE, language: "tsx" } } },
};

/**
 * Lines too long for the view, wrapped: each breaks at a space, its later rows two cells past its
 * own indentation behind a ↳. Wrap lines undoes it.
 */
export const Wrap: Story = {
  args: {
    text: LOG_SAMPLE,
    chrome: "file",
    levels: true,
    filename: "server.log",
    wrap: true,
  },
  decorators: [withWidth("max-w-md")],
};

/** Bold text in palette colours 0–7 drawn in 8–15, as many terminals do. */
export const BoldIsBright: Story = {
  args: { boldIsBright: true },
};

/**
 * 200,000 generated lines in every detected format, with traces, `\r` progress bars, OSC 8 links
 * and a few `needle` lines: only the rows in view are mounted.
 */
export const LargeLog: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    text: LARGE,
    chrome: "file",
    levels: true,
    filename: "app.log",
    downloadUrl: "#",
    maxHeight: "32rem",
  },
  argTypes: { text: { control: false } },
};

/**
 * Every part once, for a computed-style probe: each level with a match in its word, a level let
 * go and the gap it leaves, each way a run is drawn with the match at one on a ground, a pattern
 * that does not parse, the parts in a bar of each size, and panes with and without a frame.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: { text: MATRIX_LEVELS, chrome: "file" },
  render: (args) => (
    <div className="grid gap-4">
      <AnsiView {...args} levels filename="levels.log" downloadUrl="#" />
      <AnsiView {...args} text={MATRIX_RUNS} filename="runs.ansi" />
      <AnsiView {...args} text="one line" filename="invalid.ansi" />
      <AnsiView
        {...args}
        levels
        filename="xs.log"
        toolbar={(parts) => (
          <Toolbar size="xs" aria-label="xs">
            {parts}
          </Toolbar>
        )}
      />
      <AnsiView
        {...args}
        levels
        text="09:14:01 INFO  sm"
        filename="sm.log"
        toolbar={(parts) => (
          <Toolbar size="sm" aria-label="sm">
            {parts}
          </Toolbar>
        )}
      />
      <AnsiView
        {...args}
        levels
        text="09:14:01 INFO  default"
        filename="default.log"
        toolbar={(parts) => <Toolbar aria-label="default">{parts}</Toolbar>}
      />
      <AnsiView {...args} chrome="pane" text={MATRIX_RUNS} filename="Framed" />
      <AnsiView
        {...args}
        chrome="pane"
        levels
        wrap
        frame={false}
        filename="Bare"
        className="max-w-48"
      />
    </div>
  ),
  play: async ({ canvas, userEvent }) => {
    const [levels, runs, invalid] = canvas.getAllByRole("searchbox", {
      name: "Search log",
    });
    const [trace] = canvas.getAllByRole("button", { name: /^TRACE/ });
    const [regex] = canvas
      .getAllByRole("button", { name: "Regular expression" })
      .slice(2);
    const [next] = canvas.getAllByRole("button", { name: "Next match" });
    if (!levels || !runs || !invalid || !trace || !regex || !next)
      throw new Error("a part the play works on is missing");
    // Bare events on the buttons, which show a tooltip under a pointer.
    fireEvent.click(trace);
    await userEvent.type(levels, "a");
    await canvas.findByText(/^1 \/ \d+$/);
    fireEvent.click(next);
    await canvas.findByText(/^2 \/ \d+$/);
    await userEvent.type(runs, "ground");
    await canvas.findByText("1 / 1");
    fireEvent.click(regex);
    await userEvent.type(invalid, "(");
    await canvas.findByText("Invalid regex");
  },
};

/**
 * Wrapped, each way a row can go on: past an indentation, deep ones to half the width, a word
 * longer than a row, Chinese, a level's wash and a run's own ground across the break, a match across
 * it, and the gap a hidden level leaves; numbered, and in a pane without numbers.
 */
export const MatrixWrap: Story = {
  tags: ["edge", "!autodocs"],
  args: { text: MATRIX_WRAP, levels: true, wrap: true, chrome: "file" },
  render: (args) => (
    <div className="grid gap-4">
      <AnsiView {...args} filename="wrap.log" />
      <AnsiView {...args} chrome="pane" filename="Wrapped" />
    </div>
  ),
  decorators: [withWidth("max-w-sm")],
  play: async ({ canvas, canvasElement, userEvent }) => {
    // In a row this narrow the level is in the ⋯.
    await userEvent.click(
      await canvas.findByRole("button", { name: "More levels" }),
    );
    const page = within(canvasElement.ownerDocument.body);
    fireEvent.click(
      await page.findByRole("menuitemcheckbox", { name: /^TRACE/ }),
    );
    await userEvent.keyboard("{Escape}");
    await canvas.findByRole("button", { name: "More levels (1 hidden)" });
    // The field folds into its icon in a bar this narrow.
    const icon = canvas.queryByRole("button", { name: "Search log" });
    if (icon) await userEvent.click(icon);
    await userEvent.type(
      await canvas.findByRole("searchbox", { name: "Search log" }),
      "contains null",
    );
    await canvas.findByText("1 / 2");
  },
};

/**
 * A log long enough to be virtual in a block that is cut: it takes a screen and scrolls sideways
 * alone.
 */
export const MatrixCut: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    text: Array.from({ length: 5001 }, (_, i) => `line ${i + 1}`).join("\n"),
    frame: false,
  },
  decorators: [
    (Story) => (
      <ContentFrame>
        <ContentCollapse collapse lines={5001}>
          <ContentCollapseBody>
            <Story />
          </ContentCollapseBody>
        </ContentCollapse>
      </ContentFrame>
    ),
  ],
};

/** The search on a phone, open, a mode on: its modes gathered into one menu with their count. */
export const MatrixSearchOnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  args: { text: MATRIX_RUNS, chrome: "file", filename: "phone.ansi" },
  decorators: [
    (Story) => (
      <div data-pointer="coarse" style={{ width: 260 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole("button", { name: "Search log" }),
    );
    await userEvent.type(
      await canvas.findByRole("searchbox", { name: "Search log" }),
      "a",
    );
    // Out of sight in the box, as the menu holds the modes, so it has no name to find it by.
    fireEvent.click(canvas.getByLabelText("Match case"));
    await canvas.findByRole("button", { name: "Search options (1 on)" });
    await canvas.findByText(/^\d+ \/ \d+$/);
  },
};
