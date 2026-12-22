// @vitest-environment happy-dom
import { sel } from "@orz/ui-markdown/names";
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
 * LongBlocks loaded afresh, so its fixtures make their URLs as this side of the page would, with
 * its renderers' components fetched unless `preload` is false.
 */
async function longBlocks(preload = true): Promise<ComponentType> {
  vi.resetModules();
  const { LongBlocks } = await import(
    "../src/examples/long-content/long-blocks.tsx"
  );
  if (preload) {
    const { ATTACHMENT_RENDERERS } = await import("@orz/fixtures/renderers.ts");
    const { preloadRenderers } = await import("@orz/ui-content");
    await preloadRenderers(ATTACHMENT_RENDERERS);
  }
  return LongBlocks;
}

/** The page as the server writes it: it has no document, and so no blob: URL to write. */
async function serverHtml(): Promise<string> {
  vi.stubGlobal("document", undefined);
  const Server = await longBlocks();
  const html = renderToString(<Server />);
  vi.unstubAllGlobals();
  return html;
}

const roots: Root[] = [];

afterEach(() => {
  // Unmounted, or the patch view goes on drawing into a later test's server render.
  act(() => {
    for (const root of roots.splice(0)) root.unmount();
  });
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("LongBlocks", () => {
  it("hydrates as prerendered, then links the runbook at a blob: URL", async () => {
    const html = await serverHtml();
    expect(html).toContain(">runbook.md<");
    expect(html).not.toContain('download="runbook.md"');

    const Client = await longBlocks();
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
    const link = host.querySelector('a[download="runbook.md"]');
    expect(link?.getAttribute("href")).toMatch(/^blob:/);
  });

  it("keeps the prerendered fences while their components are on their way", async () => {
    const html = await serverHtml();
    const Client = await longBlocks(false);
    const host = document.createElement("div");
    host.innerHTML = html;
    document.body.append(host);
    const served = [...host.querySelectorAll(sel("orz-markdown-fence"))].map(
      (fence) => fence.firstElementChild,
    );
    expect(served).not.toEqual([]);
    await act(async () => {
      roots.push(hydrateRoot(host, <Client />));
    });
    expect(served.map((view) => view?.isConnected)).toEqual(
      served.map(() => true),
    );
  });
});
