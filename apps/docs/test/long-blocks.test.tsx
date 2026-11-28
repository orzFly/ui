// @vitest-environment happy-dom
import type { ComponentType } from "react";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

/** LongBlocks loaded afresh, so its fixtures make their URLs as this side of the page would. */
async function longBlocks(): Promise<ComponentType> {
  vi.resetModules();
  const { LongBlocks } = await import(
    "../src/examples/long-content/long-blocks.tsx"
  );
  const { ATTACHMENT_RENDERERS } = await import("@orz/fixtures/renderers.ts");
  const { preloadRenderers } = await import("@orz/ui-content");
  await preloadRenderers(ATTACHMENT_RENDERERS);
  return LongBlocks;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("LongBlocks", () => {
  it("hydrates as prerendered, then links the runbook at a blob: URL", async () => {
    // The server has no document, and so no blob: URL to write.
    vi.stubGlobal("document", undefined);
    const Server = await longBlocks();
    const html = renderToString(<Server />);
    vi.unstubAllGlobals();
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
      hydrateRoot(host, <Client />, {
        onRecoverableError: (error) => errors.push(String(error)),
      });
    });
    expect(errors).toEqual([]);
    const link = host.querySelector('a[download="runbook.md"]');
    expect(link?.getAttribute("href")).toMatch(/^blob:/);
  });
});
