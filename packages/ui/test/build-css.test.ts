// @vitest-environment node
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import postcss from "postcss";
import { afterAll, describe, expect, it } from "vitest";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import {
  buildLooks,
  compileLooks,
  LAYERS,
  shippedPseudos,
} from "../scripts/build-css.ts";
import { contractData, themeTokens } from "../scripts/contract-data.ts";
import { handedDown } from "../scripts/handed-down.ts";
import type { ContractInput } from "../src/vite/contracts.ts";
import { basePseudos } from "../src/vite/pseudos.ts";
import * as gauge from "./fixtures/contract/contract.ts";

const LOOKS = join(import.meta.dirname, "fixtures/looks");
const TOKENS = new Set(themeTokens());
const UI = CONTRACTS[0] as ContractInput;

describe("a look's own tokens", async () => {
  const built = await compileLooks(LOOKS, TOKENS, LOOKS);

  it("are read from its base file, and its look reads them without a fallback", () => {
    expect(built.tokens.get("fake")).toEqual({ "--x": "3px" });
    expect(built.compiled.get("fake.css")?.css).toContain("var(--x)");
    expect(built.problems.filter((p) => p.startsWith("fake"))).toEqual([]);
  });

  it("answer no var() of another look, and nothing answers one no file declares", () => {
    expect(built.tokens.get("stray")).toEqual({});
    expect(built.problems).toEqual([
      "stray.css: var(--x) has no fallback and is neither a contract token, declared in the file, nor a registered --tw-* property",
      "stray.css: var(--y) has no fallback and is neither a contract token, declared in the file, nor a registered --tw-* property",
    ]);
  });
});

describe("the pseudo-elements a base file draws", () => {
  const base = (css: string) =>
    Object.fromEntries(basePseudos([postcss.parse(css)]));

  it("are none where a rule takes one away, as a toast's on touch are while it moves (UI-754)", () => {
    expect(base(".orz-x::before { content: none !important }")).toEqual({});
    expect(base(".orz-x::before { content: normal }")).toEqual({});
    expect(base('.orz-x::before { content: "none" }')).toEqual({
      x: { "::before": { use: "text", pointer: "any" } },
    });
  });

  it("are read from what every package ships, by part", async () => {
    const drawn = new Map(
      (
        await Promise.all(CONTRACTS.map(({ dir }) => shippedPseudos(dir)))
      ).flatMap((each) => [...each]),
    );
    const touch = { use: "hit-area", pointer: "coarse" };
    const always = { use: "hit-area", pointer: "any" };
    expect(drawn.get("button")).toEqual({ "::after": touch });
    // Both parts of a rule on two; a selector that is an `:is()` of them too.
    for (const part of ["tab-nav-link", "tab-nav-overflow-trigger"])
      expect(drawn.get(part)).toEqual({ "::after": touch });
    for (const part of ["checkbox", "checkbox-mark"])
      expect(drawn.get(part)).toEqual({ "::after": touch });
    // Larger on touch, there under a mouse as well.
    expect(drawn.get("slider-thumb")).toEqual({ "::after": always });
    expect(drawn.get("attachment-list-toggle")).toEqual({ "::before": always });
    expect(drawn.get("nav-list-group-toggle")).toEqual({
      "::after": { ...touch, when: ":not([data-icon-only])" },
    });
    expect(drawn.get("compare-swipe-grip")).toEqual({
      "::after": { ...always, when: "[data-draggable]" },
    });
    expect(drawn.get("ansi-view-gutter")).toEqual({
      "::before": { use: "text", pointer: "any" },
    });
    // Filled behind a phone's keys, so a skin that fills the sheet fills it too (UI-785).
    expect(drawn.get("sheet-content")).toEqual({
      "::after": {
        use: "ground",
        pointer: "any",
        when: '[data-over-keyboard]:not([data-state="closed"])',
      },
    });
    // Its base places the ::after its look draws a hairline on.
    expect(drawn.has("avatar")).toBe(false);
    // Every part is one its package names, so contract.json leaves none of them out.
    const parts = new Set(
      CONTRACTS.flatMap((each) => Object.keys(each.CONTRACT)),
    );
    expect([...drawn.keys()].filter((part) => !parts.has(part))).toEqual([]);
  });

  it("take the wider of two rules, and the element the pseudo-element is of", () => {
    expect(
      base(`
        @media (pointer: coarse) { .orz-dial[data-on]::after { content: "" } }
        .orz-dial::after { content: ""; }
        .orz-panel .orz-knob > span::after { content: "" }
        .orz-lamp::after { inset: 0 }
      `),
    ).toEqual({ dial: { "::after": { use: "hit-area", pointer: "any" } } });
  });

  it("are a ground where the base fills them, and a hit area where another rule has them clear", () => {
    const clear = '.orz-x::after { content: "" }';
    const filled =
      '.orz-x[data-up]::after { content: ""; background-color: var(--orz-popover, #fff) }';
    const use = (css: string) => base(css).x?.["::after"]?.use;
    expect(use(filled)).toBe("ground");
    expect(use(filled + clear)).toBe("hit-area");
    expect(use(clear + filled)).toBe("hit-area");
    // Named, and filled with nothing.
    expect(
      use('.orz-x::after { content: ""; background-color: transparent }'),
    ).toBe("hit-area");
    expect(use('.orz-x::after { content: "1"; background-color: red }')).toBe(
      "text",
    );
  });

  it("stand under their part in contract.json", () => {
    const pseudos = { "::after": { use: "hit-area", pointer: "any" } } as const;
    const { parts } = contractData(UI, {
      pseudos: new Map([["button", pseudos]]),
    });
    expect(parts.button?.pseudos).toEqual(pseudos);
    expect(parts.badge).not.toHaveProperty("pseudos");
  });
});

