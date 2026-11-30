import {
  Content,
  type ContentProps,
  type ContentRenderer,
  ContentRenderers,
  type ContentSource,
  ContentTitleBar,
  ContentTitleBarOutlet,
  preloadRenderers,
  useContentTitleBarSlot,
} from "@orz/ui-content";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { jsonContent } from "../src/content.tsx";
import { tomlContent } from "../src/toml-content.tsx";
import type { JsonDocument } from "../src/types.ts";
import { yamlContent } from "../src/yaml-content.tsx";

// The view has tests of its own; here it only shows what it was handed, and
// hands a part to the bar it was given.
vi.mock("../src/json-view.tsx", () => ({
  JsonView: ({
    document,
    name,
    toolbar,
    frame,
  }: {
    document: JsonDocument;
    name?: ReactNode;
    toolbar?: (parts: ReactNode, copy: ReactNode) => ReactNode;
    frame?: boolean;
  }) => (
    <div
      data-testid="tree"
      data-frame={String(frame ?? true)}
      data-name={typeof name === "string" ? name : undefined}
    >
      {JSON.stringify(document.value)}
      {toolbar?.(
        <button type="button">part</button>,
        <button type="button">its copy</button>,
      )}
    </div>
  ),
}));

/** Whether the YAML reader's chunk arrives, fails, or is still on its way. */
const yamlChunk = vi.hoisted(() => ({
  state: "arrives" as "arrives" | "fails" | "waits",
  release: () => {},
}));

vi.mock("../src/load-yaml.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/load-yaml.ts")>();
  return {
    loadYamlReader: () => {
      if (yamlChunk.state === "fails") {
        return Promise.reject(
          new Error("Failed to fetch dynamically imported module"),
        );
      }
      if (yamlChunk.state === "waits") {
        return new Promise((resolve) => {
          yamlChunk.release = () => resolve(actual.loadYamlReader());
        });
      }
      return actual.loadYamlReader();
    },
  };
});

beforeAll(() => preloadRenderers([jsonContent, yamlContent, tomlContent]));

afterEach(() => {
  yamlChunk.state = "arrives";
});

/** What the renderers after this one draw: the text, as a code renderer would. */
const codeContent: ContentRenderer = {
  name: "code",
  accepts: () => true,
  Component: ({ source, className }: ContentProps) => (
    <pre data-testid="code" className={className}>
      {source.kind === "file" ? source.name : ""}
    </pre>
  ),
};

const file = (
  name: string,
  text: string,
  overrides: Partial<Extract<ContentSource, { kind: "file" }>> = {},
): ContentSource => ({
  kind: "file",
  name,
  load: async () => text,
  ...overrides,
});

function mount(source: ContentSource) {
  return render(
    <ContentRenderers renderers={[jsonContent, codeContent]}>
      <Content source={source} placement="viewer" />
    </ContentRenderers>,
  );
}

describe("jsonContent", () => {
  it("accepts JSON, JSONC and JSON5 by name, and JSON by type, in the viewer only", () => {
    for (const name of ["a.json", "B.JSONC", "c.json5"]) {
      expect(jsonContent.accepts(file(name, ""), "viewer")).toBe(true);
    }
    for (const mime of [
      "application/json",
      "application/ld+json; charset=utf-8",
    ]) {
      expect(jsonContent.accepts(file("payload", "", { mime }), "viewer")).toBe(
        true,
      );
    }
    expect(jsonContent.accepts(file("a.json", ""), "document")).toBe(false);
    expect(jsonContent.accepts(file("a.txt", ""), "viewer")).toBe(false);
    expect(
      jsonContent.accepts(file("a.json", "", { deleted: true }), "viewer"),
    ).toBe(false);
    expect(
      jsonContent.accepts(
        { kind: "inline", text: "{}", lang: "json" },
        "viewer",
      ),
    ).toBe(false);
  });

  it("draws the wait until the view arrives, when nothing fetched it ahead", async () => {
    // A copy is a renderer of its own, which nothing has fetched yet.
    const { container } = render(
      <ContentRenderers renderers={[{ ...jsonContent }, codeContent]}>
        <Content source={file("a.json", '{"a": 1}')} placement="viewer" />
      </ContentRenderers>,
    );
    expect(
      container.querySelector("[data-slot=content-loading]"),
    ).not.toBeNull();
    expect((await screen.findByTestId("tree")).textContent).toBe('{"a":1}');
  });

  it("draws a file that parses as a tree, in the dialect its name says", async () => {
    mount(file("config.json5", "{a: 1, // one\n}"));
    expect((await screen.findByTestId("tree")).textContent).toBe('{"a":1}');
  });

  it("shows a file that does not parse as text, under the error", async () => {
    mount(file("config.json", '{"a": 1,}'));
    expect((await screen.findByTestId("code")).textContent).toBe("config.json");
    expect(screen.getByRole("status").textContent).toBe(
      "Not valid JSON: Trailing commas are not allowed in JSON at line 1, column 8",
    );
  });
});

