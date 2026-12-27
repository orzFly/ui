// @vitest-environment node
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import Module from "node:module";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { compile } from "@tailwindcss/node";
import {
  build,
  createServer,
  defaultClientConditions,
  defaultServerConditions,
  optimizeDeps,
  type Plugin,
  resolveConfig,
} from "vite";
import { afterEach, describe, expect, it } from "vitest";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { compileCss } from "../scripts/build-css.ts";
import { contractData } from "../scripts/contract-data.ts";
import { LOOKS, NAMES } from "../src/contract.ts";
import { shortName } from "../src/names/hash.ts";
import { findContracts } from "../src/vite/contracts.ts";
import {
  type ContractInput,
  layerStatement,
  type OrzOptions,
  orz,
} from "../src/vite/index.ts";
import { ownSlots } from "../src/vite/own-slots.ts";

const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const SRC = fileURLToPath(new URL("../src", import.meta.url));
const FIXTURES = join(ROOT, ".tmp/ui533-vite-test");

/** @orz/ui-hex's contract, a sibling of @orz/ui's. */
const HEX = CONTRACTS.find(
  (contract) => contract.package === "@orz/ui-hex",
) as ContractInput;

// Builds take seconds on a loaded machine.
const SLOW = 60_000;

const made: string[] = [];
afterEach(() => {
  for (const dir of made.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

function fixture(name: string, files: Record<string, string>): string {
  const dir = join(FIXTURES, name);
  rmSync(dir, { recursive: true, force: true });
  made.push(dir);
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  }
  return dir;
}

const GHOST = "orz-button--variant-ghost";
const TEXT = "Read about orz-button";
const HREF = "/docs/orz-button";
// hash.ts's alphabet: in a bundle only when `#names` resolved to the short names.
const HASHED_NAMES =
  "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** An app that names a button through `cls` and writes `orz-button` as text and in a URL. */
function app(
  name: string,
  css: string,
  more: Record<string, string> = {},
  imports = "",
): string {
  const names = relative(join(FIXTURES, name), join(SRC, "names/index.ts"));
  return fixture(name, {
    "index.html": [
      "<!doctype html>",
      "<html>",
      "  <head>",
      '    <meta charset="utf-8" />',
      "    <title>Fixture</title>",
      "  </head>",
      "  <body>",
      '    <script type="module" src="/main.ts"></script>',
      "  </body>",
      "</html>",
      "",
    ].join("\n"),
    "main.ts": [
      `import { cls } from ${JSON.stringify(names)};`,
      'import "./app.css";',
      imports,
      'const button = document.createElement("button");',
      `button.className = cls(${JSON.stringify(GHOST)});`,
      `button.textContent = ${JSON.stringify(TEXT)};`,
      'const link = document.createElement("a");',
      `link.href = ${JSON.stringify(HREF)};`,
      "document.body.append(button, link);",
      "",
    ].join("\n"),
    "app.css": css,
    ...more,
  });
}

const APP_CSS = `.${GHOST} { outline: 1px solid red }\n`;

interface Built {
  cssFiles: string[];
  css: string;
  js: string;
  html: string;
  classMap: string | undefined;
}

async function buildApp(
  dir: string,
  options?: OrzOptions,
  plugins: Plugin[] = [],
): Promise<Built> {
  await build({
    root: dir,
    configFile: false,
    logLevel: "silent",
    cacheDir: join(dir, ".vite-cache"),
    // On source, as the workspace's apps run: `#names` resolves into src/, with no dist/.
    resolve: { conditions: ["@orz/source", ...defaultClientConditions] },
    plugins: [orz(options), ...plugins],
    build: { outDir: join(dir, "dist"), emptyOutDir: true },
  });
  const assets = join(dir, "dist/assets");
  const files = readdirSync(assets).sort();
  const read = (ext: string) =>
    files
      .filter((file) => file.endsWith(ext))
      .map((file) => readFileSync(join(assets, file), "utf8"))
      .join("\n");
  const classMap = join(dir, "dist/.vite/orz-class-map.json");
  return {
    cssFiles: files.filter((file) => file.endsWith(".css")),
    css: read(".css"),
    js: read(".js"),
    html: readFileSync(join(dir, "dist/index.html"), "utf8"),
    classMap: existsSync(classMap) ? readFileSync(classMap, "utf8") : undefined,
  };
}

/** Runs the plugin's CSS pass on `code` as one environment's transform would. */
function transformCss(
  code: string,
  command: "build" | "serve",
  plugins: Plugin[] = orz(),
  id = "/app.css",
): unknown {
  const plugin = plugins.find(({ name }) => name === "orz:css");
  const hook = plugin?.transform as {
    handler(this: unknown, code: string, id: string): unknown;
  };
  return hook.handler.call(
    {
      environment: { config: { command, root: "/" } },
      error(message: string): never {
        throw new Error(message);
      },
    },
    code,
    id,
  );
}

describe("a production build", () => {
  it(
    "gives the app's stylesheet the short names, leaves its JavaScript alone and writes the class map",
    async () => {
      const out = await buildApp(app("hash", APP_CSS));
      expect(out.css).toContain(`.${shortName(GHOST)}`);
      expect(out.css).not.toContain(GHOST);
      expect(out.js).toContain(TEXT);
      expect(out.js).toContain(HREF);
      expect(out.js).toContain(HASHED_NAMES);

      const sorted = [...NAMES].sort();
      expect(out.classMap).toBe(
        `${JSON.stringify(
          Object.fromEntries(sorted.map((name) => [name, shortName(name)])),
          null,
          1,
        )}\n`,
      );
    },
    SLOW,
  );

  it(
    "writes no class map from a server build, which serves no page its classes",
    async () => {
      const dir = app("ssr", APP_CSS);
      await build({
        root: dir,
        configFile: false,
        logLevel: "silent",
        cacheDir: join(dir, ".vite-cache"),
        ssr: {
          resolve: { conditions: ["@orz/source", ...defaultServerConditions] },
        },
        plugins: [orz()],
        build: { ssr: "main.ts", outDir: join(dir, "dist"), emptyOutDir: true },
      });
      expect(readdirSync(join(dir, "dist"))).toContain("main.js");
      expect(existsSync(join(dir, "dist/.vite/orz-class-map.json"))).toBe(
        false,
      );
    },
    SLOW,
  );

  it(
    "keeps the readable names with hash: false, in a stylesheet named apart from the hashed one",
    async () => {
      const hashed = await buildApp(app("hash-on", APP_CSS));
      const plain = await buildApp(app("hash-off", APP_CSS), { hash: false });
      expect(plain.css).toContain(`.${GHOST}`);
      expect(plain.js).not.toContain(HASHED_NAMES);
      expect(plain.classMap).toBeUndefined();
      expect(plain.cssFiles).toHaveLength(1);
      expect(hashed.cssFiles).toHaveLength(1);
      expect(plain.cssFiles).not.toEqual(hashed.cssFiles);
    },
    SLOW,
  );

  it(
    "renames a stylesheet imported ?inline, and leaves one imported ?raw as it was written",
    async () => {
      const out = await buildApp(
        app(
          "inline-raw",
          APP_CSS,
          {
            "inline.css": ".orz-button--size-xs { color: red }\n",
            "raw.css": ".orz-buton { color: blue }\n",
          },
          [
            'import inline from "./inline.css?inline";',
            'import raw from "./raw.css?raw";',
            "console.log(inline, raw);",
          ].join("\n"),
        ),
      );
      expect(out.js).toContain(`.${shortName("orz-button--size-xs")}`);
      expect(out.js).not.toContain("orz-button--size-xs");
      expect(out.js).toContain(".orz-buton");
    },
    SLOW,
  );
});

describe("a part found by its data-slot", () => {
  const READS = [
    ".note [data-slot=card] { color: red }",
    '.has-data-\\[slot\\=card-action\\]\\:pb-0:has([data-slot="card-action"]) { padding-bottom: 0 }',
    '[data-slot^="tabs-overflow-"] { color: red }',
    '[data-slot="my-panel"], a:not([data-slot]) { color: red }',
    '[data-slot="button"]:not(.orz-button) { color: red }',
    "",
  ].join("\n");
  const own = (...slots: string[]) => ({
    "own.ts": slots
      .map((slot) => `document.body.setAttribute("data-slot", "${slot}");\n`)
      .join(""),
  });

  it(
    "fails the build, naming the stylesheet, the selector and the class to write",
    async () => {
      await expect(buildApp(app("slot-read", READS))).rejects.toThrow(
        [
          "app.css: .note [data-slot=card]",
          '  orz: [data-slot=card] finds a part by data-slot, which a production build does not write; use the class, .orz-card (in a script, sel("orz-card")); for an element of your own, write [data-slot=card]:not(.orz-card)',
          'app.css: .has-data-\\[slot\\=card-action\\]\\:pb-0:has([data-slot="card-action"])',
          '  orz: [data-slot="card-action"] finds a part by data-slot, which a production build does not write; use the class, .orz-card-action (in a script, sel("orz-card-action")); for an element of your own, write [data-slot="card-action"]:not(.orz-card-action)',
          'app.css: [data-slot^="tabs-overflow-"]',
          '  orz: [data-slot^="tabs-overflow-"] finds parts by data-slot, which a production build does not write; use the class, .orz-tabs-overflow-trigger, .orz-tabs-overflow-content (in a script, sel("orz-tabs-overflow-trigger"))',
        ].join("\n"),
      );
    },
    SLOW,
  );

  it(
    "leaves a slot the app writes on an element of its own, wherever its module comes",
    async () => {
      const out = await buildApp(
        app(
          "slot-own",
          READS,
          own("card", "card-action", "tabs-overflow-mine"),
          'void import("./own.ts");',
        ),
      );
      expect(out.css).toContain(".note [data-slot=card]");
      await expect(
        buildApp(
          app(
            "slot-own-some",
            READS,
            own("card", "tabs-overflow-mine"),
            'void import("./own.ts");',
          ),
        ),
      ).rejects.toThrow(/^(?!.*=card\]).*\[data-slot="card-action"\]/s);
    },
    SLOW,
  );

  it(
    "leaves it where the build keeps data-slot, with hash: false",
    async () => {
      const out = await buildApp(app("slot-unhashed", READS), { hash: false });
      expect(out.css).toContain(".note [data-slot=card]");
    },
    SLOW,
  );

  it("says nothing on the dev server, which has not seen every module", () => {
    expect(transformCss(READS, "serve")).toBe(null);
  });

  it.each([
    ['<div data-slot="card" className="avatar">', ["card"]],
    ['<div data-slot={open ? \'card\' : "panel"} id="x">', ["card", "panel"]],
    ['jsx("p", { "data-slot": "card", id: "x" })', ["card"]],
    ['jsx("p",{"data-slot":`card`})', ["card"]],
    ['html("<div data-slot=\\"card\\">")', ["card"]],
    ['el.setAttribute("data-slot", "card")', ["card"]],
    ['props["data-slot"] = "card"', ["card"]],
    ['el.dataset.slot = "card"', ["card"]],
    // The parts' own, a name worked out as it runs, and what only reads one.
    ['jsx("p", { "data-slot": slotOf("card"), id: "x" })', []],
    ["<div data-slot={slot} />", []],
    ["el.querySelector('[data-slot=\"card\"]')", []],
    ['clsx("has-data-[slot=card]:p-0")', []],
    ['el.getAttribute("data-slot") === "card"', []],
    ['el.dataset.slot === "card"', []],
    ["// Writes a `data-slot`, which `card` has too.", []],
  ])("takes from %s the slots it writes: %j", (code, slots) => {
    expect(ownSlots(code)).toEqual(slots);
  });
});

describe("names a stylesheet may not use", () => {
  it.each([
    [
      "an orz- class the contract does not hold",
      ".orz-buton { color: red }\n",
      "orz: .orz-buton is in no contract this app has (@orz/ui) (did you mean .orz-button?)",
    ],
    [
      "a class read by its text",
      '[class*="orz-button"] { color: red }\n',
      'orz: [class*="orz-button"] reads a class by its text, which is renamed in production; use the class selector',
    ],
    [
      "a class of the app's own that is a short name",
      ".XXfZR { color: red }\n",
      "orz: .XXfZR is a short name orz gives orz-button; rename this class",
    ],
  ])(
    "fails the build on %s",
    async (_, css, message) => {
      const name = `reject-${css.slice(1, 8).replace(/\W/g, "")}`;
      await expect(buildApp(app(name, css))).rejects.toThrow(message);
    },
    SLOW,
  );

  it(
    "takes a short name as the app's own class where the build renames nothing",
    async () => {
      const out = await buildApp(
        app("short-unhashed", ".XXfZR { color: red }\n"),
        {
          hash: false,
        },
      );
      expect(out.css).toContain(".XXfZR");
    },
    SLOW,
  );

  it("checks on the dev server too, where it renames nothing", () => {
    expect(() => transformCss(".orz-buton { color: red }", "serve")).toThrow(
      "orz: .orz-buton is in no contract this app has (@orz/ui) (did you mean .orz-button?)",
    );
    // An HTML attribute's name matches in any case.
    expect(() =>
      transformCss('[CLASS~="orz-button"] { color: red }', "serve"),
    ).toThrow(
      'orz: [CLASS~="orz-button"] reads a class by its text, which is renamed in production; use the class selector',
    );
    expect(transformCss(`.${GHOST}, .XXfZR { color: red }`, "serve")).toBe(
      null,
    );
  });

  it("suggests the nearest name up to three edits away, and none further", () => {
    // `.orz-but` is three edits from `.orz-button`; `.orz-zzzzzz` is more than three from every
    // name.
    expect(() => transformCss(".orz-but { color: red }", "build")).toThrow(
      /^orz: \.orz-but is in no contract this app has \(@orz\/ui\) \(did you mean \.orz-button\?\)$/,
    );
    expect(() => transformCss(".orz-zzzzzz { color: red }", "build")).toThrow(
      /^orz: \.orz-zzzzzz is in no contract this app has \(@orz\/ui\)$/,
    );
    expect(() =>
      transformCss(".orz-button--variant-gost { color: red }", "build"),
    ).toThrow("(did you mean .orz-button--variant-ghost?)");
  });

  it("knows a sibling package's names by its contract alone", () => {
    const css = ".orz-hex .orz-hex-cell, .orz-button { color: red }";
    expect(() => transformCss(css, "build")).toThrow(
      "orz: .orz-hex-cell is in no contract this app has (@orz/ui)",
    );
    const plugins = orz({ contracts: [HEX] });
    for (const read of ['[class^="orz-hex-"]', '[class*=" orz-hex-"]'])
      expect(() =>
        transformCss(`${read} { color: red }`, "build", plugins),
      ).toThrow(
        `orz: ${read} reads a class by its text, which is renamed in production; use the class selector`,
      );
    expect(transformCss(css, "build", plugins)).toEqual({
      code: `.${shortName("orz-hex")} .${shortName("orz-hex-cell")}, .${shortName("orz-button")} { color: red }`,
      map: null,
    });
  });

  it("checks and renames the selectors of an @scope prelude", () => {
    expect(
      transformCss(
        "@scope (.orz-button-group) to (:is(.orz-button--size-xs)) { :scope { color: red } }",
        "build",
      ),
    ).toEqual({
      code: `@scope (.${shortName("orz-button-group")}) to (:is(.${shortName("orz-button--size-xs")})) { :scope { color: red } }`,
      map: null,
    });
    expect(() =>
      transformCss("@scope (.orz-buton) { :scope { color: red } }", "serve"),
    ).toThrow(
      "orz: .orz-buton is in no contract this app has (@orz/ui) (did you mean .orz-button?)",
    );
  });

  it("renames a Tailwind utility's selector where it names a class, never its escaped name", async () => {
    // As an app's class names a part's modifiers (frame.tsx's and table.tsx's did before their
    // looks joined): the class the DOM carries spells them out.
    const candidates = [
      "[&_:is(button,a):is(.orz-button--variant-ghost,.orz-button--variant-outline):not(.orz-button--intent-danger)]:text-foreground",
      "touch:last:has-[button:not(.orz-button--size-icon,.orz-button--size-icon-xs)]:pr-hit-xs",
    ];
    const compiler = await compile(
      '@import "tailwindcss";\n@import "./theme.css";\n',
      {
        base: fileURLToPath(new URL("..", import.meta.url)),
        onDependency() {},
      },
    );
    const css = compiler.build(candidates);
    const out = transformCss(css, "build") as { code: string };

    const escaped = (code: string) =>
      code.match(/\\\.orz-button--[\w-]+/g) ?? [];
    expect(new Set(escaped(css))).toEqual(
      new Set(
        [
          "variant-ghost",
          "variant-outline",
          "intent-danger",
          "size-icon",
          "size-icon-xs",
        ].map((modifier) => `\\.orz-button--${modifier}`),
      ),
    );
    expect(escaped(out.code)).toEqual(escaped(css));
    expect(out.code).not.toMatch(/(?<!\\)\.orz-/);
    expect(out.code).toContain(
      `:is(button, a):is(.${shortName("orz-button--variant-ghost")}, .${shortName("orz-button--variant-outline")}):not(.${shortName("orz-button--intent-danger")})`,
    );
    // Nothing else changed: put the readable names back and it is Tailwind's output again.
    const readable = new Map(NAMES.map((name) => [shortName(name), name]));
    expect(
      out.code.replace(
        /(?<=\.)[A-Z][0-9a-zA-Z]{4}\b/g,
        (short) => readable.get(short) ?? short,
      ),
    ).toBe(css);
  });

  it.each([
    ["a misspelt look", "buton"],
    ["a part, which a look of another name draws", "button-group"],
  ])("refuses %s in unstyled, as the config resolves", async (_, look) => {
    await expect(
      resolveConfig(
        {
          configFile: false,
          logLevel: "silent",
          plugins: [orz({ unstyled: [look] })],
        },
        "build",
      ),
    ).rejects.toThrow(
      `orz: unknown look "${look}" in unstyled (looks: ${[...LOOKS].sort().join(", ")})`,
    );
  });
});

describe("resolve conditions", () => {
  it("appends to the conditions an app sets, on the client and the server alike", async () => {
    const config = await resolveConfig(
      {
        configFile: false,
        logLevel: "silent",
        resolve: { conditions: ["@orz/source", ...defaultClientConditions] },
        ssr: {
          resolve: { conditions: ["@orz/source", ...defaultServerConditions] },
        },
        plugins: [orz({ unstyled: ["button"] })],
      },
      "build",
    );
    expect(config.environments.client.resolve.conditions).toEqual([
      "@orz/source",
      ...defaultClientConditions,
      "orz-unstyled-button",
      "orz-hashed",
    ]);
    expect(config.environments.ssr.resolve.conditions).toEqual([
      "@orz/source",
      ...defaultServerConditions,
      "orz-unstyled-button",
      "orz-hashed",
    ]);
    expect(config.environments.ssr.resolve.noExternal).toContainEqual(
      /^@orz\//,
    );
  });

  it("starts from Vite's defaults where the app sets none, and hashes only in a build", async () => {
    const config = await resolveConfig(
      {
        configFile: false,
        logLevel: "silent",
        plugins: [orz({ unstyled: true })],
      },
      "serve",
    );
    expect(config.environments.client.resolve.conditions).toEqual([
      ...defaultClientConditions,
      "orz-unstyled",
    ]);
    expect(config.environments.ssr.resolve.conditions).toEqual([
      ...defaultServerConditions,
      "orz-unstyled",
    ]);
    expect(config.environments.ssr.resolve.noExternal).not.toContainEqual(
      /^@orz\//,
    );
  });

  it("adds nothing to a build with hash: false and every look on", async () => {
    const config = await resolveConfig(
      {
        configFile: false,
        logLevel: "silent",
        plugins: [orz({ hash: false })],
      },
      "build",
    );
    expect(config.environments.client.resolve.conditions).toEqual([
      ...defaultClientConditions,
    ]);
  });

  /** A plugin that records where `#look/button.css` and `#base/button.css` resolve from Button's module. */
  function resolutions(seen: Record<string, string | undefined>): Plugin {
    const importer = join(SRC, "components/button.tsx");
    return {
      name: "record-resolutions",
      async buildStart() {
        for (const id of ["#look/button.css", "#base/button.css"])
          seen[id] = (await this.resolve(id, importer))?.id;
      },
    };
  }

  it.each([
    ["unstyled: true", { unstyled: true }, "look/off.ts"],
    ['unstyled: ["button"]', { unstyled: ["button"] }, "look/off.ts"],
    ["no unstyled", {}, "css/button.css"],
  ] satisfies [string, OrzOptions, string][])(
    "resolves Button's look and base with %s",
    async (label, options, look) => {
      const seen: Record<string, string | undefined> = {};
      await buildApp(
        app(`resolve-${label.replace(/\W/g, "")}`, APP_CSS),
        options,
        [resolutions(seen)],
      );
      expect(seen).toEqual({
        "#look/button.css": join(SRC, look),
        "#base/button.css": join(SRC, "css/button.base.css"),
      });
    },
    SLOW,
  );
});

describe("the @orz/* packages an app has", () => {
  const ALPHA: ContractInput = {
    package: "@orz/ui-alpha",
    CONTRACT: {
      "alpha-list": { size: { values: ["sm", "lg"] } },
      "alpha-row": {},
    },
    LOOKS: ["alpha-list"],
    LOOK_OF: { "alpha-row": "alpha-list" },
  };
  const BETA: ContractInput = {
    package: "@orz/ui-beta",
    CONTRACT: { "beta-view": {} },
    LOOKS: ["beta-view"],
    LOOK_OF: {},
  };
  /** An app's own contract, of one part. */
  const own = (name: string, part: string): ContractInput => ({
    package: name,
    CONTRACT: { [part]: {} },
    LOOKS: [part],
    LOOK_OF: {},
  });

  // As pnpm lays packages out: the app links only what it lists, and what a package needs sits
  // beside that package in the store.
  const STORE = "node_modules/.pnpm/ui-alpha@1.0.0/node_modules/@orz";
  const ALPHA_CONTRACT = `${STORE}/ui-alpha/dist/contract.json`;
  const BETA_PEER = { peerDependencies: { "@orz/ui-beta": "^1.0.0" } };

  /** A built package of one look, whose module loads that look. */
  function shipped(
    contract: ContractInput,
    manifest: Record<string, unknown> = {},
    imports = "",
  ): Record<string, string> {
    const [look] = contract.LOOKS;
    const files = {
      "package.json": JSON.stringify({
        name: contract.package,
        version: "1.0.0",
        type: "module",
        exports: {
          ".": "./index.js",
          "./contract.json": "./dist/contract.json",
        },
        imports: {
          [`#look/${look}.css`]: {
            [`orz-unstyled-${look}`]: "./off.js",
            default: `./dist/css/${look}.css`,
          },
        },
        ...manifest,
      }),
      "index.js": `import "#look/${look}.css";\n${imports}`,
      "off.js": "export {};\n",
      [`dist/css/${look}.css`]: `.orz-${look} { color: red }\n`,
      "dist/contract.json": JSON.stringify(contractData(contract)),
    };
    return Object.fromEntries(
      Object.entries(files).map(([file, text]) => [
        `${STORE}/${contract.package.replace("@orz/", "")}/${file}`,
        text,
      ]),
    );
  }

  /** The app: it lists ui-alpha alone, and its stylesheet is `css`. */
  function appWith(
    name: string,
    packages: Record<string, string>,
    css = "",
  ): string {
    const dir = app(
      name,
      css,
      {
        "package.json": JSON.stringify({
          name: "my-app",
          dependencies: { "@orz/ui-alpha": "^1.0.0" },
        }),
        ...packages,
      },
      'import "@orz/ui-alpha";',
    );
    link(dir, { "node_modules/@orz/ui-alpha": `${STORE}/ui-alpha` });
    return dir;
  }

  /** Links each path in `dir` to another there, as a package manager links a package in. */
  function link(dir: string, links: Record<string, string>): void {
    for (const [path, target] of Object.entries(links)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      symlinkSync(join(dir, target), join(dir, path));
    }
  }

  const both = () => ({
    ...shipped(ALPHA, BETA_PEER, 'import "@orz/ui-beta";\n'),
    ...shipped(BETA),
  });

  /** The plugin once the config of the app at `root` has resolved. */
  async function configured(
    root: string,
    options?: OrzOptions,
  ): Promise<Plugin[]> {
    const plugins = orz(options);
    await resolveConfig(
      { root, configFile: false, logLevel: "silent", plugins },
      "build",
    );
    return plugins;
  }

  /** The packages the plugin names when a class is in no contract. */
  function packagesOf(plugins: Plugin[]): string | undefined {
    try {
      transformCss(".orz-zzzzzz { color: red }", "build", plugins);
    } catch (error) {
      return /has \((.*?)\)/.exec((error as Error).message)?.[1];
    }
  }

  it(
    "have their names shortened in the app's stylesheet and written to the class map, a peer's too",
    async () => {
      const names = ["orz-alpha-list--size-lg", "orz-alpha-row"];
      const out = await buildApp(
        appWith(
          "siblings-names",
          both(),
          `.${names.join(".")}, .orz-beta-view:hover { color: blue }\n`,
        ),
      );
      expect(out.css).toContain(
        `.${names.map(shortName).join(".")},.${shortName("orz-beta-view")}:hover{`,
      );
      expect(out.css).not.toContain("orz-");
      expect(JSON.parse(out.classMap ?? "")).toEqual(
        Object.fromEntries(
          [
            ...NAMES,
            "orz-alpha-list",
            "orz-alpha-list--size-sm",
            ...names,
            "orz-beta-view",
          ].map((name) => [name, shortName(name)]),
        ),
      );
    },
    SLOW,
  );

  it(
    "have a look turned off by its name, and the others left on",
    async () => {
      const out = await buildApp(appWith("siblings-unstyled", both()), {
        unstyled: ["beta-view"],
      });
      expect(out.css).toContain(`.${shortName("orz-alpha-list")}{`);
      expect(out.css).not.toContain(shortName("orz-beta-view"));
    },
    SLOW,
  );

  it("are named, with every look there is, when a class or a look is none of theirs", async () => {
    const dir = appWith("siblings-unknown", both());
    const plugins = await configured(dir);
    expect(() =>
      transformCss(".orz-bta-view { color: red }", "build", plugins),
    ).toThrow(
      /^orz: \.orz-bta-view is in no contract this app has \(@orz\/ui, @orz\/ui-alpha, @orz\/ui-beta\) \(did you mean \.orz-beta-view\?\)$/,
    );
    await expect(configured(dir, { unstyled: ["beta-vew"] })).rejects.toThrow(
      `orz: unknown look "beta-vew" in unstyled (looks: ${[...LOOKS, "alpha-list", "beta-view"].sort().join(", ")})`,
    );
  });

  it("stop the config when one is installed without its contract, or with another file for it", async () => {
    const { [ALPHA_CONTRACT]: _, ...unbuilt } = both();
    await expect(
      configured(appWith("siblings-unbuilt", unbuilt)),
    ).rejects.toThrow(
      "orz: @orz/ui-alpha is installed without its contract (dist/contract.json); build it, or give its contract in orz({ contracts })",
    );
    await expect(
      configured(
        appWith("siblings-odd", { ...both(), [ALPHA_CONTRACT]: "{}" }),
      ),
    ).rejects.toThrow(
      /^orz: \S+\/ui-alpha\/dist\/contract\.json is not a contract\.json/,
    );
  });

  it("stop the config when two contracts name one part or one look, or two names have one short name", async () => {
    const dir = appWith("siblings-clash", both());
    await expect(
      configured(dir, { contracts: [own("my-app", "beta-view")] }),
    ).rejects.toThrow("orz: @orz/ui-beta and my-app both name orz-beta-view");
    // The app's own parts, drawn by a look that `unstyled` could not tell from the package's.
    await expect(
      configured(dir, {
        contracts: [
          {
            package: "my-app",
            CONTRACT: { "my-list": {} },
            LOOKS: ["beta-view"],
            LOOK_OF: { "my-list": "beta-view" },
          },
        ],
      }),
    ).rejects.toThrow(
      "orz: @orz/ui-beta and my-app both have a look beta-view",
    );
    // Found by trying names: some 1 in 380 million pairs share a short name.
    await expect(
      configured(dir, {
        contracts: [own("my-kit", "fill-row"), own("my-app", "row-fill-badge")],
      }),
    ).rejects.toThrow(
      "orz: orz-fill-row (my-kit) and orz-row-fill-badge (my-app) have one short name, JCicQ; rename one",
    );
  });

  it("may lack an optional peer, and are not followed into what only their author needs", async () => {
    const optional = {
      ...BETA_PEER,
      peerDependenciesMeta: { "@orz/ui-beta": { optional: true } },
    };
    expect(
      packagesOf(
        await configured(
          appWith("siblings-optional", shipped(ALPHA, optional)),
        ),
      ),
    ).toBe("@orz/ui, @orz/ui-alpha");
    // Linked in from its own workspace, a package has its devDependencies beside it.
    const linked = { devDependencies: { "@orz/ui-beta": "^1.0.0" } };
    expect(
      packagesOf(
        await configured(
          appWith("siblings-linked", {
            ...shipped(ALPHA, linked),
            ...shipped(BETA),
          }),
        ),
      ),
    ).toBe("@orz/ui, @orz/ui-alpha");
  });

  it("are found from every package.json at or above the root, a monorepo's too", async () => {
    const dir = fixture("siblings-monorepo", {
      ...both(),
      "package.json": JSON.stringify({
        devDependencies: { "@orz/ui-alpha": "^1.0.0" },
      }),
      "apps/web/package.json": '{ "type": "module" }',
      "apps/web/client/index.html": "",
    });
    link(dir, { "node_modules/@orz/ui-alpha": `${STORE}/ui-alpha` });
    expect(packagesOf(await configured(join(dir, "apps/web/client")))).toBe(
      "@orz/ui, @orz/ui-alpha, @orz/ui-beta",
    );
  });

  it("are found through a kit that lists one, and through the workspace's own kits", async () => {
    const lists = (...names: string[]) =>
      JSON.stringify({
        dependencies: Object.fromEntries(names.map((name) => [name, "*"])),
      });
    const files = {
      ...shipped(ALPHA),
      ...shipped(BETA),
      "packages/kit/package.json": lists("@acme/base"),
      "packages/base/package.json": lists("@orz/ui-alpha"),
      "node_modules/acme-charts/package.json": lists("@orz/ui-beta"),
      "node_modules/acme-suite/package.json": lists("acme-charts"),
    };
    const links = {
      "node_modules/@acme/kit": "packages/kit",
      "packages/kit/node_modules/@acme/base": "packages/base",
      "packages/base/node_modules/@orz/ui-alpha": `${STORE}/ui-alpha`,
      "node_modules/acme-charts/node_modules/@orz/ui-beta": `${STORE}/ui-beta`,
    };
    const packages = async (name: string, ...dependencies: string[]) => {
      const dir = fixture(name, {
        ...files,
        "package.json": lists(...dependencies),
      });
      link(dir, links);
      return packagesOf(await configured(dir));
    };
    expect(await packages("siblings-kit", "@acme/kit")).toBe(
      "@orz/ui, @orz/ui-alpha",
    );
    expect(await packages("siblings-charts", "acme-charts")).toBe(
      "@orz/ui, @orz/ui-beta",
    );
    // The registry's tree is not read through.
    expect(await packages("siblings-suite", "acme-suite")).toBe("@orz/ui");
  });

  it("are found through one that has no contract", async () => {
    const dir = appWith("siblings-plain", {
      ...shipped(ALPHA, { ...BETA_PEER, exports: { ".": "./index.js" } }),
      ...shipped(BETA),
    });
    expect(packagesOf(await configured(dir))).toBe("@orz/ui, @orz/ui-beta");
  });

  it("are found where Yarn Plug'n'Play installed them, with no node_modules to look in", () => {
    const dir = fixture("siblings-pnp", {
      ...both(),
      "package.json": JSON.stringify({
        dependencies: { "@orz/ui-alpha": "^1.0.0", "@orz/ui-gone": "^1.0.0" },
      }),
    });
    const store = join(dir, STORE);
    // What each package may import, by its directory, as .pnp.cjs has it.
    const table: Record<string, Record<string, string>> = {
      [`${dir}/`]: { "@orz/ui-alpha": join(store, "ui-alpha") },
      [`${join(store, "ui-alpha")}/`]: {
        "@orz/ui-beta": join(store, "ui-beta"),
      },
    };
    const api = {
      resolveToUnqualified(name: string, issuer: string) {
        const found = table[issuer]?.[name];
        if (found === undefined) throw new Error(`${name} isn't declared`);
        return found;
      },
    };
    const module = Module as { findPnpApi?: (issuer: string) => unknown };
    module.findPnpApi = (issuer) => (issuer in table ? api : null);
    process.versions.pnp = "3";
    try {
      // Not through Vite, which runs `yarn` where it finds Plug'n'Play.
      expect(findContracts(dir, "").map((found) => found.package)).toEqual([
        "@orz/ui-alpha",
        "@orz/ui-beta",
      ]);
    } finally {
      delete process.versions.pnp;
      delete module.findPnpApi;
    }
  });

  it("have the short names their components work out, whatever their contract.json says", async () => {
    const contract = contractData(ALPHA);
    contract.names["orz-alpha-row"] = "Zzzzz";
    const plugins = await configured(
      appWith("siblings-stale", {
        ...both(),
        [ALPHA_CONTRACT]: JSON.stringify(contract),
      }),
    );
    expect(
      transformCss(".orz-alpha-row { color: red }", "build", plugins),
    ).toEqual({
      code: `.${shortName("orz-alpha-row")} { color: red }`,
      map: null,
    });
  });

  it(
    "are bundled into a server build with the packages whose contracts are given, so both sides spell one name",
    async () => {
      const dir = fixture("siblings-ssr", {
        "main.js": 'export { card } from "acme-kit";\n',
        "node_modules/acme-kit/package.json": JSON.stringify({
          name: "acme-kit",
          version: "1.0.0",
          type: "module",
          exports: "./index.js",
        }),
        "node_modules/acme-kit/index.js": [
          'import { namesOf } from "@orz/ui/names";',
          'export const card = namesOf({ "acme-card": {} }).cls("orz-acme-card");',
          "",
        ].join("\n"),
      });
      mkdirSync(join(dir, "node_modules/@orz"));
      symlinkSync(join(SRC, ".."), join(dir, "node_modules/@orz/ui"));
      await build({
        root: dir,
        configFile: false,
        logLevel: "silent",
        cacheDir: join(dir, ".vite-cache"),
        ssr: {
          resolve: { conditions: ["@orz/source", ...defaultServerConditions] },
        },
        plugins: [orz({ contracts: [own("acme-kit", "acme-card")] })],
        build: { ssr: "main.js", outDir: join(dir, "dist"), emptyOutDir: true },
      });
      const { card } = await import(
        /* @vite-ignore */ pathToFileURL(join(dir, "dist/main.js")).href
      );
      expect(card).toBe(shortName("orz-acme-card"));
    },
    SLOW,
  );

  it("are not read for a contract that is given, though what they depend on is", async () => {
    const plugins = await configured(
      appWith("siblings-given", { ...both(), [ALPHA_CONTRACT]: "not JSON" }),
      { contracts: [ALPHA] },
    );
    expect(packagesOf(plugins)).toBe("@orz/ui, @orz/ui-beta, @orz/ui-alpha");
    expect(
      transformCss(".orz-alpha-row { color: red }", "build", plugins),
    ).toEqual({
      code: `.${shortName("orz-alpha-row")} { color: red }`,
      map: null,
    });
  });
});

describe("an app that loads HexView when it first draws one", () => {
  // Rendered to a string, so the chunk the build wrote runs in Node as it is and says which
  // classes its elements carry.
  const DUMP = `
    import { bytesSource, HexView } from "@orz/ui-hex";
    import { createElement } from "react";
    import { renderToStaticMarkup } from "react-dom/server";
    export const dump = () =>
      renderToStaticMarkup(
        createElement(HexView, {
          source: bytesSource(Uint8Array.of(0, 65)),
          columns: 2,
          rows: 1,
          resizable: "vertical",
          defaultSelection: { anchor: 1, focus: 1, pane: "hex" },
        }),
      );
  `;
  const MAIN = `
    import "./app.css";
    void import("./dump.ts").then(({ dump }) => {
      document.body.innerHTML = dump();
    });
  `;
  const SKIN = ".orz-hex-cell[data-sel] { outline: 1px solid red }\n";

  /** ui-hex's looks as its own build compiles them, and @orz/ui's, which no test here reads, empty. */
  const compiledLooks: Plugin = {
    name: "compiled-looks",
    enforce: "pre",
    async load(id) {
      if (!/\/src\/css\/[\w.-]+\.css$/.test(id)) return;
      return id.includes("/ui-hex/") ? (await compileCss(id)).css : "";
    },
  };

  /** Builds the app, and reads what the page loads for the dump and what the dump then draws. */
  async function lazyDump(name: string, options?: OrzOptions) {
    const dir = app(name, SKIN, { "main.ts": MAIN, "dump.ts": DUMP });
    const links = {
      "@orz/ui-hex": join(ROOT, "packages/ui-hex"),
      react: join(SRC, "../node_modules/react"),
      "react-dom": join(SRC, "../node_modules/react-dom"),
    };
    for (const [path, target] of Object.entries(links)) {
      const at = join(dir, "node_modules", path);
      mkdirSync(dirname(at), { recursive: true });
      symlinkSync(target, at);
    }
    const { html } = await buildApp(dir, { contracts: CONTRACTS, ...options }, [
      compiledLooks,
    ]);
    const read = (file: string) =>
      readFileSync(join(dir, "dist", file), "utf8");
    const [, script = ""] = /<script [^>]*src="\/([^"]+)"/.exec(html) ?? [];
    const [, sheet = ""] =
      /<link rel="stylesheet" [^>]*href="\/([^"]+)"/.exec(html) ?? [];
    // `import("./dump-….js"), __vite__mapDeps([0, 1])`, the numbers into the list of files the
    // entry opens with: Vite's preload waits for each stylesheet among them, then imports.
    const entry = read(script);
    const files: string[] = JSON.parse(
      /\bm\.f=(\[.*?\])/.exec(entry)?.[1] ?? "[]",
    );
    const [, chunk = "", awaited = ""] =
      /import\(`\.\/(dump-[\w-]+\.js)`\).*?__vite__mapDeps\(\[([\d,]+)\]\)/s.exec(
        entry,
      ) ?? [];
    const styles = awaited
      .split(",")
      .map((index) => files[Number(index)] ?? "")
      .filter((file) => file.endsWith(".css"));
    const { dump } = await import(
      /* @vite-ignore */ pathToFileURL(join(dir, "dist/assets", chunk)).href
    );
    return {
      html,
      skin: read(sheet),
      styles,
      css: styles.map(read).join("\n"),
      markup: dump() as string,
    };
  }

  const cell = shortName("orz-hex-cell");

  it(
    "gives its elements, its look and the app's skin one short name each",
    async () => {
      const { skin, css, markup } = await lazyDump("lazy-hex");
      expect(markup).toMatch(
        new RegExp(`<span class="${cell}"[^>]* data-sel=""`),
      );
      expect(skin).toContain(`.${cell}[data-sel]{outline:1px solid red}`);
      expect(css).toContain(`.${cell}[data-sel]:before{`);
      const vertical = shortName("orz-hex--resizable-vertical");
      expect(markup).toContain(`class="${shortName("orz-hex")} ${vertical}"`);
      expect(css).toContain(`.${vertical}{resize:vertical}`);
      // Its variables (`--orz-hex-fill`) keep their names: only a class is given a short one.
      for (const text of [skin, css, markup])
        expect(text).not.toMatch(/(?<!--)orz-hex/);
    },
    SLOW,
  );

  it(
    "waits for its stylesheet before it runs, so a dump is never drawn without its look",
    async () => {
      const { html, styles, css } = await lazyDump("lazy-hex-styles");
      expect(styles).toHaveLength(1);
      expect(html).not.toContain(styles[0]);
      expect(css).toContain("--orz-cell-fill:");
    },
    SLOW,
  );

  it(
    "keeps the grid and leaves the look out with unstyled",
    async () => {
      const { css, skin } = await lazyDump("lazy-hex-unstyled", {
        unstyled: ["hex"],
      });
      expect(css).toContain("@layer orz.base{");
      expect(css).toContain("--orz-cell-pad:");
      expect(css).not.toContain("orz.default{");
      expect(css).not.toContain("--orz-cell-fill:");
      // A control code's two letters still fit one row, and the rows still fit their scroller:
      // the pixel a selection's outline takes at each side comes and goes with the look.
      const rule = (part: string) =>
        css
          .match(new RegExp(`\\.${shortName(part)}\\{[^}]*\\}`, "g"))
          ?.join("");
      const control = rule("orz-hex-control");
      expect(control).toContain("font-size:.55em");
      expect(control).toContain("line-height:1");
      const spacer = rule("orz-hex-spacer");
      expect(spacer).toContain("min-width:100%");
      expect(spacer).not.toMatch(/padding|margin(?!-top)/);
      expect(skin).toContain(`.${cell}[data-sel]{`);
    },
    SLOW,
  );
});