describe("the parts a look draws nothing on", async () => {
  const { drawn } = await compileLooks(LOOKS, TOKENS, LOOKS);

  it("are those no rule of the looks lands on, whatever their base files write", () => {
    expect([...drawn].sort()).toEqual(["fake", "stray"]);
  });

  it("are marked in contract.json, and none is where the looks were not read", () => {
    const { parts } = contractData(UI, {
      drawn: new Set(
        Object.keys(UI.CONTRACT).filter((part) => part !== "board-status"),
      ),
    });
    expect(parts["board-status"]?.undrawn).toBe(true);
    expect(parts.board).not.toHaveProperty("undrawn");
    expect(contractData(UI).parts["board-status"]).not.toHaveProperty(
      "undrawn",
    );
  });
});

describe("contract.json's looks", () => {
  it("list each look's parts, files and own tokens", () => {
    const { looks } = contractData(UI, {
      tokens: new Map([["button", { "--x": "3px" }]]),
    });
    expect(looks.button).toEqual({
      parts: ["button", "field-button"],
      files: { base: "css/button.base.css", look: "css/button.css" },
      tokens: { "--x": "3px" },
    });
    // A split button's root is its own look's, though a button in it is drawn by Button's.
    expect(looks["split-button"]?.parts).toEqual([
      "button-group",
      "split-button-action",
      "split-button-trigger",
    ]);
  });

  it("list what a surface hands down, and nothing under a look that is none", () => {
    const { looks } = contractData(UI, { handedDown: handedDown() });
    expect(looks.pane?.handsDown).toEqual([
      {
        on: [".orz-pane--variant-statusbar"],
        tokens: ["--orz-background", "--orz-color-groove"],
      },
      {
        on: [".orz-pane--variant-sidebar"],
        tokens: [
          "--orz-background",
          "--orz-accent",
          "--orz-accent-foreground",
          "--orz-color-groove",
        ],
      },
    ]);
    expect(looks.button).not.toHaveProperty("handsDown");
  });
});