describe("jsonContent lent a title bar", () => {
  /** The viewer's lending, in brief: a bar's outlet, and the slot lent for `source`. */
  function lent(source: ContentSource) {
    function Surface() {
      const slot = useContentTitleBarSlot();
      return (
        <>
          <div data-testid="bar">
            <ContentTitleBarOutlet slot={slot} />
            <ContentTitleBarOutlet slot={slot} part="copy" />
          </div>
          <ContentTitleBar source={source} slot={slot}>
            <Content source={source} placement="viewer" />
          </ContentTitleBar>
        </>
      );
    }
    return render(
      <ContentRenderers renderers={[jsonContent, codeContent]}>
        <Surface />
      </ContentRenderers>,
    );
  }

  it("fills the surface edge to edge, framed by it, its parts in the surface's bar", async () => {
    lent(file("config.json", '{"a": 1}'));
    const tree = await screen.findByTestId("tree");
    expect(tree.dataset.frame).toBe("false");
    expect(tree.parentElement?.hasAttribute("data-content-flush")).toBe(true);
    expect(
      within(screen.getByTestId("bar")).getByRole("button", { name: "part" }),
    ).toBeTruthy();
    expect(within(tree).queryByRole("button")).toBeNull();
  });

  it("lends the bar the file's text to copy, in place of the view's own Copy", async () => {
    lent(file("config.json", '{"a": 1}'));
    await screen.findByTestId("tree");
    const bar = within(screen.getByTestId("bar"));
    expect(bar.getByRole("button", { name: "Copy" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "its copy" })).toBeNull();
  });

  it("names the tree after its file", async () => {
    mount(file("config.json", '{"a": 1}'));
    expect((await screen.findByTestId("tree")).dataset.name).toBe(
      "config.json",
    );
  });

  it("keeps its frame and bar where none is lent", async () => {
    mount(file("config.json", '{"a": 1}'));
    const tree = await screen.findByTestId("tree");
    expect(tree.dataset.frame).toBe("true");
    expect(tree.parentElement?.hasAttribute("data-content-flush")).toBe(false);
    expect(within(tree).queryByRole("button")).toBeNull();
  });

  it("shares the pane between the reason and the code, flush, when it does not parse", async () => {
    lent(file("config.json", '{"a": 1,}'));
    const code = await screen.findByTestId("code");
    const root = code.parentElement;
    expect(root?.hasAttribute("data-content-flush")).toBe(true);
    expect(root?.className).toContain("h-(--attachment-pane-height)");
    expect(code.className).toContain("flex-1");
    expect(code.className).toContain("[--attachment-pane-height:100cqh]");
  });

  it("draws the code under the reason as it did where none is lent", async () => {
    mount(file("config.json", '{"a": 1,}'));
    const code = await screen.findByTestId("code");
    expect(code.parentElement?.hasAttribute("data-content-flush")).toBe(false);
    expect(code.className).toBe("");
  });
});

function mountYaml(source: ContentSource) {
  return render(
    <ContentRenderers renderers={[jsonContent, yamlContent, codeContent]}>
      <Content source={source} placement="viewer" />
    </ContentRenderers>,
  );
}

