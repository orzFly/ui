import type { Nodes, Root } from "mdast";

/**
 * Hands each fence's info string after its tag to its `<code>` as `data-meta`. MDX drops it on
 * the way to JSX otherwise, and the page's code block reads a file name from it
 * (`title="retry.ts"`), as a fence in a document does.
 */
export function remarkFenceMeta() {
  return (tree: Root) => {
    const visit = (node: Nodes) => {
      if (node.type === "code") {
        if (node.meta) {
          node.data = {
            ...node.data,
            hProperties: { ...node.data?.hProperties, dataMeta: node.meta },
          };
        }
        return;
      }
      if ("children" in node) for (const child of node.children) visit(child);
    };
    visit(tree);
  };
}
