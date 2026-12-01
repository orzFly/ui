// @vitest-environment node
import type { ComponentProps } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
// Not `../src/index.ts`: it pulls in `@orz/ui-content`, which a node test resolves through Vite's
// `ssr` environment, where this package's config sets no `@orz/source` condition.
import {
  type ExternalLinksOptions,
  externalLinks,
  isExternalHref,
} from "../src/external-links.tsx";

function Plain({ children, ...props }: ComponentProps<"a">) {
  return <a {...props}>{children}</a>;
}

function draw(href: string, options?: ExternalLinksOptions): string {
  const Anchor = externalLinks(options).components?.a;
  if (Anchor === undefined) throw new Error("externalLinks wraps no <a>");
  return renderToString(
    <Anchor href={href} Next={Plain}>
      link
    </Anchor>,
  );
}

describe("externalLinks on a server", () => {
  it("has no page to read an origin from", () => {
    expect(globalThis.location).toBeUndefined();
  });

  it.each([
    ["https://example.com/page", true],
    ["/board", false],
    ["#top", false],
    ["notes.md", false],
    ["mailto:noreply@example.com", false],
  ])("counts %s as external: %s", (href, expected) => {
    expect(isExternalHref(href)).toBe(expected);
  });

  it("opens an absolute http(s) address in a new tab and leaves a relative one", () => {
    const external = draw("https://example.com/page");
    expect(external).toContain('target="_blank"');
    expect(external).toContain('rel="noopener noreferrer"');
    expect(draw("/board")).not.toContain("target=");
  });

  it("keeps an address on the origin it is given in this tab", () => {
    const options = { origin: "https://app.example" };
    expect(draw("https://app.example/x", options)).not.toContain("target=");
    expect(draw("https://example.com/page", options)).toContain(
      'target="_blank"',
    );
  });
});
