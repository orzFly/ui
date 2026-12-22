import { ContentRenderers } from "@orz/ui-content";
import { AttachmentViewerProvider } from "@orz/ui-content/attachment";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MermaidBlock,
  MermaidCompare,
  MermaidImageProvider,
  type MermaidImageResolver,
  mermaidContent,
} from "../src/index.ts";
import { sel } from "../src/names.ts";
import { renderDiagram } from "../src/render.ts";

const LOGO = "https://pictures.example/logo.png";
const OTHER = "https://pictures.example/other.png";
const flow = (href: string) =>
  `flowchart LR\n  A@{ img: "${href}", label: "Logo", w: 60, h: 60 } --> B[Done]`;

// The real engine, already in, so every drawing lands in the first frame.
beforeAll(async () => {
  await renderDiagram("flowchart LR\n  a --> b", {
    fontFamily: "sans-serif",
    fontFamilyMono: "monospace",
  });
});

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
});

const proxied: MermaidImageResolver = (href) =>
  `/proxy?of=${encodeURIComponent(href)}`;
const none: MermaidImageResolver = () => null;

const hrefs = (root: ParentNode) =>
  [...root.querySelectorAll("svg image")].map((el) => el.getAttribute("href"));
const places = (root: ParentNode) =>
  root.querySelectorAll(`svg ${sel("orz-mermaid-image-place")}`).length;

describe("MermaidImageProvider", () => {
  it("leaves a diagram's images as written where there is none", () => {
    const { container } = render(<MermaidBlock source={flow(LOGO)} />);
    expect(hrefs(container)).toEqual([LOGO]);
  });

  it("has a block draw what it answers", () => {
    const { container } = render(
      <MermaidImageProvider resolve={proxied}>
        <MermaidBlock source={flow(LOGO)} />
      </MermaidImageProvider>,
    );
    expect(hrefs(container)).toEqual([proxied(LOGO)]);
  });

  it("never draws an address on the way to its answer", () => {
    const seen: (string | null)[] = [];
    const observer = new MutationObserver((records) => {
      for (const { target } of records) seen.push(...hrefs(target as Element));
    });
    observer.observe(document.body, { childList: true, subtree: true });
    const at = (resolve: MermaidImageResolver, source: string) => (
      <MermaidImageProvider resolve={resolve}>
        <MermaidBlock source={source} />
      </MermaidImageProvider>
    );
    const { rerender } = render(at(none, flow(LOGO)));
    rerender(at(none, flow(OTHER)));
    rerender(at(proxied, flow(OTHER)));
    for (const { target } of observer.takeRecords())
      seen.push(...hrefs(target as Element));
    observer.disconnect();
    expect(new Set(seen)).toEqual(new Set([proxied(OTHER)]));
  });

  it("is asked again when its function changes, and draws again only for another answer", () => {
    const at = (resolve: MermaidImageResolver) => (
      <MermaidImageProvider resolve={resolve}>
        <MermaidBlock source={flow(LOGO)} />
      </MermaidImageProvider>
    );
    const { container, rerender } = render(at(none));
    expect(hrefs(container)).toEqual([]);
    expect(places(container)).toBe(1);
    const svg = container.querySelector(`${sel("orz-mermaid-diagram")} svg`);
    rerender(at(() => null));
    expect(container.querySelector(`${sel("orz-mermaid-diagram")} svg`)).toBe(
      svg,
    );
    rerender(at(proxied));
    expect(hrefs(container)).toEqual([proxied(LOGO)]);
    expect(places(container)).toBe(0);
    rerender(at(none));
    expect(hrefs(container)).toEqual([]);
  });

  it("does not go round for a function that answers anew each time", () => {
    let asked = 0;
    const { container } = render(
      <MermaidImageProvider resolve={() => `blob:${++asked}`}>
        <MermaidBlock source={flow(LOGO)} />
      </MermaidImageProvider>,
    );
    expect(hrefs(container)).toEqual(["blob:1"]);
  });

  it("answers from the nearest one", () => {
    const { container } = render(
      <MermaidImageProvider resolve={none}>
        <MermaidBlock source={flow(OTHER)} />
        <MermaidImageProvider resolve={proxied}>
          <MermaidBlock source={flow(LOGO)} />
        </MermaidImageProvider>
      </MermaidImageProvider>,
    );
    expect(hrefs(container)).toEqual([proxied(LOGO)]);
    expect(places(container)).toBe(1);
  });

  it("has both sides of a comparison draw what it answers", () => {
    const at = (resolve: MermaidImageResolver) => (
      <MermaidImageProvider resolve={resolve}>
        <MermaidCompare before={flow(LOGO)} after={flow(OTHER)} />
      </MermaidImageProvider>
    );
    const { container, rerender } = render(at(none));
    expect(hrefs(container)).toEqual([]);
    expect(places(container)).toBe(2);
    rerender(at(proxied));
    expect(hrefs(container)).toEqual([proxied(LOGO), proxied(OTHER)]);
  });
});

describe("in the viewer", () => {
  const page = (below: ReactNode) => (
    <ContentRenderers renderers={[mermaidContent]}>
      <MermaidImageProvider resolve={none}>
        <AttachmentViewerProvider>{below}</AttachmentViewerProvider>
      </MermaidImageProvider>
    </ContentRenderers>
  );
  // A comparison's pictures open it too, all by one name.
  const open = async () => {
    fireEvent.click(
      screen.getAllByRole("button", {
        name: "Open in the viewer",
      })[0] as Element,
    );
    const dialog = await screen.findByRole("dialog");
    await waitFor(() =>
      expect(
        dialog.querySelector(`${sel("orz-mermaid-drawing")} svg`),
      ).not.toBeNull(),
    );
    return dialog;
  };

  it("asks the provider around the block it was opened from, and follows it", async () => {
    const at = (resolve: MermaidImageResolver) =>
      page(
        <MermaidImageProvider resolve={resolve}>
          <MermaidBlock source={flow(LOGO)} />
        </MermaidImageProvider>,
      );
    const { rerender } = render(at(proxied));
    const dialog = await open();
    expect(hrefs(dialog)).toEqual([proxied(LOGO)]);
    rerender(at(none));
    expect(hrefs(dialog)).toEqual([]);
    expect(places(dialog)).toBe(1);
  });

  it("draws a comparison as its page does", async () => {
    render(
      page(
        <MermaidImageProvider resolve={proxied}>
          <MermaidCompare
            before={flow(LOGO)}
            after={flow(OTHER)}
            title="a.mmd"
          />
        </MermaidImageProvider>,
      ),
    );
    const dialog = await open();
    expect(hrefs(dialog)).toEqual([proxied(LOGO), proxied(OTHER)]);
  });
});
