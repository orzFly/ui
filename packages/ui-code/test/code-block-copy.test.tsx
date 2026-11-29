import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CodeBlock } from "../src/code-block.tsx";

vi.mock("@pierre/diffs", () => ({ registerCustomTheme: () => {} }));
vi.mock("@pierre/diffs/react", () => ({
  CodeView: () => <div data-testid="code-view" />,
}));

// Any `size-` on the icon, a style's included, turns off the size Button
// gives an icon of its own, which the copies beside it take.
it("leaves Copy code's icon for its button to size, under every style", async () => {
  render(<CodeBlock filename="a.ts" contents="const a = 1;" />);
  await screen.findByTestId("code-view");
  const button = screen.getByRole("button", { name: "Copy code" });
  expect(button.dataset.size).toBe("icon-sm");
  expect(button.querySelector("svg")?.getAttribute("class")).not.toMatch(
    /size-/,
  );
});
