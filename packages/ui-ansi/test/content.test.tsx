import {
  Content,
  type ContentRenderer,
  ContentRenderers,
  type ContentSource,
  type Placement,
  preloadRenderers,
} from "@orz/ui-content";
import { attachmentCard } from "@orz/ui-content/attachment";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { partCascaded } from "../../ui/test/part-css.ts";
import { ANSI_PREVIEW_MAX_BYTES, ansiContent } from "../src/content.tsx";
import { readPart } from "../src/names.ts";
import type { AnsiViewLent } from "../src/view/ansi-view.tsx";

beforeAll(() => preloadRenderers([ansiContent]));

// The view is covered by its own suite; here only what the renderer hands it
// matters, so the stand-in prints its props.
vi.mock("../src/view/ansi-view.tsx", () => ({
  AnsiView: (props: {
    text: string;
    chrome: string;
    filename?: string;
    downloadUrl?: string;
    maxHeight?: string;
    toolbar?: (parts: ReactNode, lent: AnsiViewLent) => ReactNode;
    frame?: boolean;
    className?: string;
  }) => (
    <pre
      data-testid="ansi-view"
      data-chrome={props.chrome}
      data-filename={props.filename}
      data-download-url={props.downloadUrl}
      data-max-height={props.maxHeight}
      data-frame={String(props.frame ?? true)}
      className={props.className}
    >
      {props.text}
      {props.toolbar?.(<button type="button">part</button>, {
        copy: () => props.text,
      })}
    </pre>
  ),
}));

const inline = (text: string, lang?: string): ContentSource => ({
  kind: "inline",
  text,
  lang,
});

function file(
  name: string,
  extra: Partial<Extract<ContentSource, { kind: "file" }>> = {},
): ContentSource {
  return { kind: "file", name, url: `https://app.example/${name}`, ...extra };
}

function draw(
  source: ContentSource,
  placement: Placement = "document",
  className?: string,
) {
  return render(
    <ContentRenderers renderers={[ansiContent]}>
      <Content source={source} placement={placement} className={className} />
    </ContentRenderers>,
  );
}

describe("accepts", () => {
  it.each([
    ["a fence tagged ansi", inline("x", "ansi")],
    ["a fence tagged ANSI", inline("x", "ANSI")],
    ["an .ansi file", file("x.ansi")],
    ["an .ANSI file", file("X.ANSI")],
    [
      "a text/x-ansi file with parameters",
      file("out", { mime: "text/x-ansi; charset=utf-8" }),
    ],
  ])("takes %s", (_, source) => {
    expect(ansiContent.accepts(source, "document")).toBe(true);
    expect(ansiContent.accepts(source, "viewer")).toBe(true);
  });

  it.each([
    ["a .log file", file("build.log")],
    ["a .log file under text/plain", file("build.log", { mime: "text/plain" })],
    ["a fence tagged console", inline("x", "console")],
    ["an untagged fence", inline("x")],
  ])("refuses %s", (_, source) => {
    expect(ansiContent.accepts(source, "document")).toBe(false);
    expect(ansiContent.accepts(source, "viewer")).toBe(false);
  });

  it("is a block", () => {
    expect(ansiContent.display).toBe("block");
    expect(ansiContent.name).toBe("ansi");
  });
});

describe("loading the view", () => {
  it("draws the wait until the view arrives, when nothing fetched it ahead", async () => {
    // A copy is a renderer of its own, which nothing has fetched yet.
    const unfetched = { ...ansiContent };
    const { container } = render(
      <ContentRenderers renderers={[unfetched]}>
        <Content source={inline("x", "ansi")} placement="document" />
      </ContentRenderers>,
    );
    expect(container.querySelector("[data-slot=content-loading]")).not.toBe(
      null,
    );
    expect(await screen.findByTestId("ansi-view")).not.toBeNull();
    expect(container.querySelector("[data-slot=content-loading]")).toBeNull();
  });
});

