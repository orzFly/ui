import { act, fireEvent, render, screen } from "@testing-library/react";
import {
  type ComponentType,
  Component as ReactComponent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useState,
} from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { drawn, partCascaded } from "../../ui/test/part-css.ts";
import {
  Content,
  type ContentDisplay,
  ContentLoading,
  type ContentRenderer,
  type ContentRendererProps,
  ContentRenderers,
  type ContentSource,
  preloadRenderers,
  useContentDepth,
  useContentDisplay,
  useContentMaxDepth,
  useSourceText,
} from "../src/index.ts";
import { readPart } from "../src/names.ts";

const inline = (text: string, lang?: string): ContentSource => ({
  kind: "inline",
  text,
  lang,
});

function toy(
  name: string,
  accepts: ContentRenderer["accepts"],
  extra: {
    display?: ContentDisplay;
    Component?: ComponentType<ContentRendererProps>;
  } = {},
): ContentRenderer {
  return {
    name,
    accepts,
    Component: ({ source, className }) => (
      <span data-renderer={name} className={className}>
        {source.kind === "inline" ? source.text : source.name}
      </span>
    ),
    ...extra,
  };
}

const anyInline = toy("any", (source) => source.kind === "inline");
const shout = toy(
  "shout",
  (source) => source.kind === "inline" && source.lang === "shout",
);

describe("dispatch", () => {
  it("draws with the first renderer that accepts", () => {
    const { container } = render(
      <ContentRenderers renderers={[shout, anyInline]}>
        <Content source={inline("hi", "shout")} placement="document" />
        <Content source={inline("lo")} placement="document" />
      </ContentRenderers>,
    );
    const drawn = [...container.querySelectorAll("[data-renderer]")].map((el) =>
      el.getAttribute("data-renderer"),
    );
    expect(drawn).toEqual(["shout", "any"]);
  });

  it("puts a nested provider's renderers in front of the outer ones", () => {
    const local = toy("local", () => true);
    const { container } = render(
      <ContentRenderers renderers={[anyInline]}>
        <ContentRenderers renderers={[local]}>
          <Content source={inline("x")} placement="document" />
        </ContentRenderers>
      </ContentRenderers>,
    );
    expect(
      container.querySelector("[data-renderer]")?.getAttribute("data-renderer"),
    ).toBe("local");
  });

  it("draws again only a source that says something else", () => {
    const drawn: ContentSource[] = [];
    const counting = toy("counting", () => true, {
      Component: ({ source }) => {
        drawn.push(source);
        return null;
      },
    });
    const renderers = [counting];
    const page = (source: ContentSource) => (
      <ContentRenderers renderers={renderers}>
        <Content source={source} placement="document" />
      </ContentRenderers>
    );
    const load = () => Promise.resolve("a");
    const file = (name: string, from = load): ContentSource => ({
      kind: "file",
      name,
      load: from,
    });
    const { rerender } = render(page(inline("a", "ts")));
    rerender(page(inline("a", "ts")));
    expect(drawn).toHaveLength(1);
    rerender(page(inline("a", "tsx")));
    expect(drawn).toHaveLength(2);
    // A field one of them lacks, on either side.
    rerender(page({ kind: "inline", text: "a", lang: "tsx", title: "a.tsx" }));
    rerender(page(inline("a", "tsx")));
    expect(drawn).toHaveLength(4);
    rerender(page(file("a.txt")));
    rerender(page(file("a.txt")));
    expect(drawn).toHaveLength(5);
    // Another way to the text may be to another text.
    const other = () => Promise.resolve("b");
    rerender(page(file("a.txt", other)));
    expect(drawn.at(-1)).toMatchObject({ load: other });
  });

  it("falls back to <pre><code> for inline text with nothing registered", () => {
    const { container } = render(
      <Content source={inline("let a = 1;", "ts")} placement="document" />,
    );
    const code = container.querySelector("pre > code");
    expect(code?.textContent).toBe("let a = 1;");
    expect(code?.className).toBe("language-ts");
  });

  it("falls back to a download link for a file, or its name without a url", () => {
    const { container } = render(
      <>
        <Content
          source={{ kind: "file", name: "a.zip", url: "/files/a.zip" }}
          placement="viewer"
        />
        <Content source={{ kind: "file", name: "b.zip" }} placement="viewer" />
      </>,
    );
    const link = container.querySelector("a");
    expect(link?.getAttribute("href")).toBe("/files/a.zip");
    expect(link?.textContent).toBe("a.zip");
    expect(container.querySelector("span")?.textContent).toBe("b.zip");
  });

  it("passes className to the renderer and to the fallback", () => {
    const { container } = render(
      <ContentRenderers renderers={[anyInline]}>
        <Content source={inline("x")} placement="document" className="mark" />
        <Content
          source={{ kind: "file", name: "f.bin", url: "/f" }}
          placement="document"
          className="mark"
        />
      </ContentRenderers>,
    );
    expect(container.querySelector("[data-renderer].mark")).not.toBeNull();
    expect(container.querySelector("a.mark")).not.toBeNull();
  });
});

