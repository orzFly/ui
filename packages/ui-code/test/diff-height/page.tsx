// The page diff-height.test.ts opens in Chromium: diffs drawn as an app draws them, each with how
// tall it was on every frame and where its rows stood at first and at last. All on one page, as what
// is measured is over once pierre and its highlighter have loaded.
/// <reference types="vite/client" />
import "./page.css";
import {
  type ComponentProps,
  type ReactNode,
  StrictMode,
  useMemo,
  useState,
} from "react";
import { createRoot } from "react-dom/client";
import {
  CodeDiffBlock,
  LazyMultiFileDiff,
  PatchView,
  PIERRE_HIGHLIGHTER,
  PIERRE_THEME_TYPE,
  useSyntaxTheme,
} from "../../src/index.ts";

const LONG =
  "https://registry.example/v2/api/manifests/sha256:0123456789abcdef0123456789abcdef0123456789abcdef";
const config = (version: string, image: string, extra: string[]) =>
  [
    "{",
    `  "version": "${version}",`,
    `  "image": "${image}",`,
    '  "region": "eu-west",',
    '  "strategy": {',
    '    "kind": "rolling",',
    '    "a key with a long name, which a phone has no room for": "and a value past the edge of it"',
    "  },",
    ...extra,
    '  "approvers": ["alice", "claude-agent"]',
    "}",
  ].join("\n");
const steps = (word: string) =>
  Array.from({ length: 6 }, (_, i) => `  "${word}-${i}": ${i * 25},`);

const BEFORE = config("2.48.0", `${LONG}-before`, steps("wait"));
const AFTER = config("2.48.1", `${LONG}-after`, [
  ...steps("wait").slice(0, 3),
  ...steps("canary"),
]);
const many = (word: string) =>
  Array.from({ length: 1100 }, (_, i) => `const ${word}${i} = ${i};`).join(
    "\n",
  );

// Lines put round others, which pierre sets beside what they were: the first and the last of the new
// ones stand above and below the change they would else be the ends of (UI-610).
const BARE = [
  "export async function fetchTask(id: string) {",
  "  const response = await fetch(taskUrl(id), { headers: await authorized(), cache: cacheOf(id) });",
  "  if (!response.ok) {",
  "    throw new Error('The task could not be read: ' + response.statusText);",
  "  }",
  "  return parseTask(await response.json());",
  "}",
];
const WRAPPED = [
  BARE[0],
  "  return retryOnce(async () => {",
  ...BARE.slice(1, -1).map((line) => `  ${line}`),
  "  });",
  BARE[6],
];
const ROUND = { before: BARE.join("\n"), after: WRAPPED.join("\n") };
const ROUND_PATCH = [
  "diff --git a/src/fetch-task.ts b/src/fetch-task.ts",
  "--- a/src/fetch-task.ts",
  "+++ b/src/fetch-task.ts",
  `@@ -1,${BARE.length} +1,${WRAPPED.length} @@`,
  ` ${BARE[0]}`,
  ...BARE.slice(1, -1).map((line) => `-${line}`),
  ...WRAPPED.slice(1, -1).map((line) => `+${line}`),
  ` ${BARE[6]}`,
  "",
].join("\n");

const hunk = (from: number, word: string) =>
  [
    `@@ -${from},4 +${from},4 @@`,
    ` const kept = "${LONG}";`,
    `-const ${word} = "the old value, long enough that a phone wraps it onto another row";`,
    `+const ${word} = "the new value, long enough that a phone wraps it onto another row or two";`,
    " function here() {",
    " \treturn 1;",
  ].join("\n");
const PATCH = [
  "diff --git a/src/a.ts b/src/a.ts",
  "--- a/src/a.ts",
  "+++ b/src/a.ts",
  hunk(1, "first"),
  hunk(120, "second"),
  "diff --git a/src/b.ts b/src/b.ts",
  "--- a/src/b.ts",
  "+++ b/src/b.ts",
  hunk(9, "third"),
  "",
].join("\n");

function Lazy({
  before = `${BEFORE}\n`,
  after = `${AFTER}\n`,
  name = "deploy.json",
  ...more
}: {
  before?: string;
  after?: string;
  name?: string;
} & NonNullable<ComponentProps<typeof LazyMultiFileDiff>["options"]>) {
  const theme = useSyntaxTheme();
  // One object for good, as pierre asks of its options.
  const [given] = useState(more);
  const options = useMemo(
    () => ({
      theme,
      themeType: PIERRE_THEME_TYPE,
      preferredHighlighter: PIERRE_HIGHLIGHTER,
      ...given,
    }),
    [theme, given],
  );
  return (
    <LazyMultiFileDiff
      oldFile={{ name: "deploy.json", contents: before }}
      newFile={{ name, contents: after }}
      options={options}
    />
  );
}

const block = (before: string, after: string, filename = "deploy.json") => (
  <CodeDiffBlock filename={filename} before={before} after={after} />
);