describe("a file's source", () => {
  /** Stands in for `codeContent`: what draws the capture as written. */
  const code: ContentRenderer = {
    name: "code",
    accepts: (source) => source.kind === "file",
    Component: ({ source }) => (
      <pre data-testid="code">{source.kind === "file" ? source.name : ""}</pre>
    ),
  };

  it("is a press away in an embed card", async () => {
    render(
      <ContentRenderers renderers={[attachmentCard(), ansiContent, code]}>
        <Content
          source={file("build.ansi", {
            mime: "text/x-ansi",
            size: 5,
            load: async () => "\x1b[31mred\x1b[0m",
          })}
          placement="document"
        />
      </ContentRenderers>,
    );
    await screen.findByTestId("ansi-view");
    const header = document.querySelector(
      "[data-slot=content-header]",
    ) as HTMLElement;
    const source = within(header).getByRole("button", { name: "Source" });
    expect(source.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(source);
    expect(screen.getByTestId("code").textContent).toBe("build.ansi");
    expect(screen.queryByTestId("ansi-view")).toBeNull();
  });

  it("is not offered for a fence", () => {
    draw(inline("\x1b[31mred\x1b[0m", "ansi"));
    expect(screen.queryByRole("button", { name: "Source" })).toBeNull();
  });
});

describe("inline", () => {
  it("draws the pane in a block of its own, headed by its tag", () => {
    draw(inline("\x1b[31mred\x1b[0m\n", "ansi"), "document", "my-class");
    const view = screen.getByTestId("ansi-view");
    expect(view.dataset.chrome).toBe("pane");
    expect(view.dataset.frame).toBe("false");
    expect(view.dataset.maxHeight).toBeUndefined();
    expect(view.textContent).toContain("\x1b[31mred\x1b[0m\n");
    // The caller's class is the block's, which the view sits in.
    const frame = view.closest("[data-slot=content-frame]") as HTMLElement;
    expect(frame.className).toContain("my-class");
    const header = frame.querySelector(
      "[data-slot=content-header]",
    ) as HTMLElement;
    expect(within(header).getByText("ansi")).toBeTruthy();
    expect(within(header).getByRole("button", { name: "part" })).toBeTruthy();
    expect(within(header).getByRole("button", { name: "Copy" })).toBeTruthy();
  });

  it("is not cut in the viewer", () => {
    draw(
      inline(Array.from({ length: 40 }, () => "x").join("\n"), "ansi"),
      "viewer",
    );
    expect(screen.getByTestId("ansi-view").dataset.maxHeight).toBeUndefined();
    expect(screen.queryByRole("button", { name: /^Show all/ })).toBeNull();
  });
});

describe("file", () => {
  it("draws the wait while loading, then the view", async () => {
    let settle: (text: string) => void = () => {};
    const pending = new Promise<string>((resolve) => {
      settle = resolve;
    });
    const { container } = draw(file("build.ansi", { load: () => pending }));
    expect(screen.queryByTestId("ansi-view")).toBeNull();
    expect(
      container.querySelector("[data-slot=content-loading]"),
    ).not.toBeNull();
    await act(async () => settle("\x1b[32mok\x1b[0m\r\n"));
    const view = await screen.findByTestId("ansi-view");
    expect(view.dataset.chrome).toBe("file");
    expect(view.dataset.filename).toBe("build.ansi");
    expect(view.dataset.downloadUrl).toBe("https://app.example/build.ansi");
    expect(view.dataset.maxHeight).toBe("32rem");
    expect(view.textContent).toBe("\x1b[32mok\x1b[0m");
  });

  it("hands the view its downloadUrl to download, over its url", async () => {
    draw(
      file("build.ansi", {
        downloadUrl: "https://app.example/download/build.ansi",
        load: async () => "ok",
      }),
    );
    expect((await screen.findByTestId("ansi-view")).dataset.downloadUrl).toBe(
      "https://app.example/download/build.ansi",
    );
  });

  it("drops only one final newline", async () => {
    draw(file("x.ansi", { load: async () => "a\n\n" }));
    expect((await screen.findByTestId("ansi-view")).textContent).toBe("a\n");
  });

  it("fills the pane height in the viewer", async () => {
    draw(file("x.ansi", { load: async () => "a" }), "viewer", "my-class");
    const view = await screen.findByTestId("ansi-view");
    expect(view.dataset.maxHeight).toBeUndefined();
    expect(readPart(view, "ansi-view-pane")).not.toBeNull();
    expect(partCascaded(view, "height")).toBe(
      "var(--orz-attachment-pane-height, auto)",
    );
    expect(view.className).toContain("my-class");
  });

  it("offers a retry after a failed load", async () => {
    let calls = 0;
    const load = vi.fn(async () => {
      calls += 1;
      if (calls === 1) throw new Error("offline");
      return "back";
    });
    draw(file("x.ansi", { load }));
    expect(await screen.findByText("offline")).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    });
    expect((await screen.findByTestId("ansi-view")).textContent).toBe("back");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("does not load a file declared over the cap", () => {
    const load = vi.fn(async () => "x");
    draw(file("big.ansi", { size: ANSI_PREVIEW_MAX_BYTES + 1, load }));
    expect(load).not.toHaveBeenCalled();
    expect(screen.getByText(/Too large to preview/)).toBeTruthy();
    expect(screen.queryByTestId("ansi-view")).toBeNull();
  });

  it("loads a file declared at the cap", async () => {
    draw(
      file("x.ansi", { size: ANSI_PREVIEW_MAX_BYTES, load: async () => "a" }),
    );
    expect(await screen.findByTestId("ansi-view")).toBeTruthy();
  });

  it("shows the fallback for text over the cap once loaded", async () => {
    const big = "x".repeat(ANSI_PREVIEW_MAX_BYTES + 1);
    draw(file("x.ansi", { load: async () => big }));
    expect(await screen.findByText(/Too large to preview/)).toBeTruthy();
    expect(screen.queryByTestId("ansi-view")).toBeNull();
  });
});