describe("Next", () => {
  it("continues the walk with the renderers after this one", () => {
    const frame = toy("frame", () => true, {
      Component: ({ Next, ...props }) => (
        <div data-frame="">
          <Next {...props} />
        </div>
      ),
    });
    const { container } = render(
      <ContentRenderers renderers={[frame, anyInline]}>
        <Content source={inline("inside")} placement="document" />
      </ContentRenderers>,
    );
    expect(
      container.querySelector("[data-frame] > [data-renderer='any']")
        ?.textContent,
    ).toBe("inside");
  });

  it("ends at the fallback, inline and file alike", () => {
    const frame = toy("frame", () => true, {
      Component: ({ Next, ...props }) => (
        <div data-frame="">
          <Next {...props} />
        </div>
      ),
    });
    const { container } = render(
      <ContentRenderers renderers={[frame]}>
        <Content source={inline("raw")} placement="document" />
        <Content
          source={{ kind: "file", name: "x.bin", url: "/x" }}
          placement="document"
        />
      </ContentRenderers>,
    );
    expect(
      container.querySelector("[data-frame] > pre > code")?.textContent,
    ).toBe("raw");
    expect(container.querySelector("[data-frame] > a")?.textContent).toBe(
      "x.bin",
    );
  });
});

describe("useContentDisplay", () => {
  function Probe({ source }: { source: ContentSource }) {
    return <output>{String(useContentDisplay(source, "document"))}</output>;
  }

  it("reports the accepting renderer's display, block by default, or null", () => {
    const image = toy("image", (source) => source.kind === "file", {
      display: "inline",
    });
    render(
      <ContentRenderers renderers={[shout, image]}>
        <Probe source={inline("a", "shout")} />
        <Probe source={{ kind: "file", name: "a.png" }} />
        <Probe source={inline("b")} />
      </ContentRenderers>,
    );
    expect(screen.getAllByRole("status").map((el) => el.textContent)).toEqual([
      "block",
      "inline",
      "null",
    ]);
  });
});

describe("depth", () => {
  function Depth() {
    return <output>{useContentDepth()}</output>;
  }
  const nest: ContentRenderer = {
    name: "nest",
    accepts: (source) => source.kind === "file",
    Component: ({ source }) => (
      <div data-name={source.kind === "file" ? source.name : ""}>
        <Depth />
        {source.kind === "file" && source.name === "outer" ? (
          <>
            <Content
              source={{ kind: "file", name: "inner" }}
              placement="document"
            />
            <Content source={inline("fence")} placement="document" />
          </>
        ) : null}
      </div>
    ),
  };
  const passthrough: ContentRenderer = {
    name: "frame",
    accepts: (source) => source.kind === "file",
    Component: ({ Next, ...props }) => <Next {...props} />,
  };
  const inlineDepth: ContentRenderer = {
    name: "inline-depth",
    accepts: (source) => source.kind === "inline",
    Component: () => (
      <span data-inline="">
        <Depth />
      </span>
    ),
  };

  it("rises only under file sources, once per <Content>", () => {
    const { container } = render(
      <ContentRenderers renderers={[passthrough, nest, inlineDepth]}>
        <Depth />
        <Content
          source={{ kind: "file", name: "outer" }}
          placement="document"
        />
      </ContentRenderers>,
    );
    const depthOf = (selector: string) =>
      container.querySelector(`${selector} > output`)?.textContent;
    expect(container.querySelector("output")?.textContent).toBe("0");
    expect(depthOf("[data-name='outer']")).toBe("1");
    expect(depthOf("[data-name='inner']")).toBe("2");
    expect(depthOf("[data-inline]")).toBe("1");
  });

  it("does not rise under a file only the fallback draws", () => {
    const fileFallback: ContentRenderer = {
      name: "fallback-probe",
      accepts: () => false,
      Component: () => null,
    };
    function Wrap() {
      return (
        <>
          <Content source={{ kind: "file", name: "x" }} placement="document" />
          <Depth />
        </>
      );
    }
    render(
      <ContentRenderers renderers={[fileFallback]}>
        <Wrap />
      </ContentRenderers>,
    );
    expect(screen.getByRole("status").textContent).toBe("0");
  });

  it("carries maxDepth for renderers to read, inner provider first", () => {
    function Max() {
      return <output>{String(useContentMaxDepth())}</output>;
    }
    render(
      <>
        <Max />
        <ContentRenderers renderers={[]} maxDepth={3}>
          <Max />
          <ContentRenderers renderers={[]}>
            <Max />
          </ContentRenderers>
          <ContentRenderers renderers={[]} maxDepth={5}>
            <Max />
          </ContentRenderers>
        </ContentRenderers>
      </>,
    );
    expect(screen.getAllByRole("status").map((el) => el.textContent)).toEqual([
      "undefined",
      "3",
      "3",
      "5",
    ]);
  });
});

