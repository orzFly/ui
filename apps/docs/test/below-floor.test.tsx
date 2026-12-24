// @vitest-environment happy-dom
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BelowFloor } from "../src/below-floor.tsx";

function rows() {
  const host = document.createElement("div");
  host.innerHTML = renderToString(<BelowFloor />);
  return [...host.querySelectorAll("tbody tr")].map((row) =>
    [...row.querySelectorAll("td")].map((cell) => cell.textContent),
  );
}

describe("the filled buttons below 4.5:1", () => {
  const table = rows();

  it("lists some, each held to the library's own 3:1", () => {
    expect(table.length).toBeGreaterThan(0);
    for (const [palette, , ratio] of table)
      expect(Number.parseFloat(ratio ?? ""), palette).toBeGreaterThanOrEqual(3);
  });

  // Every other pair is held to WCAG's own number, so the page can say these
  // are all of them.
  it("lists nothing but words on a status colour", () => {
    expect(
      table
        .map(([, on]) => on)
        .filter((on) => !["destructive", "success", "warning"].includes(on)),
    ).toEqual([]);
  });

  it("lists a dark side shown in AMOLED as its own palette", () => {
    expect(table.map(([palette, on]) => `${palette} ${on}`)).toContain(
      "Visual Studio dark · AMOLED destructive",
    );
  });
});
