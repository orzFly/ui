import { render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { Popover, PopoverTrigger } from "../src/components/popover.tsx";
import { PortalContainerContext } from "../src/lib/portal-container.ts";

// In a file of its own: they stand on a document once and for all.

it("the listeners that stand on the document stand on the app's own page for a theme root of its own as well (UI-659)", () => {
  // The rule of the page's by which tailwind.css and page.css say that it is the app's.
  const sheet = document.createElement("style");
  sheet.textContent = ":root { --orz-page-hold: 1 }";
  document.head.append(sheet);
  const add = vi.spyOn(document, "addEventListener");
  const read = vi.spyOn(window, "getComputedStyle");
  const container = document.body.appendChild(document.createElement("div"));
  render(
    <PortalContainerContext value={container}>
      {["One", "Two", "Three"].map((name) => (
        <Popover key={name}>
          <PopoverTrigger>{name}</PopoverTrigger>
        </Popover>
      ))}
    </PortalContainerContext>,
  );
  const kinds = add.mock.calls.map(([kind]) => kind);
  expect(kinds).toEqual(expect.arrayContaining(["pointerup", "touchend"]));
  expect(kinds.filter((kind) => kind === "touchend")).toHaveLength(1);
  // Asked of the page once, not by each of them.
  expect(
    read.mock.calls.filter(([el]) => el === document.documentElement),
  ).toHaveLength(1);
});
