// @vitest-environment node
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { compile } from "@tailwindcss/node";
import {
  build,
  defaultClientConditions,
  defaultServerConditions,
  optimizeDeps,
  type Plugin,
  resolveConfig,
} from "vite";
import { afterEach, describe, expect, it } from "vitest";
import { LOOKS, type LookName, NAMES } from "../src/contract.ts";
import { shortName } from "../src/names/hash.ts";
import { layerStatement, type OrzOptions, orz } from "../src/vite/index.ts";

const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const SRC = fileURLToPath(new URL("../src", import.meta.url));
const FIXTURES = join(ROOT, ".tmp/ui533-vite-test");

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
  options?: OrzOptions,
): unknown {
  const plugin = orz(options).find(({ name }) => name === "orz:css");
  const hook = plugin?.transform as {
    handler(this: unknown, code: string, id: string): unknown;
  };
  return hook.handler.call(
    {
      environment: { config: { command } },
      error(message: string): never {
        throw new Error(message);
      },
    },
    code,
    "/app.css",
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

describe("names a stylesheet may not use", () => {
  it.each([
    [
      "an orz- class the contract does not hold",
      ".orz-buton { color: red }\n",
      "orz: .orz-buton is not in the @orz/ui contract (did you mean .orz-button?)",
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
      "orz: .orz-buton is not in the @orz/ui contract (did you mean .orz-button?)",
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
      /^orz: \.orz-but is not in the @orz\/ui contract \(did you mean \.orz-button\?\)$/,
    );
    expect(() => transformCss(".orz-zzzzzz { color: red }", "build")).toThrow(
      /^orz: \.orz-zzzzzz is not in the @orz\/ui contract$/,
    );
    expect(() =>
      transformCss(".orz-button--variant-gost { color: red }", "build"),
    ).toThrow("(did you mean .orz-button--variant-ghost?)");
  });

  it("leaves a sibling package's reserved names alone", () => {
    const css =
      '.orz-hex .orz-hex-cell, [class^="orz-hex-"], [class*=" orz-hex-"], .orz-button { color: red }';
    expect(transformCss(css, "build")).toEqual({
      code: `.orz-hex .orz-hex-cell, [class^="orz-hex-"], [class*=" orz-hex-"], .${shortName("orz-button")} { color: red }`,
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
      "orz: .orz-buton is not in the @orz/ui contract (did you mean .orz-button?)",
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
          plugins: [orz({ unstyled: [look] as unknown as LookName[] })],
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

describe("the layer order", () => {
  it("expands orz into its four layers", () => {
    expect(layerStatement()).toBe(
      "@layer properties, theme, base, orz.tokens, orz.base, orz.default, orz.context, components, utilities;",
    );
    expect(layerStatement("reset, orz , app")).toBe(
      "@layer reset, orz.tokens, orz.base, orz.default, orz.context, app;",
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
