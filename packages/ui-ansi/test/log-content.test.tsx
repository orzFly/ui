import {
  Content,
  ContentRenderers,
  type ContentSource,
  ContentTitleBar,
  type Placement,
  preloadRenderers,
  useContentTitleBarSlot,
} from "@orz/ui-content";
import {
  attachmentCard,
  ContentCollapse,
  ContentCollapseBody,
} from "@orz/ui-content/attachment";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { ANSI_PREVIEW_MAX_BYTES, logContent } from "../src/content.tsx";

beforeAll(() => preloadRenderers([logContent]));

// The chips belong to the view's own suite; here only what the renderer hands
// the view matters, so the stand-in prints its props.
vi.mock("../src/view/ansi-view.tsx", () => ({
  AnsiView: (props: {
    text: string;
    chrome: string;
    levels?: unknown;
    filename?: string;
    downloadUrl?: string;
    maxHeight?: string;
    toolbar?: (parts: ReactNode) => ReactNode;
    frame?: boolean;
    className?: string;
  }) => (
    <pre
      data-testid="ansi-view"
      data-chrome={props.chrome}
      data-levels={String(props.levels)}
      data-filename={props.filename}
      data-max-height={props.maxHeight}
      data-frame={String(props.frame ?? true)}
      className={props.className}
    >
      {props.text}
      {props.downloadUrl !== undefined && (
        // biome-ignore lint/a11y/useAnchorContent: named by its label, so the text stays the log's
        <a href={props.downloadUrl} aria-label="Download" />
      )}
      {props.toolbar?.(<button type="button">part</button>)}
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

function draw(source: ContentSource, placement: Placement = "document") {
  return render(
    <ContentRenderers renderers={[logContent]}>
      <Content source={source} placement={placement} />
    </ContentRenderers>,
  );
}

describe("accepts", () => {
  it.each([
    ["a fence tagged log", inline("x", "log")],
    ["a fence tagged LOG", inline("x", "LOG")],
    ["a .log file", file("x.log")],
    ["a .LOG file", file("X.LOG")],
    [
      "a text/x-log file with parameters",
      file("out", { mime: "text/x-log; charset=utf-8" }),
    ],
  ])("takes %s", (_, source) => {
    expect(logContent.accepts(source, "document")).toBe(true);
    expect(logContent.accepts(source, "viewer")).toBe(true);
  });

  it.each([
    ["an .ansi file", file("x.ansi")],
    ["a fence tagged ansi", inline("x", "ansi")],
    ["an untagged fence", inline("x")],
  ])("refuses %s", (_, source) => {
    expect(logContent.accepts(source, "document")).toBe(false);
    expect(logContent.accepts(source, "viewer")).toBe(false);
  });

  it("is a block", () => {
    expect(logContent.display).toBe("block");
    expect(logContent.name).toBe("log");
  });
});

describe("loading the view", () => {
  it("draws the wait until the view arrives, when nothing fetched it ahead", async () => {
    // A copy is a renderer of its own, which nothing has fetched yet.
    const unfetched = { ...logContent };
    const { container } = render(
      <ContentRenderers renderers={[unfetched]}>
        <Content source={inline("INFO up", "log")} placement="document" />
      </ContentRenderers>,
    );
    expect(container.querySelector("[data-slot=content-loading]")).not.toBe(
      null,
    );
    expect(await screen.findByTestId("ansi-view")).not.toBeNull();
    expect(container.querySelector("[data-slot=content-loading]")).toBeNull();
  });
});

describe("inline", () => {
  it("draws the pane with levels, capped in a document", () => {
    draw(inline("INFO up", "log"));
    const view = screen.getByTestId("ansi-view");
    expect(view.dataset.chrome).toBe("pane");
    expect(view.dataset.levels).toBe("true");
    expect(view.dataset.maxHeight).toBe("32rem");
  });
});

describe("file", () => {
  it("draws the wait while loading, then the view with levels", async () => {
    let settle: (text: string) => void = () => {};
    const pending = new Promise<string>((resolve) => {
      settle = resolve;
    });
    const { container } = draw(
      file("server.log", { load: () => pending }),
      "viewer",
    );
    expect(screen.queryByTestId("ansi-view")).toBeNull();
    expect(
      container.querySelector("[data-slot=content-loading]"),
    ).not.toBeNull();
    await act(async () => settle("ERROR down\n"));
    const view = await screen.findByTestId("ansi-view");
    expect(view.dataset.chrome).toBe("file");
    expect(view.dataset.levels).toBe("true");
    expect(view.dataset.filename).toBe("server.log");
    expect(view.className).toContain("h-(--attachment-pane-height)");
    expect(view.textContent).toBe("ERROR down");
  });

  it("does not load a file declared over the cap", () => {
    const load = vi.fn(async () => "x");
    draw(file("big.log", { size: ANSI_PREVIEW_MAX_BYTES + 1, load }));
    expect(load).not.toHaveBeenCalled();
    expect(screen.getByText(/Too large to preview/)).toBeTruthy();
    expect(screen.queryByTestId("ansi-view")).toBeNull();
  });
});

describe("a file lent a bar", () => {
  const log = () =>
    file("server.log", {
      mime: "text/plain",
      size: 11,
      load: async () => "ERROR down\n",
    });

  it("in an embed card: fills it, framed by it, its parts in the card's header, and the card's Download the only one", async () => {
    render(
      <ContentRenderers renderers={[attachmentCard(), logContent]}>
        <Content source={log()} placement="document" />
      </ContentRenderers>,
    );
    const view = await screen.findByTestId("ansi-view");
    expect(view.dataset.frame).toBe("false");
    expect(view.parentElement?.hasAttribute("data-content-flush")).toBe(true);
    // A screen of it, for the card to measure and cut as every long block.
    expect(view.dataset.maxHeight).toBe("100vh");
    expect(screen.getAllByRole("link", { name: "Download" })).toHaveLength(1);
    const header = document.querySelector("[data-slot=content-header]");
    expect(header?.contains(screen.getByRole("button", { name: "part" }))).toBe(
      true,
    );
  });

  it("in a block's cut, takes a screen for the block to cut; shown whole, the document's cap", async () => {
    const source = log();
    function Card() {
      const slot = useContentTitleBarSlot();
      return (
        <ContentCollapse collapse>
          <ContentCollapseBody>
            <ContentTitleBar source={source} slot={slot}>
              <Content source={source} placement="document" />
            </ContentTitleBar>
          </ContentCollapseBody>
        </ContentCollapse>
      );
    }
    render(
      <ContentRenderers renderers={[logContent]}>
        <Card />
      </ContentRenderers>,
    );
    expect((await screen.findByTestId("ansi-view")).dataset.maxHeight).toBe(
      "100vh",
    );
    fireEvent.click(screen.getByRole("button", { name: /^Show all/ }));
    expect(screen.getByTestId("ansi-view").dataset.maxHeight).toBe("32rem");
  });

  it("in the viewer: its box takes the pane's height, the view all of it", async () => {
    const source = log();
    function Viewer() {
      const slot = useContentTitleBarSlot();
      return (
        <ContentTitleBar source={source} slot={slot}>
          <Content source={source} placement="viewer" />
        </ContentTitleBar>
      );
    }
    render(
      <ContentRenderers renderers={[logContent]}>
        <Viewer />
      </ContentRenderers>,
    );
    const view = await screen.findByTestId("ansi-view");
    expect(view.className).toBe("h-full");
    expect(view.parentElement?.className).toBe("h-(--attachment-pane-height)");
    expect(view.parentElement?.hasAttribute("data-content-flush")).toBe(true);
  });

  it("leaves an inline log as it was", () => {
    const source = inline("ERROR down", "log");
    function Lender() {
      const slot = useContentTitleBarSlot();
      return (
        <ContentTitleBar source={source} slot={slot}>
          <Content source={source} placement="document" />
        </ContentTitleBar>
      );
    }
    render(
      <ContentRenderers renderers={[logContent]}>
        <Lender />
      </ContentRenderers>,
    );
    const view = screen.getByTestId("ansi-view");
    expect(view.dataset.chrome).toBe("pane");
    expect(view.dataset.frame).toBe("true");
    expect(screen.queryByRole("button", { name: "part" })).toBeNull();
  });
});
