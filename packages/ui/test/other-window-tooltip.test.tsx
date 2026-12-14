import { act, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Toolbar, ToolbarButton } from "../src/components/toolbar.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../src/components/tooltip.tsx";
import {
  closeWindows,
  openWindow,
  ownRealm,
  renderThere,
} from "./other-window.tsx";

afterEach(closeWindows);

const shown = (doc: Document) =>
  [...doc.querySelectorAll('[data-slot="tooltip-content"]')]
    .filter((el) => el.getAttribute("data-state") !== "closed")
    .map((el) => el.firstChild?.textContent);

const named = (doc: Document, name: string) =>
  [...doc.querySelectorAll<HTMLElement>("button")].find(
    (el) => (el.getAttribute("aria-label") ?? el.textContent?.trim()) === name,
  ) as HTMLElement;

/** A mouse resting on `el`, then leaving it, as Radix hears them. */
const hover = (el: Element) =>
  fireEvent.pointerMove(el, { pointerType: "mouse" });
const leave = (el: Element) =>
  fireEvent.pointerLeave(el, {
    pointerType: "mouse",
    clientX: 900,
    clientY: 900,
  });

function Parts() {
  return (
    <>
      <Toolbar aria-label="Thread">
        <ToolbarButton aria-label="Archive">
          <svg aria-hidden />
        </ToolbarButton>
      </Toolbar>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button">Plain</button>
          </TooltipTrigger>
          <TooltipContent>A plain tooltip</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button">Other</button>
          </TooltipTrigger>
          <TooltipContent>Another tooltip</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </>
  );
}

describe.each([
  { realm: false, where: "" },
  { realm: true, where: ", of its own realm" },
])("tooltips in another window$where (UI-475)", ({ realm }) => {
  if (realm) ownRealm();

  it.each([
    ["a toolbar command's", "Archive", "Archive"],
    ["a Tooltip's", "Plain", "A plain tooltip"],
  ])(
    "closes %s as the pointer leaves its trigger there",
    async (_, name, text) => {
      const other = openWindow();
      renderThere(other, <Parts />);
      const trigger = named(other, name);
      act(() => {
        hover(trigger);
      });
      await waitFor(() => expect(shown(other)).toEqual([text]));

      act(() => {
        leave(trigger);
      });

      await waitFor(() => expect(shown(other)).toEqual([]));
    },
  );

  it("opens the next trigger's under the same provider once the pointer has left one", async () => {
    const other = openWindow();
    renderThere(other, <Parts />);
    const plain = named(other, "Plain");
    act(() => {
      hover(plain);
    });
    await waitFor(() => expect(shown(other)).toEqual(["A plain tooltip"]));
    act(() => {
      leave(plain);
      hover(named(other, "Other"));
    });
    await waitFor(() => expect(shown(other)).toEqual(["Another tooltip"]));
  });
});

describe("a provider whose content the pointer may reach (UI-475, UI-518)", () => {
  function Hoverable() {
    return (
      <TooltipProvider disableHoverableContent={false}>
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button">Plain</button>
          </TooltipTrigger>
          <TooltipContent>A plain tooltip</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  it("still has a tooltip in another window close as the pointer leaves its trigger", async () => {
    const other = openWindow();
    renderThere(other, <Hoverable />);
    const plain = named(other, "Plain");
    act(() => {
      hover(plain);
    });
    await waitFor(() => expect(shown(other)).toEqual(["A plain tooltip"]));
    act(() => {
      leave(plain);
    });
    await waitFor(() => expect(shown(other)).toEqual([]));
  });

  it("has one on this page wait for the pointer on its way to the content", async () => {
    const { container } = renderThere(document, <Hoverable />);
    const plain = named(document, "Plain");
    act(() => {
      hover(plain);
    });
    await waitFor(() => expect(shown(document)).toEqual(["A plain tooltip"]));
    act(() => {
      leave(plain);
    });
    // The grace area holds it open until the pointer moves outside it.
    expect(shown(document)).toEqual(["A plain tooltip"]);
    container.remove();
  });
});