describe("a sibling package's looks", () => {
  const FIXTURES = join(
    import.meta.dirname,
    "../../../.tmp/ui535-build-css-test",
  );
  afterAll(() => {
    rmSync(FIXTURES, { recursive: true, force: true });
  });

  const contracts: ContractInput[] = [
    UI,
    { package: "@orz/fake-gauge", ...gauge },
    {
      package: "@orz/fake-panel",
      CONTRACT: { panel: {} },
      LOOKS: ["panel"],
      LOOK_OF: {},
    },
  ];

  /** The fake gauge package on disk, its looks' files as `css` gives them, depending on @orz/ui alone unless `manifest` says more. */
  function gaugePackage(
    name: string,
    css: Record<string, string>,
    manifest: Record<string, unknown> = {},
  ): string {
    const dir = join(FIXTURES, name);
    rmSync(dir, { recursive: true, force: true });
    const files = {
      "package.json": JSON.stringify({
        name: "@orz/fake-gauge",
        peerDependencies: { "@orz/ui": "*", react: "*" },
        devDependencies: { "@orz/fake-panel": "*" },
        ...manifest,
      }),
      "src/css/dial.base.css": "",
      "src/css/dial.css": "",
      "src/css/gauge.base.css": "",
      "src/css/gauge.css": "",
      ...Object.fromEntries(
        Object.entries(css).map(([file, text]) => [`src/css/${file}`, text]),
      ),
    };
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, file)), { recursive: true });
      writeFileSync(
        join(dir, file),
        file.endsWith(".css") ? `${LAYERS}\n${text}` : text,
      );
    }
    return dir;
  }

  it("are written beside a contract.json of their own", async () => {
    const dir = gaugePackage("good", {
      "gauge.base.css": `@layer orz.tokens { :root, [data-orz-theme-root]:where([data-theme]) { --orz-gauge-gap: 2px; } }
        @layer orz.base { .orz-gauge { height: 1rem; } }`,
      "gauge.css": `@layer orz.default { .orz-gauge--tone-loud { padding: var(--orz-gauge-gap); color: var(--orz-primary); } }
        @layer orz.context { .orz-gauge :where(.orz-button) { margin: 0; } }`,
      "dial.css":
        "@layer orz.default { .orz-dial { --orz-background: var(--orz-card); background: var(--orz-card); } }",
    });
    await buildLooks(dir, contracts, dir);

    expect(readdirSync(join(dir, "dist/css")).sort()).toEqual([
      "all.css",
      "dial.base.css",
      "dial.css",
      "gauge.base.css",
      "gauge.css",
      "properties.css",
    ]);
    expect(readFileSync(join(dir, "dist/css/gauge.css"), "utf8")).toContain(
      ".orz-gauge--tone-loud {",
    );
    expect(readFileSync(join(dir, "dist/css/all.css"), "utf8")).toBe(
      [
        LAYERS,
        '@import "./dial.base.css";',
        '@import "./dial.css";',
        '@import "./gauge.base.css";',
        '@import "./gauge.css";',
        "",
      ].join("\n"),
    );
    const contract = JSON.parse(
      readFileSync(join(dir, "dist/contract.json"), "utf8"),
    );
    expect(contract).toMatchObject({
      version: 1,
      package: "@orz/fake-gauge",
      tokens: [],
      looks: {
        gauge: {
          parts: ["gauge", "gauge-mark"],
          tokens: { "--orz-gauge-gap": "2px" },
        },
        dial: {
          parts: ["dial"],
          tokens: {},
          handsDown: [{ on: [".orz-dial"], tokens: ["--orz-background"] }],
        },
      },
    });
    expect(Object.keys(contract.names)).toHaveLength(7);
  });

  it("name no part of a package theirs does not depend on, nor one no contract holds", async () => {
    const dir = gaugePackage("stranger", {
      "gauge.css": `@layer orz.context { .orz-panel > :is(.orz-gauge, .orz-gage) { margin: 0; } }`,
    });
    await expect(buildLooks(dir, contracts, dir)).rejects.toThrow(
      [
        "src/css/gauge.css: .orz-panel is not a part of @orz/fake-gauge or of a package it depends on (@orz/ui)",
        "src/css/gauge.css: .orz-gage is not a part of @orz/fake-gauge or of a package it depends on (@orz/ui)",
      ].join("\n"),
    );
    expect(existsSync(join(dir, "dist"))).toBe(false);
  });

  it("name no part of an optional peer, which an app may lack, unless it is @orz/ui", async () => {
    const withOptional = (name: string, ...peers: string[]) =>
      gaugePackage(
        name,
        {
          "gauge.css": `@layer orz.context { .orz-panel .orz-gauge :where(.orz-button) { margin: 0; } }`,
        },
        {
          peerDependencies: { "@orz/ui": "*", "@orz/fake-panel": "*" },
          peerDependenciesMeta: Object.fromEntries(
            peers.map((peer) => [peer, { optional: true }]),
          ),
        },
      );
    const ui = withOptional("optional-ui", "@orz/ui");
    await expect(buildLooks(ui, contracts, ui)).resolves.toContain("gauge.css");
    const both = withOptional("optional-both", "@orz/ui", "@orz/fake-panel");
    await expect(buildLooks(both, contracts, both)).rejects.toThrow(
      /^src\/css\/gauge\.css: \.orz-panel is not a part of @orz\/fake-gauge or of a package it depends on \(@orz\/ui\)$/,
    );
  });

  it("name no such part in an @scope prelude either", async () => {
    const dir = gaugePackage("scope", {
      "gauge.css": `@layer orz.context { @scope (.orz-panel) { .orz-gauge { margin: 0; } } }`,
    });
    await expect(buildLooks(dir, contracts, dir)).rejects.toThrow(
      "src/css/gauge.css: .orz-panel is not a part of @orz/fake-gauge or of a package it depends on (@orz/ui)",
    );
  });

  it("name no layer of a page's, which on someone else's is the host's", async () => {
    const dir = gaugePackage("layered", {
      "gauge.css": `@layer orz.default { .orz-gauge { margin: 0; } }\n@layer utilities { .orz-gauge b { color: red; } }`,
    });
    await expect(buildLooks(dir, contracts, dir)).rejects.toThrow(
      "src/css/gauge.css: @layer utilities is not one of the library's (orz.tokens, orz.base, orz.default, orz.context, orz-over)",
    );
  });

  it("read no token another look declares as its own", async () => {
    const dir = gaugePackage("borrowed", {
      "gauge.base.css": `@layer orz.tokens { :root, [data-orz-theme-root]:where([data-theme]) { --orz-gauge-gap: 2px; } }`,
      "dial.css": `@layer orz.default { .orz-dial { gap: var(--orz-gauge-gap); } }`,
    });
    await expect(buildLooks(dir, contracts, dir)).rejects.toThrow(
      "src/css/dial.css: var(--orz-gauge-gap) has no fallback and is neither a contract token, declared in the file, nor a registered --tw-* property",
    );
  });

  it("need a contract in the workspace's table", async () => {
    const dir = gaugePackage("unlisted", {});
    await expect(buildLooks(dir, [UI], dir)).rejects.toThrow(
      "@orz/fake-gauge has no contract in scripts/contracts.ts",
    );
  });
});
