import { writeClipboard } from "@orz/ui/lib/clipboard";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { type ReactNode, StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { attachmentCard } from "../src/attachment/index.ts";
import {
  Content,
  type ContentRenderer,
  ContentRenderers,
  type ContentSource,
  ContentStatusBar,
  ContentTitleBar,
  ContentTitleBarControls,
  ContentTitleBarCopy,
  ContentTitleBarOutlet,
  useContentStatusBar,
  useContentTitleBar,
  useContentTitleBarSlot,
} from "../src/index.ts";

vi.mock("@orz/ui/lib/clipboard", () => ({ writeClipboard: vi.fn() }));

beforeEach(() => {
  vi.mocked(writeClipboard).mockReset().mockResolvedValue(true);
});

/** Puts a "tool" button in the title bar it is lent, or draws "no bar". */
const tools: ContentRenderer = {
  name: "tools",
  accepts: (source) => source.kind === "inline" || source.name.endsWith(".t"),
  Component: ({ source }) => {
    const slot = useContentTitleBar(source);
    const label = source.kind === "inline" ? source.text : source.name;
    if (slot === undefined) return <span>no bar for {label}</span>;
    return (
      <ContentTitleBarControls slot={slot}>
        <button type="button">tool {label}</button>
      </ContentTitleBarControls>
    );
  },
};

/** A document that embeds a fence of its own, as markdown does. */
const host: ContentRenderer = {
  name: "host",
  accepts: (source) => source.kind === "file" && source.name === "doc.md",
  Component: () => (
    <Content source={{ kind: "inline", text: "fence" }} placement="document" />
  ),
};

const file = (name: string): ContentSource => ({
  kind: "file",
  name,
  mime: "text/plain",
  size: 4,
});

function draw(source: ContentSource) {
  return render(
    <ContentRenderers renderers={[attachmentCard(), host, tools]}>
      <Content source={source} placement="document" />
    </ContentRenderers>,
  );
}

/** The card's header row, which holds its name. */
const header = () => {
  const row = document.querySelector("[data-slot=content-header]");
  if (!(row instanceof HTMLElement)) throw new Error("no header");
  return row;
};

describe("useContentTitleBar", () => {
  it("lends the card's title bar to the renderer drawing its file", async () => {
    draw(file("a.t"));
    const tool = await screen.findByRole("button", { name: "tool a.t" });
    expect(header().contains(tool)).toBe(true);
  });

  it("lends nothing to a source nested inside that file", () => {
    draw(file("doc.md"));
    expect(screen.getByText("no bar for fence")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /tool/ })).toBeNull();
  });

  it("is undefined with no surface around", () => {
    render(
      <ContentRenderers renderers={[tools]}>
        <Content source={{ kind: "inline", text: "x" }} placement="document" />
      </ContentRenderers>,
    );
    expect(screen.getByText("no bar for x")).toBeTruthy();
  });

  it("lends the slot to the source object it was given, not to a copy of it", () => {
    const source = file("a.t");
    const copy = file("a.t");
    function Probe({ of, label }: { of: ContentSource; label: string }) {
      const slot = useContentTitleBar(of);
      return (
        <span>
          {label}: {slot ? "slot" : "none"}
        </span>
      );
    }
    function Surface() {
      const slot = useContentTitleBarSlot();
      return (
        <ContentTitleBar source={source} slot={slot}>
          <Probe of={source} label="source" />
          <Probe of={copy} label="copy" />
        </ContentTitleBar>
      );
    }
    render(<Surface />);
    expect(screen.getByText("source: slot")).toBeTruthy();
    expect(screen.getByText("copy: none")).toBeTruthy();
  });
});

