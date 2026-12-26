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
  "renamed, no newline at its end": (
    <Lazy before={BEFORE} after={AFTER} name="moved.json" />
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
