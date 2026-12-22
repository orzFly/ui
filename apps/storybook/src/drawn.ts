import { expect, waitFor } from "storybook/test";

/**
 * Waits, in a story's play function, until pierre has drawn `count` code views or patches in it
 * and each has taken its stand-in's place, so that what reads the story next reads that alone.
 */
export async function drawn(root: ParentNode, count: number): Promise<void> {
  await waitFor(
    () =>
      expect(
        root.querySelectorAll(
          '[data-slot="code-block-view"]:has(> :only-child diffs-container)',
        ),
      ).toHaveLength(count),
    { timeout: 20_000 },
  );
}