describe("yamlContent", () => {
  it("accepts YAML by name and by type, in the viewer only", () => {
    for (const name of ["a.yaml", "B.YML", "ci.yml"]) {
      expect(yamlContent.accepts(file(name, ""), "viewer")).toBe(true);
    }
    for (const mime of [
      "application/yaml",
      "application/x-yaml; charset=utf-8",
      "text/yaml",
      "text/x-yaml",
    ]) {
      expect(yamlContent.accepts(file("payload", "", { mime }), "viewer")).toBe(
        true,
      );
    }
    expect(yamlContent.accepts(file("a.yaml", ""), "document")).toBe(false);
    expect(yamlContent.accepts(file("a.json", ""), "viewer")).toBe(false);
    expect(yamlContent.accepts(file("a.yamlx", ""), "viewer")).toBe(false);
    expect(
      yamlContent.accepts(file("a.yaml", "", { deleted: true }), "viewer"),
    ).toBe(false);
    expect(
      yamlContent.accepts(
        { kind: "inline", text: "a: 1", lang: "yaml" },
        "viewer",
      ),
    ).toBe(false);
  });

  it("draws a file that parses as a tree", async () => {
    mountYaml(file("ci.yml", "a: 1 # one\nb: [x, y]\n"));
    expect((await screen.findByTestId("tree")).textContent).toBe(
      '{"a":1,"b":["x","y"]}',
    );
  });

  it("shows a file that does not parse as text, under the error", async () => {
    mountYaml(file("ci.yaml", "a: 1\n b: 2\n"));
    expect((await screen.findByTestId("code")).textContent).toBe("ci.yaml");
    expect(screen.getByRole("status").textContent).toMatch(
      /^Not valid YAML: .+ at line 1, column 4$/,
    );
  });

  it("leaves a file over 2 MB to the renderers after it, without reading it", async () => {
    const load = vi.fn(async () => "a: 1\n");
    mountYaml(file("big.yaml", "", { size: 2 * 1024 * 1024 + 1, load }));
    expect((await screen.findByTestId("code")).textContent).toBe("big.yaml");
    expect(load).not.toHaveBeenCalled();
    expect(screen.queryByTestId("tree")).toBeNull();
  });

  it("leaves a file of unknown size whose text is over 2 MB to the renderers after it", async () => {
    mountYaml(file("big.yaml", `a: "${"x".repeat(2 * 1024 * 1024)}"\n`));
    expect((await screen.findByTestId("code")).textContent).toBe("big.yaml");
    expect(screen.queryByTestId("tree")).toBeNull();
  });

  it("waits for the reader as for the text", async () => {
    yamlChunk.state = "waits";
    const load = vi.fn(async () => "a: 1\n");
    const { container } = mountYaml(file("ci.yml", "", { load }));
    // The text arrives; the wait holds the place until the reader does.
    await act(async () => {});
    expect(load).toHaveBeenCalled();
    expect(
      container.querySelector("[data-slot=content-loading]"),
    ).not.toBeNull();
    expect(screen.queryByTestId("code")).toBeNull();
    yamlChunk.state = "arrives";
    yamlChunk.release();
    expect((await screen.findByTestId("tree")).textContent).toBe('{"a":1}');
  });

  it("shows the text under the reason when the reader does not load, and loads it again on Retry", async () => {
    yamlChunk.state = "fails";
    mountYaml(file("ci.yml", "a: 1\n"));
    expect((await screen.findByTestId("code")).textContent).toBe("ci.yml");
    expect(
      screen.getByText(
        "Couldn't load the YAML reader: Failed to fetch dynamically imported module",
      ),
    ).toBeTruthy();
    yamlChunk.state = "waits";
    const retry = screen.getByRole("button", { name: "Retry" });
    fireEvent.click(retry);
    // The failure stays while the retry runs, its Retry disabled.
    expect((retry as HTMLButtonElement).disabled).toBe(true);
    yamlChunk.state = "arrives";
    yamlChunk.release();
    expect((await screen.findByTestId("tree")).textContent).toBe('{"a":1}');
  });
});

function mountToml(source: ContentSource) {
  return render(
    <ContentRenderers
      renderers={[jsonContent, yamlContent, tomlContent, codeContent]}
    >
      <Content source={source} placement="viewer" />
    </ContentRenderers>,
  );
}

describe("tomlContent", () => {
  it("accepts TOML by name and by type, in the viewer only", () => {
    for (const name of [
      "a.toml",
      "B.TOML",
      "Cargo.lock",
      "cargo.lock",
      "poetry.lock",
      "uv.lock",
      "Pipfile",
      "PIPFILE",
    ]) {
      expect(tomlContent.accepts(file(name, ""), "viewer")).toBe(true);
    }
    expect(
      tomlContent.accepts(
        file("payload", "", { mime: "application/toml; charset=utf-8" }),
        "viewer",
      ),
    ).toBe(true);
    for (const name of [
      "yarn.lock",
      "Gemfile.lock",
      "a.tomlx",
      "Pipfile.lock",
    ]) {
      expect(tomlContent.accepts(file(name, ""), "viewer")).toBe(false);
    }
    expect(tomlContent.accepts(file("a.toml", ""), "document")).toBe(false);
    expect(
      tomlContent.accepts(file("a.toml", "", { deleted: true }), "viewer"),
    ).toBe(false);
    expect(
      tomlContent.accepts(
        { kind: "inline", text: "a = 1", lang: "toml" },
        "viewer",
      ),
    ).toBe(false);
  });

  it("draws a file that parses as a tree", async () => {
    mountToml(file("Cargo.toml", '[package]\nname = "x" # the crate\n'));
    expect((await screen.findByTestId("tree")).textContent).toBe(
      '{"package":{"name":"x"}}',
    );
  });

  it("shows a file that does not parse as text, under the error", async () => {
    mountToml(file("a.toml", "a = 1\na = 2\n"));
    expect((await screen.findByTestId("code")).textContent).toBe("a.toml");
    expect(screen.getByRole("status").textContent).toBe(
      "Not valid TOML: Defining a key multiple times is invalid at line 2, column 1",
    );
  });

  it("leaves a file over 8 MB to the renderers after it, without reading it", async () => {
    const load = vi.fn(async () => "a = 1\n");
    mountToml(file("big.toml", "", { size: 8 * 1024 * 1024 + 1, load }));
    expect((await screen.findByTestId("code")).textContent).toBe("big.toml");
    expect(load).not.toHaveBeenCalled();
    expect(screen.queryByTestId("tree")).toBeNull();
  });

  it("leaves a file of unknown size whose text is over 8 MB to the renderers after it", async () => {
    mountToml(file("big.toml", `a = "${"x".repeat(8 * 1024 * 1024)}"\n`));
    expect((await screen.findByTestId("code")).textContent).toBe("big.toml");
    expect(screen.queryByTestId("tree")).toBeNull();
  });
});
