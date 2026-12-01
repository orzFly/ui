// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { DemoPage } from "../src/demos/demo-page.tsx";
import { Router } from "../src/router.tsx";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let unmount = () => {};
afterEach(() => unmount());

// A trigger given a button through `asChild` (a sheet's, a menu's) carries the trigger's slot.
const CONTROLS = "button:not([role=tab]), input, [data-slot=segmented-control]";

/** The control size a part is drawn at, `control-sm` from `h-control-sm` or `size-control-sm`. */
function heightOf(el: Element): string {
  const found = el.className
    .split(/\s+/)
    .map((name) => /^(?:h|size)-(control(?:-\w+)?)$/.exec(name)?.[1])
    .filter((size) => size !== undefined);
  expect(found, el.outerHTML.slice(0, 120)).toHaveLength(1);
  return found[0] ?? "";
}

// What stands side by side on the bar is one size, so their tops and bottoms line up, whichever
// of them the window's width shows.
it("draws every control on a demo's bar at one size", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <Router initial="/demos/mail/">
        <DemoPage>
          <p>The demo</p>
        </DemoPage>
      </Router>,
    ),
  );
  unmount = () => {
    act(() => root.unmount());
    host.remove();
  };
  const bar = host
    .querySelector("[role=tablist]")
    ?.closest("[data-slot=tabs-strip]")?.parentElement;
  if (!bar) throw new Error("no bar");
  const controls = [...bar.querySelectorAll(CONTROLS)].filter(
    // A part held out of sight for the ⋯ menu's measure, or a part's own part.
    (el) => !el.closest("[inert]") && !el.parentElement?.closest(CONTROLS),
  );
  expect(controls.length).toBeGreaterThanOrEqual(3);
  expect(new Set(controls.map(heightOf))).toEqual(new Set(["control-sm"]));
});
