// @vitest-environment happy-dom
import type { ComponentType } from "react";
import { act } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

/**
 * The Surfaces page loaded afresh, so its examples' fixtures make their URLs as this side of the
 * page would, with the renderers its blocks draw fetched.
 */
async function surfaces(): Promise<ComponentType> {
  vi.resetModules();
  const { default: Page } = await import(
    "../src/content/guidelines/foundations/surfaces.mdx"
  );
  const { mdxComponents } = await import("../src/mdx.tsx");
  const { ATTACHMENT_RENDERERS } = await import("@orz/fixtures/renderers.ts");
  const { preloadRenderers } = await import("@orz/ui-content");
  await preloadRenderers(ATTACHMENT_RENDERERS);
  return () => <Page components={mdxComponents} />;
}

/** The page as the server writes it: it has no document, and so no blob: URL to write. */
async function serverHtml(): Promise<string> {
  vi.stubGlobal("document", undefined);
  const Server = await surfaces();
  const html = renderToString(<Server />);
  vi.unstubAllGlobals();
  return html;
}

const roots: Root[] = [];

afterEach(() => {
  act(() => {
    for (const root of roots.splice(0)) root.unmount();
  });
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("the Surfaces page", () => {
  it("hydrates as prerendered", async () => {
    const html = await serverHtml();
    // The list of files on the ground, its rows' links and their downloads.
    expect(html).toContain(">Retry a fetch that times out<");
    expect(html).toContain('download="paper.pdf"');

    const Client = await surfaces();
    const host = document.createElement("div");
    host.innerHTML = html;
    document.body.append(host);
    const errors: unknown[] = [];
    vi.spyOn(console, "error").mockImplementation((...args) => {
      errors.push(args.map(String).join(" "));
    });
    await act(async () => {
      roots.push(
        hydrateRoot(host, <Client />, {
          onRecoverableError: (error) => errors.push(String(error)),
        }),
      );
    });
    expect(errors).toEqual([]);
  });
});
