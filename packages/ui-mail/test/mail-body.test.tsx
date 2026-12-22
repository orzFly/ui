import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { prepareHtml } from "../src/html.ts";
import { HtmlBody } from "../src/mail-body.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("HtmlBody", () => {
  it("settles at one height for a message sized to its window", () => {
    let resized = () => {};
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    render(<HtmlBody srcdoc="<!doctype html><body></body>" remote={false} />);
    const frame = screen.getByTitle<HTMLIFrameElement>("Message");
    const root = frame.contentDocument?.documentElement;
    if (!root) throw new Error("the frame has no document");
    // happy-dom lays nothing out. This document follows its window, as
    // `body{min-height:100vh}` does, and runs one body margin past it; the
    // frame's min-h-24 holds a window of no height at 96px.
    Object.defineProperty(root, "scrollHeight", {
      get: () => (Number.parseFloat(frame.style.height) || 96) + 16,
    });
    fireEvent.load(frame);
    expect(frame.style.height).toBe("112px");
    for (let i = 0; i < 5; i++) {
      act(() => resized());
      expect(frame.style.height).toBe("112px");
    }
  });
});

describe("a link to a place in the message", () => {
  /** The message in its frame, each scroll to a place noted by the place's own `title`. */
  function show(html: string) {
    const { srcdoc } = prepareHtml(html, new Map());
    render(<HtmlBody srcdoc={srcdoc} remote={false} />);
    const frame = screen.getByTitle<HTMLIFrameElement>("Message");
    const doc = frame.contentDocument;
    if (!doc) throw new Error("the frame has no document");
    // happy-dom reads no srcdoc.
    doc.documentElement.innerHTML = srcdoc;
    fireEvent.load(frame);
    const scrolled: string[] = [];
    for (const el of doc.querySelectorAll<HTMLElement>("body, body *")) {
      el.scrollIntoView = () => void scrolled.push(el.title || el.localName);
    }
    const link = doc.querySelector("a, area");
    if (!link) throw new Error("the message has no link");
    return { doc, link, scrolled };
  }

  it.each([
    ["an id", "#here", '<h2 id="here" title="place">x</h2>'],
    ["an anchor's name", "#here", '<a name="here" title="place"></a>'],
    [
      "an id before a name",
      "#here",
      '<a name="here"></a><p id="here" title="place">x</p>',
    ],
    ["a name in full", "#目录", '<a name="目录" title="place">x</a>'],
    [
      "an encoded name",
      "#%E7%9B%AE%E5%BD%95",
      '<a name="目录" title="place">x</a>',
    ],
    ["no encoding at all", "#100%", '<p id="100%" title="place">x</p>'],
    ["a place called top", "#top", '<p id="top" title="place">x</p>'],
  ])("scrolls to %s, and takes the focus along", (_, href, place) => {
    const { doc, link, scrolled } = show(`<a href="${href}">go</a>${place}`);
    // Not followed: the frame would scroll by itself, and the page's history grow.
    expect(fireEvent.click(link)).toBe(false);
    expect(scrolled).toEqual(["place"]);
    expect((doc.activeElement as HTMLElement).title).toBe("place");
  });

  it.each(["#", "#top", "#TOP"])(
    "goes to the top of the message for %s",
    (href) => {
      const { link, scrolled } = show(`<a href="${href}">go</a>`);
      expect(fireEvent.click(link)).toBe(false);
      expect(scrolled).toEqual(["body"]);
    },
  );

  it("stays where it is when there is no such place", () => {
    const { doc, link, scrolled } = show('<a href="#gone">go</a><p id="here">');
    (link as HTMLElement).focus();
    expect(fireEvent.click(link)).toBe(false);
    expect(scrolled).toEqual([]);
    expect(doc.activeElement).toBe(link);
  });

  it("leaves a place that takes the focus itself in the Tab order", () => {
    const { doc, link } = show(
      '<a href="#here">go</a><a name="here" href="https://example.com/">x</a>',
    );
    fireEvent.click(link);
    const place = doc.querySelector("a[name]");
    expect(doc.activeElement).toBe(place);
    expect(place?.hasAttribute("tabindex")).toBe(false);
  });

  it("goes there from inside the link, and however it was clicked", () => {
    const { doc, link, scrolled } = show(
      '<a href="#here"><b>go</b></a><p id="here" title="place">x</p>',
    );
    const inside = doc.querySelector("b");
    if (!inside) throw new Error("the link is empty");
    expect(fireEvent.click(inside, { ctrlKey: true })).toBe(false);
    const auxclick = (button: number) =>
      link.dispatchEvent(
        new MouseEvent("auxclick", { bubbles: true, cancelable: true, button }),
      );
    expect(auxclick(1)).toBe(false);
    expect(scrolled).toEqual(["place", "place"]);
    // The context menu's.
    expect(auxclick(2)).toBe(true);
    expect(scrolled).toHaveLength(2);
  });

  it("leaves every other link alone", () => {
    const { link, scrolled } = show(
      '<a href="https://example.com/#here">x</a><p id="here">',
    );
    let followed: boolean | undefined;
    // happy-dom would go there.
    link.ownerDocument.defaultView?.addEventListener("click", (event) => {
      followed = !event.defaultPrevented;
      event.preventDefault();
    });
    fireEvent.click(link);
    expect(followed).toBe(true);
    expect(scrolled).toEqual([]);
  });
});
