import { readPart } from "@orz/ui/names";
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CodeBlock } from "../src/code-block.tsx";

vi.mock("@pierre/diffs", () => ({ registerCustomTheme: () => {} }));
vi.mock("@pierre/diffs/react", () => ({
  CodeView: () => <div data-testid="code-view" />,
}));

// Any `size-` on the icon turns off the size Button gives an icon of its own,
// which the copies beside it take.
it("leaves Copy's icon for its button to size", async () => {
  render(<CodeBlock filename="a.ts" contents="const a = 1;" />);
  await screen.findByTestId("code-view");
  const button = screen.getByRole("button", { name: "Copy" });
  expect(readPart(button, "button")?.size).toBe("icon-sm");
  expect(button.querySelector("svg")?.getAttribute("class")).not.toMatch(
    /size-/,
  );
});
