import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  sourceCount,
  textSteps,
  textStepsIn,
} from "../../../scripts/text-steps.ts";

const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const DIRS = [fileURLToPath(new URL("../src", import.meta.url))];

describe("the site's text sizes", () => {
  it("reads the site's sources", () => {
    expect(sourceCount(DIRS)).toBeGreaterThan(200);
  });

  // A demo or an example is an app like any other: its text takes the UI scale or the prose
  // scale, which every style redraws, never a size of Tailwind's own.
  it("sets text in the type scales only", () => {
    expect(textSteps(ROOT, DIRS)).toEqual([]);
  });

  it("knows the sizes it looks for", () => {
    expect(
      textStepsIn(
        `<h2 className="font-semibold text-lg leading-snug md:text-2xl">`,
      ),
    ).toEqual(["text-lg", "md:text-2xl"]);
    // A line height after the slash leaves the step what it was.
    expect(textStepsIn(`cn("text-sm/6", wrap ? "text-[13px]" : "")`)).toEqual([
      "text-sm",
      "text-[13px]",
    ]);
    expect(
      textStepsIn(
        `"text-ui text-ui-sm text-prose-lg text-heading-3 text-display text-data text-title text-base md:text-ui touch:text-base text-[0.85em] text-muted-foreground"`,
      ),
    ).toEqual([]);
    expect(
      textStepsIn(
        `// not text-sm\n/* nor text-lg */\n{/* nor text-xl */}\nconst a = 1; // nor text-xs\nconst url = "https://example.com"; const b = "text-xs";`,
      ),
    ).toEqual(["text-xs"]);
  });
});
