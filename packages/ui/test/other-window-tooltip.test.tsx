import { act, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "../src/components/hover-card.tsx";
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

describe.each([
  { realm: false, where: "" },
  { realm: true, where: ", of its own realm" },
])(
  "what Radix hears in this window alone, in another$where (UI-607)",
  ({ realm }) => {
    if (realm) ownRealm();

    const tab = (doc: Document, to: HTMLElement) =>
      act(() => {
        fireEvent.keyDown(doc.activeElement ?? doc.body, { key: "Tab" });
        to.focus();
      });

    it("opens a tooltip for the keyboard's focus once its trigger has been pressed", async () => {
      const other = openWindow();
      renderThere(other, <Parts />);
      const plain = named(other, "Plain");
      fireEvent.pointerDown(plain, { pointerType: "mouse", button: 0 });
      act(() => plain.focus());
      fireEvent.pointerUp(plain, { pointerType: "mouse", button: 0 });
      fireEvent.click(plain);
      expect(shown(other)).toEqual([]);
      tab(other, named(other, "Other"));
      tab(other, plain);
      await waitFor(() => expect(shown(other)).toEqual(["A plain tooltip"]));
    });

    it("closes one as its window scrolls, though not as a scroller beside the trigger does", async () => {
      const other = openWindow();
      renderThere(other, <Parts />);
      tab(other, named(other, "Plain"));
      await waitFor(() => expect(shown(other)).toEqual(["A plain tooltip"]));
      act(() => {
        fireEvent.scroll(named(other, "Other"));
      });
      expect(shown(other)).toEqual(["A plain tooltip"]);
      act(() => {
        fireEvent.scroll(other);
      });
      await waitFor(() => expect(shown(other)).toEqual([]));
    });

    it("closes a hover card pressed in once the pointer leaves it, and gives this page its selection back", async () => {
      const other = openWindow();
      renderThere(
        other,
        <HoverCard openDelay={0} closeDelay={0}>
          <HoverCardTrigger href="#alice">alice</HoverCardTrigger>
          <HoverCardContent>Alice, away</HoverCardContent>
        </HoverCard>,
      );
      const card = () => {
        const el = other.querySelector<HTMLElement>(
          '[data-slot="hover-card-content"]',
        );
        return el?.getAttribute("data-state") === "open" ? el : null;
      };
      const mouse = { pointerType: "mouse", button: 0 };
      fireEvent.pointerEnter(other.querySelector("a") as Element, mouse);
      await waitFor(() => expect(card()).not.toBeNull());
      const el = card() as HTMLElement;
      fireEvent.pointerEnter(el, mouse);
      fireEvent.pointerDown(el, mouse);
      expect(document.body.style.userSelect).toBe("none");
      fireEvent.pointerUp(el, mouse);
      expect(document.body.style.userSelect).not.toBe("none");
      fireEvent.pointerLeave(el, mouse);
      await waitFor(() => expect(card()).toBeNull());
    });
  },
);

describe("a press in this window (UI-607)", () => {
  it("is heard lifting once, by the browser's own event", () => {
    const { container } = renderThere(document, <Parts />);
    let heard = 0;
    const count = () => heard++;
    document.addEventListener("pointerup", count);
    const plain = named(document, "Plain");
    fireEvent.pointerDown(plain, { pointerType: "mouse", button: 0 });
    fireEvent.pointerUp(plain, { pointerType: "mouse", button: 0 });
    document.removeEventListener("pointerup", count);
    expect(heard).toBe(1);
    container.remove();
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