export const CASES = {
  "a block": block(BEFORE, AFTER),
  "a block that ends in a newline": block(`${BEFORE}\n`, `${AFTER}\n`),
  "a block that is all new": block("", AFTER),
  "a block that is all gone": block(BEFORE, ""),
  "a block with CRLF lines": block(
    BEFORE.replaceAll("\n", "\r\n"),
    AFTER.replaceAll("\n", "\r\n"),
  ),
  "a patch": <PatchView filename="a.diff" text={PATCH} eager />,
  "split, scrolling": <Lazy />,
  "split, wrapped": <Lazy overflow="wrap" />,
  "split, wrapped, unnumbered": <Lazy overflow="wrap" disableLineNumbers />,
  "split, whole, no header": <Lazy disableFileHeader expandUnchanged />,
  "unified, scrolling": <Lazy diffStyle="unified" />,
  "unified, scrolling, unnumbered": (
    <Lazy diffStyle="unified" disableLineNumbers />
  ),
  "unified, wrapped": <Lazy diffStyle="unified" overflow="wrap" />,
  "a line around a change": <Lazy parseDiffOptions={{ context: 1 }} />,
  "split, wrapped, no newline at its end": (
    <Lazy before={BEFORE} after={AFTER} overflow="wrap" />
  ),
  "renamed, no newline at its end": (
    <Lazy before={BEFORE} after={AFTER} name="moved.json" />
  ),
  "a block with lines put round others": block(ROUND.before, ROUND.after),
  "a block with lines taken from round others": block(
    ROUND.after,
    ROUND.before,
  ),
  "a patch with lines put round others": (
    <PatchView filename="b.diff" text={ROUND_PATCH} eager />
  ),
  "split, scrolling, lines put round others": <Lazy {...ROUND} />,
  "split, wrapped, lines put round others": <Lazy {...ROUND} overflow="wrap" />,
  "split, wrapped, lines taken from round others": (
    <Lazy before={ROUND.after} after={ROUND.before} overflow="wrap" />
  ),
  "unified, scrolling, lines put round others": (
    <Lazy {...ROUND} diffStyle="unified" />
  ),
  "unified, wrapped, lines put round others": (
    <Lazy {...ROUND} diffStyle="unified" overflow="wrap" />
  ),
  // The last line's missing newline is said of a side that ends in the last part alone.
  "unified, no newline, lines put under the last": (
    <Lazy
      before={"const kept = 1;\nconst value = first;"}
      after={"const kept = 1;\nimport x;\nconst value = second;\nlast"}
      diffStyle="unified"
    />
  ),
  "a block of too many changes": block(many("OLD_"), many("NEW_"), "a.ts"),
} satisfies Record<string, ReactNode>;
export type Case = keyof typeof CASES;

/** Where a row of code stands, from the top of the diff and its left edge, and its text. */
export type Row = [top: number, left: number, text: string];

export interface Seen {
  /** How tall the diff was painted, each time that changed. */
  heights: number[];
  /** The rows it was first painted with, and those pierre drew. */
  first: Row[];
  last: Row[];
  /** Whether the first were what stands in for pierre's. */
  stoodIn: boolean;
}

declare global {
  interface Window {
    /** What was seen of each case, there once pierre has drawn them all in their colours. */
    diffsSeen?: Record<Case, Seen>;
  }
}

const params = new URLSearchParams(location.search);
document.documentElement.classList.toggle("dark", params.has("dark"));
const root = document.getElementById("root") as HTMLElement;
root.style.width = `${params.get("width")}px`;

const visible = (el: Element) => getComputedStyle(el).visibility !== "hidden";

function watch(diff: HTMLElement): Promise<Seen> {
  const pierreRows = () =>
    [...diff.querySelectorAll("diffs-container")]
      .filter(visible)
      .flatMap((host) => [
        ...(host.shadowRoot?.querySelectorAll<HTMLElement>("[data-line]") ??
          []),
      ]);
  const standInRows = () => [
    ...diff.querySelectorAll<HTMLElement>(".orz-code-block-diff-line"),
  ];
  const read = (rows: HTMLElement[]): Row[] => {
    const { top, left } = diff.getBoundingClientRect();
    return rows.map((row) => {
      const at = row.getBoundingClientRect();
      const text = row.textContent?.replace(/\r?\n$/, "") ?? "";
      return [at.top - top, at.left - left, text];
    });
  };
  const heights: number[] = [];
  const height = () => {
    const now = diff.getBoundingClientRect().height;
    if (now !== heights.at(-1)) heights.push(now);
  };
  // It reports after layout, so what it sees is what the frame is painted with.
  const observer = new ResizeObserver(height);
  return new Promise((resolve) => {
    let first: Row[] | undefined;
    let stoodIn = false;
    const look = () => {
      if (first === undefined) observer.observe(diff);
      const drawn = pierreRows();
      const rows = standInRows();
      if (first === undefined) {
        stoodIn = rows.length > 0;
        first = read(stoodIn ? rows : drawn);
      }
      const coloured = drawn.some((row) => row.querySelector("span[style]"));
      if (!coloured || rows.length > 0) {
        requestAnimationFrame(look);
        return;
      }
      // And whatever it settles by after that.
      setTimeout(() => {
        height();
        resolve({ heights, first: first ?? [], last: read(drawn), stoodIn });
      }, 300);
    };
    look();
  });
}

const names = Object.keys(CASES) as Case[];
createRoot(root).render(
  <StrictMode>
    {names.map((name) => (
      <div key={name} data-case={name}>
        {CASES[name]}
      </div>
    ))}
  </StrictMode>,
);
const start = () => {
  const diffs = [...root.children] as HTMLElement[];
  if (diffs.length === 0) {
    requestAnimationFrame(start);
    return;
  }
  void Promise.all(diffs.map(watch)).then((seen) => {
    window.diffsSeen = Object.fromEntries(
      names.map((name, at) => [name, seen[at]]),
    ) as Record<Case, Seen>;
  });
};
start();