describe("useContentStatusBar", () => {
  /** Reports "status of …" in the status line it is lent, or draws "no status". */
  const status: ContentRenderer = {
    name: "status",
    accepts: (source) => source.kind === "inline" || source.name.endsWith(".s"),
    Component: ({ source }) => {
      const slot = useContentStatusBar(source);
      const label = source.kind === "inline" ? source.text : source.name;
      if (slot === undefined) return <span>no status for {label}</span>;
      return (
        <ContentTitleBarControls slot={slot}>
          <span>status of {label}</span>
        </ContentTitleBarControls>
      );
    },
  };
  /** A document that embeds a source of its own. */
  const holder: ContentRenderer = {
    name: "holder",
    accepts: (source) => source.kind === "file" && source.name === "doc.md",
    Component: () => (
      <Content source={{ kind: "inline", text: "fence" }} placement="viewer" />
    ),
  };
  function Surface({ source }: { source: ContentSource }) {
    const slot = useContentTitleBarSlot();
    return (
      <ContentRenderers renderers={[holder, status]}>
        <div data-testid="line">
          <ContentTitleBarOutlet slot={slot} />
        </div>
        <ContentStatusBar source={source} slot={slot}>
          <Content source={source} placement="viewer" />
        </ContentStatusBar>
      </ContentRenderers>
    );
  }

  it("lends the status line to the renderer drawing its source, which reports there", () => {
    render(<Surface source={file("a.s")} />);
    expect(screen.getByTestId("line").textContent).toBe("status of a.s");
  });

  it("lends nothing to a source nested inside it", () => {
    render(<Surface source={file("doc.md")} />);
    expect(screen.getByText("no status for fence")).toBeTruthy();
    expect(screen.getByTestId("line").textContent).toBe("");
  });

  it("lends nothing through the title bar's context, nor the title bar through its", () => {
    const source = file("a.s");
    function Probe() {
      const bar = useContentTitleBar(source);
      const line = useContentStatusBar(source);
      return (
        <span>
          bar: {bar ? "slot" : "none"}, line: {line ? "slot" : "none"}
        </span>
      );
    }
    function Lender() {
      const slot = useContentTitleBarSlot();
      return (
        <ContentStatusBar source={source} slot={slot}>
          <Probe />
        </ContentStatusBar>
      );
    }
    render(<Lender />);
    expect(screen.getByText("bar: none, line: slot")).toBeTruthy();
  });
});

/** Wraps its children three elements deep, as a nested renderer's are. */
function Deep({ children }: { children: ReactNode }) {
  return (
    <div>
      <div>
        <div>{children}</div>
      </div>
    </div>
  );
}

function Surface({
  first = true,
  firstText = "A",
  second = true,
  deep = false,
}: {
  first?: boolean;
  firstText?: string;
  second?: boolean;
  deep?: boolean;
}) {
  const slot = useContentTitleBarSlot();
  const later = second && (
    <ContentTitleBarControls slot={slot}>
      <span>B</span>
    </ContentTitleBarControls>
  );
  return (
    <>
      <div data-testid="bar">
        <ContentTitleBarOutlet slot={slot} />
      </div>
      {first && (
        <ContentTitleBarControls slot={slot}>
          <span>{firstText}</span>
        </ContentTitleBarControls>
      )}
      {deep ? <Deep>{later}</Deep> : later}
    </>
  );
}

const bar = () => screen.getByTestId("bar").textContent;

describe("ContentTitleBarControls", () => {
  it("lines up in the order they mounted, keeps a place on update, and leaves when unmounted", () => {
    const { rerender } = render(<Surface second={false} />);
    expect(bar()).toBe("A");
    rerender(<Surface />);
    expect(bar()).toBe("AB");
    rerender(<Surface firstText="A2" />);
    expect(bar()).toBe("A2B");
    rerender(<Surface first={false} firstText="A2" />);
    expect(bar()).toBe("B");
    rerender(<Surface firstText="A2" />);
    expect(bar()).toBe("BA2");
  });

  it("lines up those of one commit in tree order, however deep", () => {
    render(<Surface deep />);
    expect(bar()).toBe("AB");
  });

  it("keeps that order under StrictMode", () => {
    const { rerender } = render(
      <StrictMode>
        <Surface second={false} />
      </StrictMode>,
    );
    rerender(
      <StrictMode>
        <Surface />
      </StrictMode>,
    );
    expect(bar()).toBe("AB");
    rerender(
      <StrictMode>
        <Surface firstText="A2" />
      </StrictMode>,
    );
    expect(bar()).toBe("A2B");
  });

  it("draws nothing where it stands", () => {
    const { container } = render(<Surface />);
    expect(container.textContent).toBe("AB");
  });
});