describe("identity", () => {
  it("keeps a renderer's DOM across re-renders with the same renderers", () => {
    const frame: ContentRenderer = {
      name: "frame",
      accepts: () => true,
      Component: ({ Next, ...props }) => (
        <div data-frame="">
          <Next {...props} />
        </div>
      ),
    };
    const renderers = [frame, anyInline];
    const tree = (label: string) => (
      <ContentRenderers renderers={renderers}>
        <p>{label}</p>
        <Content source={inline("stable")} placement="document" />
      </ContentRenderers>
    );
    const { container, rerender } = render(tree("one"));
    const before = container.querySelector("[data-renderer]")?.firstChild;
    rerender(tree("two"));
    const after = container.querySelector("[data-renderer]")?.firstChild;
    expect(after).toBeDefined();
    expect(after).toBe(before);
  });
});

describe("useSourceText", () => {
  type Result = ReturnType<typeof useSourceText>;
  let latest: Result | undefined;
  function Text({ source }: { source: ContentSource }) {
    latest = useSourceText(source);
    return null;
  }

  function deferred() {
    let resolve!: (text: string) => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<string>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  }

  afterEach(() => {
    latest = undefined;
    vi.unstubAllGlobals();
  });

  it("returns inline text at once", () => {
    render(<Text source={inline("now")} />);
    expect(latest?.status).toBe("ready");
    expect(latest?.text).toBe("now");
  });

  it("returns a file's own text at once, on a server too, and asks for nothing", () => {
    const load = vi.fn(async () => "loaded");
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    const known: ContentSource = {
      kind: "file",
      name: "a.md",
      url: "/a.md",
      load,
      text: "known",
    };
    renderToString(<Text source={known} />);
    expect(latest).toMatchObject({ status: "ready", text: "known" });
    const { rerender } = render(<Text source={known} />);
    expect(latest).toMatchObject({ status: "ready", text: "known" });
    rerender(<Text source={{ ...known, text: "" }} />);
    expect(latest).toMatchObject({ status: "ready", text: "" });
    // Still being looked up, the file is not read, whatever is known of it.
    rerender(<Text source={{ ...known, pending: true }} />);
    expect(latest?.status).toBe("loading");
    expect(load).not.toHaveBeenCalled();
    expect(fetched).not.toHaveBeenCalled();
  });

  it("uses load, and reports loading until it settles", async () => {
    const pending = deferred();
    const load = vi.fn(() => pending.promise);
    render(<Text source={{ kind: "file", name: "a.md", load }} />);
    expect(latest?.status).toBe("loading");
    await act(async () => pending.resolve("# a"));
    expect(latest?.status).toBe("ready");
    expect(latest?.text).toBe("# a");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("reports a pending file as loading and loads nothing until it is not", async () => {
    const fetch = vi.fn(async () => new Response("from url"));
    vi.stubGlobal("fetch", fetch);
    const load = vi.fn(async () => "# a");
    const source = {
      kind: "file",
      name: "a.md",
      url: "/a.md",
      load,
    } as const;
    const { rerender } = render(<Text source={{ ...source, pending: true }} />);
    await act(async () => {});
    expect(latest?.status).toBe("loading");
    expect(load).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();

    rerender(<Text source={source} />);
    await act(async () => {});
    expect(latest?.status).toBe("ready");
    expect(latest?.text).toBe("# a");
    expect(load).toHaveBeenCalledTimes(1);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("fetches url when there is no load", async () => {
    const fetch = vi.fn(async () => new Response("from url"));
    vi.stubGlobal("fetch", fetch);
    render(<Text source={{ kind: "file", name: "a.md", url: "/a.md" }} />);
    await act(async () => {});
    expect(latest?.text).toBe("from url");
    expect(fetch).toHaveBeenCalledWith(
      "/a.md",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("reports a failed fetch as an error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("", { status: 404 })),
    );
    render(<Text source={{ kind: "file", name: "a.md", url: "/a.md" }} />);
    await act(async () => {});
    expect(latest?.status).toBe("error");
    expect(latest?.error?.message).toContain("404");
  });

  it("reports a file with nothing to load as an error", async () => {
    render(<Text source={{ kind: "file", name: "a.md" }} />);
    await act(async () => {});
    expect(latest?.status).toBe("error");
  });

  it("aborts on unmount, and does not report the abort", async () => {
    const pending = deferred();
    let signal: AbortSignal | undefined;
    const load = (s: AbortSignal) => {
      signal = s;
      return pending.promise;
    };
    const { unmount } = render(
      <Text source={{ kind: "file", name: "a.md", load }} />,
    );
    unmount();
    expect(signal?.aborted).toBe(true);
    await act(async () => pending.reject(new DOMException("", "AbortError")));
  });

  it("aborts on source change and reports only the new source", async () => {
    const first = deferred();
    const second = deferred();
    let firstSignal: AbortSignal | undefined;
    const loadA = (s: AbortSignal) => {
      firstSignal = s;
      return first.promise;
    };
    const loadB = () => second.promise;
    const { rerender } = render(
      <Text source={{ kind: "file", name: "a.md", load: loadA }} />,
    );
    rerender(<Text source={{ kind: "file", name: "b.md", load: loadB }} />);
    expect(firstSignal?.aborted).toBe(true);
    await act(async () => first.resolve("stale"));
    expect(latest?.status).toBe("loading");
    await act(async () => second.resolve("fresh"));
    expect(latest?.text).toBe("fresh");
  });

  it("does not restart a url load when only the load closure is new", async () => {
    const load = vi.fn(async () => "x");
    const { rerender } = render(
      <Text source={{ kind: "file", name: "a.md", url: "/a", load }} />,
    );
    await act(async () => {});
    rerender(
      <Text
        source={{ kind: "file", name: "a.md", url: "/a", load: () => load() }}
      />,
    );
    await act(async () => {});
    expect(load).toHaveBeenCalledTimes(1);
    expect(latest?.text).toBe("x");
  });

  it("reports a load that throws before returning a promise as an error", async () => {
    const load = () => {
      throw new Error("bad address");
    };
    render(<Text source={{ kind: "file", name: "a.md", load }} />);
    await act(async () => {});
    expect(latest?.status).toBe("error");
    expect(latest?.error?.message).toBe("bad address");
  });

  it("re-runs a failed load on retry()", async () => {
    let calls = 0;
    const load = async () => {
      calls++;
      if (calls === 1) throw new Error("offline");
      return "back";
    };
    render(<Text source={{ kind: "file", name: "a.md", load }} />);
    await act(async () => {});
    expect(latest?.status).toBe("error");
    expect(latest?.error?.message).toBe("offline");
    await act(async () => latest?.retry());
    expect(latest?.status).toBe("ready");
    expect(latest?.text).toBe("back");
  });

  it("drives a renderer's Retry button", async () => {
    let fail = true;
    const load = async () => {
      if (fail) throw new Error("offline");
      return "ok";
    };
    function Retrying({ source }: { source: ContentSource }) {
      const text = useSourceText(source);
      if (text.status === "error") {
        return (
          <button type="button" onClick={text.retry}>
            Retry
          </button>
        );
      }
      return <output>{text.text ?? "…"}</output>;
    }
    render(<Retrying source={{ kind: "file", name: "a.md", load }} />);
    await act(async () => {});
    fail = false;
    await act(async () => fireEvent.click(screen.getByText("Retry")));
    expect(screen.getByRole("status").textContent).toBe("ok");
  });
});

type View = ComponentType<ContentRendererProps>;

/** A renderer whose component arrives when the test says, through `resolve` or `reject`. */
function lazyToy(
  accepts: ContentRenderer["accepts"] = () => true,
  display?: ContentDisplay,
) {
  const fetches: {
    resolve: (view: View) => void;
    reject: (error: unknown) => void;
  }[] = [];
  const loadComponent = vi.fn(
    () =>
      new Promise<View>((resolve, reject) => {
        fetches.push({ resolve, reject });
      }),
  );
  const renderer: ContentRenderer = {
    name: "lazy",
    accepts,
    display,
    loadComponent,
  };
  const latest = () => {
    const fetch = fetches.at(-1);
    if (fetch === undefined) throw new Error("nothing fetched yet");
    return fetch;
  };
  return { renderer, loadComponent, latest };
}

function LazyView({ source, className }: ContentRendererProps) {
  return (
    <span data-renderer="lazy" className={className}>
      {source.kind === "inline" ? source.text : source.name}
    </span>
  );
}

const log = (url?: string): ContentSource => ({
  kind: "file",
  name: "build.log",
  url,
});

const OFFLINE = "Failed to fetch dynamically imported module";

describe("loadComponent", () => {
  it("draws ContentLoading until the component arrives, then the component", async () => {
    const { renderer, latest } = lazyToy();
    const { container } = render(
      <ContentRenderers renderers={[renderer]}>
        <Content source={inline("hi")} placement="document" className="m" />
      </ContentRenderers>,
    );
    const loading = container.querySelector("[data-slot=content-loading]");
    expect(loading?.classList).toContain("m");
    expect(container.querySelector("[data-renderer]")).toBeNull();
    await act(async () => latest().resolve(LazyView));
    expect(container.querySelector("[data-slot=content-loading]")).toBeNull();
    const drawn = container.querySelector("[data-renderer=lazy]");
    expect(drawn?.textContent).toBe("hi");
    expect(drawn?.classList).toContain("m");
  });

  it("draws at once once the component has arrived, fetching it once", async () => {
    const { renderer, loadComponent, latest } = lazyToy();
    const tree = (
      <ContentRenderers renderers={[renderer]}>
        <Content source={inline("hi")} placement="document" />
      </ContentRenderers>
    );
    render(tree);
    await act(async () => latest().resolve(LazyView));
    const { container } = render(tree);
    expect(container.querySelector("[data-renderer=lazy]")).not.toBeNull();
    expect(container.querySelector("[data-slot=content-loading]")).toBeNull();
    expect(loadComponent).toHaveBeenCalledTimes(1);
  });

  it("settles an arrived view inside one synchronous act(), as a dialog mounts it", async () => {
    // A portal's children appear in a render its layout effect asks for, and a view's own effect
    // may update it once more.
    function MountedLate({ children }: { children: ReactNode }) {
      const [mounted, setMounted] = useState(false);
      useLayoutEffect(() => setMounted(true), []);
      return mounted ? children : null;
    }
    function Settling({ source }: ContentRendererProps) {
      const [settled, setSettled] = useState(false);
      useEffect(() => setSettled(true), []);
      return (
        <span data-renderer="lazy" data-settled={settled}>
          {source.kind === "inline" ? source.text : source.name}
        </span>
      );
    }
    const { renderer, latest } = lazyToy();
    const loaded = preloadRenderers([renderer]);
    latest().resolve(Settling);
    await loaded;
    const { container } = render(
      <ContentRenderers renderers={[renderer]}>
        <MountedLate>
          <Content source={inline("hi")} placement="document" />
        </MountedLate>
      </ContentRenderers>,
    );
    const drawn = container.querySelector("[data-renderer=lazy]");
    expect(drawn?.getAttribute("data-settled")).toBe("true");
  });

  it("draws nothing while an inline renderer waits in a document, and ContentLoading in a viewer", () => {
    const { renderer } = lazyToy(() => true, "inline");
    const { container } = render(
      <ContentRenderers renderers={[renderer]}>
        <p>
          before
          <Content source={log("/build.log")} placement="document" />
          after
        </p>
        <Content source={log("/build.log")} placement="viewer" />
      </ContentRenderers>,
    );
    expect(container.querySelector("p")?.textContent).toBe("beforeafter");
    expect(
      container.querySelectorAll("[data-slot=content-loading]"),
    ).toHaveLength(1);
  });

  it("is fetched ahead by preloadRenderers, which skips a Component and resolves on a failure", async () => {
    const good = lazyToy();
    const bad = lazyToy();
    const done = preloadRenderers([good.renderer, anyInline, bad.renderer]);
    good.latest().resolve(LazyView);
    bad.latest().reject(new Error(OFFLINE));
    await expect(done).resolves.toBeUndefined();

    const { container } = render(
      <ContentRenderers renderers={[good.renderer]}>
        <Content source={inline("ready")} placement="document" />
      </ContentRenderers>,
    );
    expect(container.querySelector("[data-renderer=lazy]")?.textContent).toBe(
      "ready",
    );
    // A failed fetch is not final: the next draw fetches again.
    render(
      <ContentRenderers renderers={[bad.renderer]}>
        <Content source={inline("again")} placement="document" />
      </ContentRenderers>,
    );
    expect(bad.loadComponent).toHaveBeenCalledTimes(2);
  });

  it("draws a centred LoadFailure over the download link in a viewer when the fetch fails", async () => {
    const { renderer, latest } = lazyToy();
    const { container } = render(
      <ContentRenderers renderers={[renderer]}>
        <Content source={log("/build.log")} placement="viewer" className="m" />
      </ContentRenderers>,
    );
    await act(async () => latest().reject(new Error(OFFLINE)));
    const root = container.firstElementChild as HTMLElement;
    expect(root.classList).toContain("m");
    expect(readPart(root, "content-failure")).toEqual({ placement: "viewer" });
    // In the middle of the pane it fills.
    expect(partCascaded(root, "height")).toBe("100%");
    expect(partCascaded(root, "align-content")).toBe(
      drawn("content-failure", "content-center", "align-content"),
    );
    const status = screen.getByRole("status");
    expect(status.textContent).toContain("Couldn't load the preview.");
    expect(status.textContent).toContain(OFFLINE);
    const link = screen.getByRole("link", { name: "build.log" });
    expect(link.getAttribute("href")).toBe("/build.log");
  });

  it("leaves the bare name out of a viewer's failure, whose title already shows it", async () => {
    const { renderer, latest } = lazyToy();
    const { container } = render(
      <ContentRenderers renderers={[renderer]}>
        <Content source={log()} placement="viewer" />
      </ContentRenderers>,
    );
    await act(async () => latest().reject(new Error(OFFLINE)));
    expect(container.textContent).not.toContain("build.log");
    expect(screen.getByRole("button", { name: "Retry" })).not.toBeNull();
  });

  it("draws a LoadFailure line over the readable text in a document", async () => {
    const { renderer, latest } = lazyToy();
    const { container } = render(
      <ContentRenderers renderers={[renderer]}>
        <Content
          source={inline("diff --git a/x b/x", "patch")}
          placement="document"
          className="m"
        />
      </ContentRenderers>,
    );
    await act(async () => latest().reject(new Error(OFFLINE)));
    const root = container.firstElementChild as HTMLElement;
    expect(root.classList).toContain("m");
    expect(screen.getByRole("status").textContent).toContain(
      "Couldn't load the preview.",
    );
    const code = root.querySelector("pre > code");
    expect(code?.textContent).toBe("diff --git a/x b/x");
    expect(code?.className).toBe("language-patch");
  });

  it("draws only the link for an inline renderer that failed in a document", async () => {
    const { renderer, latest } = lazyToy(() => true, "inline");
    const { container } = render(
      <ContentRenderers renderers={[renderer]}>
        <p>
          <Content source={log("/build.log")} placement="document" />
        </p>
      </ContentRenderers>,
    );
    await act(async () => latest().reject(new Error(OFFLINE)));
    expect(screen.queryByRole("status")).toBeNull();
    expect(container.querySelector("p > a")?.getAttribute("href")).toBe(
      "/build.log",
    );
  });

  it("takes a loadComponent that throws before returning a promise as a failed fetch", async () => {
    const renderer: ContentRenderer = {
      name: "throws",
      accepts: () => true,
      loadComponent: () => {
        throw new Error("no chunk");
      },
    };
    render(
      <ContentRenderers renderers={[renderer]}>
        <Content source={inline("x")} placement="document" />
      </ContentRenderers>,
    );
    await act(async () => {});
    // A line has no room for the reason, so it is the message's title.
    expect(screen.getByTitle("no chunk").textContent).toBe(
      "Couldn't load the preview.",
    );
  });

  it("keeps the failure up, Retry disabled, while it fetches again, then draws the component", async () => {
    const { renderer, loadComponent, latest } = lazyToy();
    const { container } = render(
      <ContentRenderers renderers={[renderer]}>
        <Content source={inline("hi")} placement="document" />
      </ContentRenderers>,
    );
    await act(async () => latest().reject(new Error(OFFLINE)));
    const retry = screen.getByRole("button", { name: "Retry" });
    await act(async () => fireEvent.click(retry));
    expect(loadComponent).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: "Retry" })).toHaveProperty(
      "disabled",
      true,
    );
    expect(screen.getByRole("status")).not.toBeNull();
    await act(async () => latest().resolve(LazyView));
    expect(screen.queryByRole("status")).toBeNull();
    expect(container.querySelector("[data-renderer=lazy]")?.textContent).toBe(
      "hi",
    );
  });

  it("shows the new reason and enables Retry again when the retry fails too", async () => {
    const { renderer, latest } = lazyToy();
    render(
      <ContentRenderers renderers={[renderer]}>
        <Content source={inline("hi")} placement="document" />
      </ContentRenderers>,
    );
    await act(async () => latest().reject(new Error(OFFLINE)));
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Retry" })),
    );
    await act(async () => latest().reject(new Error("404")));
    expect(screen.getByTitle("404")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Retry" })).toHaveProperty(
      "disabled",
      false,
    );
  });

  it("does not fetch again by itself while it draws a failure", async () => {
    const { renderer, loadComponent, latest } = lazyToy();
    const renderers = [renderer];
    const tree = (label: string) => (
      <ContentRenderers renderers={renderers}>
        <p>{label}</p>
        <Content source={inline("hi")} placement="document" />
      </ContentRenderers>
    );
    const { rerender } = render(tree("one"));
    await act(async () => latest().reject(new Error(OFFLINE)));
    rerender(tree("two"));
    await act(async () => {});
    expect(loadComponent).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).not.toBeNull();
  });

  it("lets another failure use the component a Retry elsewhere fetched", async () => {
    const { renderer, loadComponent, latest } = lazyToy();
    const { container } = render(
      <ContentRenderers renderers={[renderer]}>
        <Content source={inline("one")} placement="document" />
        <Content source={inline("two")} placement="document" />
      </ContentRenderers>,
    );
    await act(async () => latest().reject(new Error(OFFLINE)));
    const [first, second] = screen.getAllByRole("button", { name: "Retry" });
    if (first === undefined || second === undefined) throw new Error("two");
    await act(async () => fireEvent.click(first));
    await act(async () => latest().resolve(LazyView));
    expect(screen.getAllByRole("status")).toHaveLength(1);
    await act(async () => fireEvent.click(second));
    expect(loadComponent).toHaveBeenCalledTimes(2);
    expect(
      [...container.querySelectorAll("[data-renderer=lazy]")].map(
        (el) => el.textContent,
      ),
    ).toEqual(["one", "two"]);
  });

  it("leaves an error the component throws to the app's error boundary", async () => {
    class Boundary extends ReactComponent<
      { children: ReactNode },
      { error?: Error }
    > {
      state: { error?: Error } = {};
      static getDerivedStateFromError(error: Error) {
        return { error };
      }
      render() {
        return this.state.error ? (
          <output>caught {this.state.error.message}</output>
        ) : (
          this.props.children
        );
      }
    }
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const { renderer, latest } = lazyToy();
    render(
      <Boundary>
        <ContentRenderers renderers={[renderer]}>
          <Content source={inline("hi")} placement="document" />
        </ContentRenderers>
      </Boundary>,
    );
    await act(async () =>
      latest().resolve(() => {
        throw new Error("view broke");
      }),
    );
    quiet.mockRestore();
    expect(screen.getByRole("status").textContent).toBe("caught view broke");
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("remounts what it drew when another renderer takes the source", async () => {
    const a = lazyToy(
      (source) => source.kind === "inline" && source.lang === "a",
    );
    const b = lazyToy(
      (source) => source.kind === "inline" && source.lang === "b",
    );
    const done = preloadRenderers([a.renderer, b.renderer]);
    a.latest().resolve(LazyView);
    b.latest().resolve(LazyView);
    await done;
    const tree = (lang: string) => (
      <ContentRenderers renderers={[a.renderer, b.renderer]}>
        <Content source={inline("same", lang)} placement="document" />
      </ContentRenderers>
    );
    const { container, rerender } = render(tree("a"));
    const before = container.querySelector("[data-renderer=lazy]");
    rerender(tree("b"));
    const after = container.querySelector("[data-renderer=lazy]");
    expect(after).not.toBeNull();
    expect(after).not.toBe(before);
  });
});

describe("ContentLoading", () => {
  it("is three skeleton lines, hidden from assistive tech, fading in late", () => {
    const { container } = render(<ContentLoading className="marked" />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.dataset.slot).toBe("content-loading");
    expect(root.getAttribute("aria-hidden")).toBe("true");
    expect(root.classList).toContain("marked");
    // A DelayedSkeleton: the fade and its delay are its look's (@orz/ui's css/skeleton.css).
    expect(root.classList).toContain("orz-delayed-skeleton");
    expect(root.querySelectorAll("[data-slot=skeleton]")).toHaveLength(3);
  });

  it("writes no delay of its own outside a <Content>", () => {
    const { container } = render(<ContentLoading />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.animationDelay).toBe("");
  });

  describe("in one <Content>", () => {
    // The class's delay, which a ContentLoading that takes over reads from its element.
    let sheet: HTMLStyleElement;
    let now = 0;
    beforeEach(() => {
      sheet = document.createElement("style");
      sheet.textContent =
        "[data-slot=content-loading] { animation-delay: 500ms; }";
      document.head.append(sheet);
      now = 1000;
      vi.spyOn(performance, "now").mockImplementation(() => now);
    });
    afterEach(() => {
      sheet.remove();
      vi.restoreAllMocks();
    });

    function Reading({ className }: ContentRendererProps) {
      return <ContentLoading className={className} />;
    }

    it("carries on the wait when the component's own ContentLoading takes over", async () => {
      const { renderer, latest } = lazyToy();
      const { container } = render(
        <ContentRenderers renderers={[renderer]}>
          <Content source={inline("x")} placement="document" />
        </ContentRenderers>,
      );
      const waiting = container.querySelector<HTMLElement>(
        "[data-slot=content-loading]",
      );
      expect(waiting?.style.animationDelay).toBe("");
      now = 1800;
      await act(async () => latest().resolve(Reading));
      const reading = container.querySelector<HTMLElement>(
        "[data-slot=content-loading]",
      );
      expect(reading).not.toBe(waiting);
      expect(reading?.style.animationDelay).toBe("-300ms");
    });

    it("starts a new wait after something else was drawn in between", async () => {
      let show: (loading: boolean) => void = () => {};
      function Toggling({ className }: ContentRendererProps) {
        const [loading, setLoading] = useState(false);
        show = setLoading;
        return loading ? (
          <ContentLoading className={className} />
        ) : (
          <span data-renderer="lazy" />
        );
      }
      const { renderer, latest } = lazyToy();
      const { container } = render(
        <ContentRenderers renderers={[renderer]}>
          <Content source={inline("x")} placement="document" />
        </ContentRenderers>,
      );
      now = 1200;
      await act(async () => latest().resolve(Toggling));
      expect(container.querySelector("[data-renderer=lazy]")).not.toBeNull();
      now = 5000;
      await act(async () => show(true));
      const again = container.querySelector<HTMLElement>(
        "[data-slot=content-loading]",
      );
      expect(again?.style.animationDelay).toBe("");
    });
  });
});