describe("the dev server's dependency optimizer", () => {
  // A package laid out as a built @orz/ui is: a component module importing its part's look by
  // `#look/<part>.css`, which its conditions resolve to a stylesheet or to an empty module.
  const PACKAGE = {
    "index.html": '<script type="module" src="/main.js"></script>\n',
    "main.js": 'import { ready } from "fake-orz";\nconsole.log(ready);\n',
    "node_modules/fake-orz/package.json": JSON.stringify({
      name: "fake-orz",
      version: "1.0.0",
      type: "module",
      exports: { ".": "./index.js" },
      imports: {
        "#look/button.css": {
          "orz-unstyled-button": { default: "./off.js" },
          "orz-unstyled": { default: "./off.js" },
          node: { default: "./off.js" },
          default: "./button.css",
        },
      },
    }),
    "node_modules/fake-orz/index.js":
      'import "#look/button.css";\nexport const ready = true;\n',
    "node_modules/fake-orz/off.js": "export {};\n",
    "node_modules/fake-orz/button.css": ".orz-button { color: red }\n",
  };

  async function optimized(name: string, options: OrzOptions | null) {
    const dir = fixture(name, PACKAGE);
    const config = await resolveConfig(
      {
        root: dir,
        configFile: false,
        logLevel: "silent",
        cacheDir: join(dir, ".vite"),
        plugins: options === null ? [] : [orz(options)],
      },
      "serve",
    );
    await optimizeDeps(config, true);
    return readFileSync(join(dir, ".vite/deps/fake-orz.js"), "utf8");
  }

  it(
    "keeps a part's stylesheet an import of the prebundled package",
    async () => {
      expect(await optimized("optimizer-styled", {})).toMatch(
        /^import "[^"]*\/node_modules\/fake-orz\/button\.css";$/m,
      );
    },
    SLOW,
  );

  it(
    "keeps it an import in an app without the plugin too, by its .css name",
    async () => {
      expect(await optimized("optimizer-no-plugin", null)).toMatch(
        /^import "[^"]*\/node_modules\/fake-orz\/button\.css";$/m,
      );
    },
    SLOW,
  );

  it(
    "leaves an unstyled part's stylesheet out",
    async () => {
      const code = await optimized("optimizer-unstyled", {
        unstyled: ["button"],
      });
      expect(code).toContain("ready = true");
      expect(code).not.toContain("button.css");
    },
    SLOW,
  );
});