function CopySurface({
  lenders,
  fallback,
}: {
  /** The text each lender lends, in the order they are drawn; `null` draws none there. */
  lenders: readonly (string | undefined | null)[];
  fallback?: string;
}) {
  const slot = useContentTitleBarSlot();
  return (
    <>
      <div data-testid="bar">
        <ContentTitleBarOutlet slot={slot} />
        <ContentTitleBarOutlet slot={slot} part="copy" fallback={fallback} />
      </div>
      {lenders.map(
        (text, i) =>
          text !== null && (
            // biome-ignore lint/suspicious/noArrayIndexKey: a lender's place is its identity here
            <ContentTitleBarCopy key={i} slot={slot} text={text} />
          ),
      )}
    </>
  );
}

const copies = () =>
  screen.getByTestId("bar").querySelectorAll("button[aria-label=Copy]");

async function copyFromBar() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
  });
}

describe("ContentTitleBarCopy", () => {
  it("draws no Copy until something is lent, then one that copies it", async () => {
    const { rerender } = render(<CopySurface lenders={[]} />);
    expect(copies()).toHaveLength(0);
    rerender(<CopySurface lenders={["const a = 1;"]} />);
    expect(copies()).toHaveLength(1);
    await copyFromBar();
    expect(writeClipboard).toHaveBeenCalledWith("const a = 1;");
  });

  it("puts nothing among the controls, and draws nothing where it stands", () => {
    render(<CopySurface lenders={["a"]} />);
    expect(screen.getByTestId("bar").textContent).toBe("");
    expect(copies()).toHaveLength(1);
  });

  it("copies the text as it is now", async () => {
    const { rerender } = render(<CopySurface lenders={["one"]} />);
    rerender(<CopySurface lenders={["two"]} />);
    expect(copies()).toHaveLength(1);
    await copyFromBar();
    expect(writeClipboard).toHaveBeenCalledWith("two");
  });

  it("draws one Copy of the last lent when two lend", async () => {
    render(<CopySurface lenders={["first", "second"]} />);
    expect(copies()).toHaveLength(1);
    await copyFromBar();
    expect(writeClipboard).toHaveBeenCalledWith("second");
  });

  it("lends nothing for undefined text, and nothing once unmounted", () => {
    const { rerender } = render(<CopySurface lenders={[undefined]} />);
    expect(copies()).toHaveLength(0);
    rerender(<CopySurface lenders={["x"]} />);
    expect(copies()).toHaveLength(1);
    rerender(<CopySurface lenders={[null]} />);
    expect(copies()).toHaveLength(0);
  });

  it("copies the fallback while nothing is lent, and never draws two", async () => {
    const { rerender } = render(
      <CopySurface lenders={[]} fallback="as written" />,
    );
    expect(copies()).toHaveLength(1);
    await copyFromBar();
    expect(writeClipboard).toHaveBeenLastCalledWith("as written");

    rerender(<CopySurface lenders={["lent"]} fallback="as written" />);
    expect(copies()).toHaveLength(1);
    await copyFromBar();
    expect(writeClipboard).toHaveBeenLastCalledWith("lent");
  });

  it("keeps its Copy under StrictMode", () => {
    render(
      <StrictMode>
        <CopySurface lenders={["a"]} />
      </StrictMode>,
    );
    expect(copies()).toHaveLength(1);
  });
});
