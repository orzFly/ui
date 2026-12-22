import { CodeDiffBlock } from "@orz/ui-code";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";

const BEFORE = `export function retry<T>(
  run: () => Promise<T>,
  attempts = 3,
): Promise<T> {
  return run().catch((error: unknown) => {
    if (attempts <= 1) throw error;
    return wait(250).then(() => retry(run, attempts - 1));
  });
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function once<T>(run: () => T): () => T {
  let done = false;
  let value: T;
  return () => (done ? value : ((done = true), (value = run())));
}`;

const ONE_LINE_EDIT = BEFORE.replace("wait(250)", "wait(500)");

const REWRITE = BEFORE.replace(
  `  return run().catch((error: unknown) => {
    if (attempts <= 1) throw error;
    return wait(250).then(() => retry(run, attempts - 1));
  });`,
  `  // 每次失败后等待时间翻倍。
  const delay = 250 * 2 ** (3 - attempts);
  return run().catch(async (error: unknown) => {
    if (attempts <= 1) throw error;
    await wait(delay);
    return retry(run, attempts - 1);
  });`,
);

const meta = {
  title: "ui-code/CodeDiffBlock",
  component: CodeDiffBlock,
  args: { filename: "retry.ts", before: BEFORE, after: ONE_LINE_EDIT },
  parameters: { guidelines: "/guidelines/patterns/code-blocks/" },
} satisfies Meta<typeof CodeDiffBlock>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

export const Rewrite: Story = {
  args: { after: REWRITE },
};

const generated = (word: string) =>
  [
    "// Written by scripts/codes.ts.",
    ...Array.from(
      { length: 1100 },
      (_, i) => `export const ${word}${i} = ${i};`,
    ),
  ].join("\n");

/** Too much changed to compare line by line: the old text stands whole above the new. */
export const TooManyChanges: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    filename: "codes.ts",
    before: generated("CODE_"),
    after: generated("STATUS_"),
  },
};

export const Identical: Story = {
  tags: ["edge", "!autodocs"],
  args: { after: BEFORE },
};

/** The line above two versions too far apart to compare: as few lines as are, in plain text. */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  // axe asks every line for its contrast, which holds the page for half a minute.
  parameters: { a11y: { test: "off" } },
  args: {
    filename: "codes.txt",
    before: "a\n".repeat(1001),
    after: "b\n".repeat(1001),
  },
  play: ({ canvasElement }) =>
    waitFor(
      () => {
        expect(
          canvasElement.querySelector('[data-slot="code-block-note"]'),
        ).not.toBeNull();
        expect(
          canvasElement.querySelector('[data-slot="code-block-plain"]'),
        ).toBeNull();
      },
      { timeout: 20_000 },
    ),
};