describe("a skin a theme brings", () => {
  const KIT: ContractInput = {
    package: "fake-orz",
    CONTRACT: { "fake-key": {}, "fake-note": {} },
    LOOKS: ["fake-key", "fake-note"],
    LOOK_OF: {},
  };
  const look = (name: string, layer: string, order = 0) =>
    `@layer ${layer} { .orz-${name} { order: ${order} } }\n`;
  const SKIN = {
    "retro/skin.css": '@import "./keys.css";\n:root { --retro: 1 }\n',
    "retro/keys.css":
      "@layer components { .orz-fake-key { order: 5 } .mine { order: 6 } }\n",
  };
  const FILES = {
    // Laid out as a built package is, each module bringing its own stylesheets.
    "node_modules/fake-orz/package.json": JSON.stringify({
      name: "fake-orz",
      version: "1.0.0",
      type: "module",
      exports: { ".": "./index.js", "./all.css": "./dist/css/all.css" },
    }),
    "node_modules/fake-orz/index.js": [
      ...["fake-key", "fake-note"].flatMap((name) => [
        `import "./dist/css/${name}.base.css";`,
        `import "./dist/css/${name}.css";`,
      ]),
      "export const ready = true;\n",
    ].join("\n"),
    "node_modules/fake-orz/dist/css/fake-key.base.css": look(
      "fake-key",
      "orz.context",
      1,
    ),
    "node_modules/fake-orz/dist/css/fake-key.css": look(
      "fake-key",
      "orz.default",
      2,
    ),
    "node_modules/fake-orz/dist/css/fake-note.base.css": look(
      "fake-note",
      "orz.base",
      3,
    ),
    "node_modules/fake-orz/dist/css/fake-note.css": look(
      "fake-note",
      "orz.default",
      4,
    ),
    "node_modules/fake-orz/dist/css/all.css":
      '@import "./fake-key.css";\n@import "./fake-note.css";\n',
    ...SKIN,
  };
  const IMPORTS = [
    'import { ready } from "fake-orz";',
    'import href from "./retro/skin.css?url";',
    "console.log(ready, href);",
  ].join("\n");
  const retro = { unstyled: ["fake-key"], css: "retro/skin.css" };
  const OPTIONS: OrzOptions = {
    contracts: [KIT],
    hash: false,
    skins: { retro },
  };
  const appWithSkin = (
    name: string,
    more: Record<string, string> = {},
    imports = IMPORTS,
  ) => app(name, "", { ...FILES, ...more }, imports);

  const resolving = (name: string, skins: OrzOptions["skins"]) =>
    resolveConfig(
      {
        root: fixture(name, SKIN),
        configFile: false,
        logLevel: "silent",
        plugins: [orz({ skins })],
      },
      "build",
    );

  it.each([
    [
      "a look there is none of",
      { retro: { unstyled: ["buton"], css: "retro/skin.css" } },
      `orz: unknown look "buton" in skins.retro.unstyled (looks: ${[...LOOKS].sort().join(", ")})`,
    ],
    [
      "a name no selector can hold as it is",
      { "retro desk": { unstyled: true, css: "retro/skin.css" } },
      'orz: skins has a skin named "retro desk"; use letters, digits, - and _',
    ],
    [
      "no name, which a root without a skin has",
      { "": { unstyled: true, css: "retro/skin.css" } },
      'orz: skins has a skin named ""; use letters, digits, - and _',
    ],
    [
      "a stylesheet that is not there",
      { retro: { unstyled: true, css: "src/retro/skin.css" } },
      "orz: skins.retro.css: no file at src/retro/skin.css",
    ],
  ])("stops the config on %s", async (_, skins, message) => {
    await expect(resolving("skin-config", skins)).rejects.toThrow(message);
  });

  it("takes its stylesheet's absolute path as well", async () => {
    const dir = fixture("skin-absolute", SKIN);
    await expect(
      resolving("skin-config", {
        retro: { unstyled: false, css: join(dir, "retro/skin.css") },
      }),
    ).resolves.toBeDefined();
  });

  it(
    "gates the looks it turns off, and scopes its own file, which it leaves apart from the page's",
    async () => {
      const out = await buildApp(appWithSkin("skin-build"), OPTIONS);
      const inside =
        ":where([data-skin=retro] *):not(:where([data-skin=retro] [data-skin]:not([data-skin=retro]) *))";
      for (const rule of [
        "@layer orz.context{.orz-fake-key{order:1}}",
        `.orz-fake-key:not(${inside}){order:2}`,
        ".orz-fake-note{order:3}",
        ".orz-fake-note{order:4}",
      ])
        expect(out.css).toContain(rule);

      const file = out.cssFiles.find((name) => name.startsWith("skin-"));
      expect(out.js).toContain(`/assets/${file}`);
      expect(out.html).not.toContain(file);
      const skin = readFileSync(
        join(FIXTURES, "skin-build/dist/assets", file ?? ""),
        "utf8",
      );
      // The minifier folds the statement into the layers that follow it, in its order.
      expect(skin).toMatch(
        /^@layer properties,theme,base,orz\.tokens,orz\.base,orz\.default,orz\.context;@layer components\{.*\}@layer utilities,orz-over;/,
      );
      expect(skin).toContain("[data-skin=retro]{--retro:1}");
      expect(skin).toContain(`.orz-fake-key${inside}{order:5}`);
      expect(skin).toContain(`.mine${inside}{order:6}`);
    },
    SLOW,
  );

  it(
    "gives its file the names of a hashed build",
    async () => {
      const { css } = await buildApp(appWithSkin("skin-hashed"), {
        ...OPTIONS,
        hash: true,
      });
      expect(css).toContain(`.${shortName("orz-fake-key")}:where([data-skin`);
      expect(css).not.toContain("orz-fake");
    },
    SLOW,
  );

  it("turns every look off with unstyled: true, and none with false", () => {
    const dir = fixture("skin-all", FILES);
    const file = join(dir, "node_modules/fake-orz/dist/css/fake-note.css");
    const read = (unstyled: boolean) =>
      transformCss(
        look("fake-note", "orz.default"),
        "serve",
        orz({ ...OPTIONS, skins: { retro: { ...retro, unstyled } } }),
        file,
      );
    expect(read(true)).toMatchObject({
      code: expect.stringContaining(".orz-fake-note:not("),
    });
    expect(read(false)).toBe(null);
  });

  it.each([
    [
      "orz, w",
      /^@layer orz\.tokens, orz\.base, orz\.default, orz\.context, w, orz-over;\n/,
    ],
    [false, /^@layer components \{/],
  ] satisfies [string | false, RegExp][])(
    "opens its file with the page's layer order, and none of another's: layers %j",
    async (layers, start) => {
      const dir = fixture("skin-layers", FILES);
      const plugins = orz({ ...OPTIONS, layers });
      await resolveConfig(
        { root: dir, configFile: false, logLevel: "silent", plugins },
        "serve",
      );
      const out = transformCss(
        "@layer components { .mine { color: blue } }",
        "serve",
        plugins,
        join(dir, "retro/skin.css"),
      ) as { code: string };
      expect(out.code).toMatch(start);
      expect(out.code.split("\n")[0]).not.toMatch(
        /\b(?:base|utilities)\b(?<!orz\.base)/,
      );
    },
  );

  it(
    "fails the build on a stylesheet that has the looks in one file",
    async () => {
      await expect(
        buildApp(
          appWithSkin("skin-all-css", {
            "app.css": '@import "fake-orz/all.css";\n',
          }),
          OPTIONS,
        ),
      ).rejects.toThrow(
        "orz: app.css holds the default looks in one file, so a skin cannot turn any off; take styles.css and all.css out and let each component bring its own",
      );
    },
    SLOW,
  );

  it("says so on the dev server too, and only where there is a skin", () => {
    const css = look("fake-key", "orz.default");
    expect(() => transformCss(css, "serve", orz(OPTIONS))).toThrow(
      "orz: app.css holds the default looks in one file",
    );
    expect(transformCss(css, "serve", orz({ contracts: [KIT] }))).toBe(null);
  });

  it(
    "fails the build where no script loads its file, which @import puts on every theme",
    async () => {
      await expect(
        buildApp(
          appWithSkin(
            "skin-imported",
            { "app.css": '@import "./retro/skin.css";\n' },
            'import "fake-orz";',
          ),
          OPTIONS,
        ),
      ).rejects.toThrow(
        "orz: skins.retro.css (retro/skin.css) was loaded by no script; import it from one, not with @import, or its rules draw on every theme",
      );
    },
    SLOW,
  );

  it(
    "changes nothing in an app that names none",
    async () => {
      const files = (dir: string) =>
        Object.fromEntries(
          readdirSync(join(dir, "dist"), { recursive: true })
            .map(String)
            .filter((file) => /\.(?:css|html|js|json)$/.test(file))
            .sort()
            .map((file) => [
              file,
              readFileSync(join(dir, "dist", file), "utf8"),
            ]),
        );
      const built = async (options: OrzOptions) => {
        const dir = appWithSkin("skin-none", {
          "app.css": '@import "fake-orz/all.css";\n',
        });
        await buildApp(dir, options);
        return files(dir);
      };
      const without = await built({ contracts: [KIT] });
      expect(Object.keys(without).length).toBeGreaterThan(3);
      expect(await built({ contracts: [KIT], skins: {} })).toEqual(without);
    },
    SLOW,
  );

  it(
    "is on the dev server as in the build, through the prebundled package too",
    async () => {
      const dir = appWithSkin("skin-dev");
      const server = await createServer({
        root: dir,
        configFile: false,
        logLevel: "silent",
        cacheDir: join(dir, ".vite"),
        server: { middlewareMode: true, ws: false },
        appType: "custom",
        plugins: [orz(OPTIONS)],
        optimizeDeps: { include: ["fake-orz"], noDiscovery: true },
      });
      try {
        const { client } = server.environments;
        await client.depsOptimizer?.init();
        await client.depsOptimizer?.scanProcessing;
        const read = async (url: string) =>
          (await client.transformRequest(url))?.code ?? "";
        const bundled = readFileSync(
          join(dir, ".vite/deps/fake-orz.js"),
          "utf8",
        );
        expect(bundled).toMatch(
          /^import "[^"]*\/fake-orz\/dist\/css\/fake-key\.css";$/m,
        );
        const css = "/node_modules/fake-orz/dist/css";
        expect(await read(`${css}/fake-key.css`)).toContain(
          ".orz-fake-key:not(:where(",
        );
        expect(await read(`${css}/fake-key.base.css`)).toContain(
          ".orz-fake-key {",
        );
        expect(await read(`${css}/fake-note.css`)).toContain(
          ".orz-fake-note {",
        );
        // What a `<link>` to the address `skin.css?url` gives is answered with.
        expect(await read("/retro/skin.css?direct")).toMatch(
          /^@layer properties[^;]*;[\s\S]*\.orz-fake-key:where\([\s\S]*\[data-skin="retro"\] \{ --retro: 1 \}/,
        );
        expect(await read("/retro/skin.css?url")).toContain(
          '"/retro/skin.css"',
        );
      } finally {
        await server.close();
      }
    },
    SLOW,
  );
});

describe("the layer order", () => {
  it("expands orz into its four layers, and ends with the one over the app's utilities", () => {
    expect(layerStatement()).toBe(
      "@layer properties, theme, base, orz.tokens, orz.base, orz.default, orz.context, components, utilities, orz-over;",
    );
    expect(layerStatement("reset, orz , app")).toBe(
      "@layer reset, orz.tokens, orz.base, orz.default, orz.context, app, orz-over;",
    );
    expect(layerStatement("orz, app, orz-over")).toBe(
      "@layer orz.tokens, orz.base, orz.default, orz.context, app, orz-over;",
    );
  });

  it(
    "is the first thing in <head>, unless layers is false",
    async () => {
      const out = await buildApp(app("layers", APP_CSS));
      expect(out.html).toMatch(
        new RegExp(
          `<head>\\s*<style>${layerStatement().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</style>`,
        ),
      );
      const off = await buildApp(app("layers-off", APP_CSS), {
        layers: false,
      });
      expect(off.html).not.toContain("<style>");
      expect(off.html).toMatch(/<head>\s*<meta charset/);
    },
    SLOW,
  );
});
