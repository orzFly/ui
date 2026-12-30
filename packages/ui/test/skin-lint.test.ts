// @vitest-environment node
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { contractData } from "../scripts/contract-data.ts";
import { handedDown } from "../scripts/handed-down.ts";
import { skinLint } from "../src/cli/skin-lint.ts";
import type { ContractInput } from "../src/vite/contracts.ts";
import type { PartPseudos } from "../src/vite/pseudos.ts";

const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const CLI = fileURLToPath(new URL("../src/cli/orzui.ts", import.meta.url));
const UI = CONTRACTS[0] as ContractInput;
const DIR = join(ROOT, ".tmp/ui533-vite-test/skin-lint");
const ALPHA: ContractInput = {
  package: "@orz/ui-alpha",
  CONTRACT: { "alpha-list": {} },
  LOOKS: ["alpha-list"],
  LOOK_OF: {},
};
/** ui-alpha's contract.json, its look having a token of its own. */
const alphaJson = () =>
  JSON.stringify(
    contractData(ALPHA, {
      tokens: new Map([["alpha-list", { "--alpha-gap": "3px" }]]),
    }),
  );

// Each case starts Node, some four times over, which on a busy machine outlasts the default.
vi.setConfig({ testTimeout: 30_000 });

beforeAll(() => {
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  writeFileSync(join(DIR, "contract.json"), JSON.stringify(contractData(UI)));
});
afterAll(() => {
  rmSync(DIR, { recursive: true, force: true });
});

/** Runs the command line from source in the fixture directory, as `node …/orzui.ts <args>`. */
function orzui(...args: string[]) {
  const run = spawnSync(process.execPath, [CLI, ...args], {
    cwd: DIR,
    encoding: "utf8",
  });
  return { code: run.status, out: run.stdout, err: run.stderr };
}

/** `orzui skin lint` against the contract of this source, on files written for the case. */
function lint(files: Record<string, string>) {
  for (const [file, text] of Object.entries(files))
    writeFileSync(join(DIR, file), text);
  return orzui(
    "skin",
    "lint",
    "--contract",
    "contract.json",
    ...Object.keys(files),
  );
}

describe("orzui skin lint", () => {
  it("passes a skin that keeps to the contract", () => {
    expect(contractData(UI).tokens).toContain("--orz-primary");
    const run = lint({
      "good.css": [
        "@layer app {",
        "  .orz-button {",
        "    background: var(--orz-primary);",
        "    color: var(--ink, black);",
        "    padding: var(--pad);",
        "  }",
        "  .orz-button--variant-ghost:hover { --ink: red; }",
        "  .orz-badge { border-width: var(--edge); }",
        "}",
        "",
      ].join("\n"),
      // A skin may declare a variable in one file and read it in another.
      "tokens.css": [
        ":root { --pad: 4px; }",
        "@property --edge { syntax: '<length>'; inherits: true; initial-value: 1px; }",
        "",
      ].join("\n"),
    });
    expect(run).toEqual({ code: 0, out: "", err: "" });
  });

  it("reports a misspelt modifier where it stands, with the contract name it is nearest", () => {
    const run = lint({
      "typo.css":
        ".orz-button { color: red }\n\n  .orz-button--variant-gost:hover {\n    color: blue;\n  }\n",
    });
    expect(run.code).toBe(1);
    expect(run.out).toBe(
      "typo.css:3:3 orz: .orz-button--variant-gost is in no contract this app has (@orz/ui) (did you mean .orz-button--variant-ghost?)\n",
    );
  });

  it("counts columns past a comment in a selector, and in an @scope prelude", () => {
    const run = lint({
      "columns.css": [
        ".orz-button /* the label */ .orz-butn { color: red }",
        "@scope /* a group */ (.panel, :is(.orz-buton-group)) to (.orz-button--size-sx) {",
        "  :scope { color: red }",
        "}",
        "",
      ].join("\n"),
    });
    expect(run.code).toBe(1);
    expect(run.out).toBe(
      [
        "columns.css:1:29 orz: .orz-butn is in no contract this app has (@orz/ui) (did you mean .orz-button?)",
        "columns.css:2:35 orz: .orz-buton-group is in no contract this app has (@orz/ui) (did you mean .orz-button-group?)",
        "columns.css:2:58 orz: .orz-button--size-sx is in no contract this app has (@orz/ui) (did you mean .orz-button--size-sm?)",
        "",
      ].join("\n"),
    );
  });

  it("reports a class read by its text", () => {
    const run = lint({
      "attribute.css":
        ".orz-button,\n.panel :is([class*=orz-]) { color: red }\n",
    });
    expect(run.code).toBe(1);
    expect(run.out).toBe(
      "attribute.css:2:12 orz: [class*=orz-] reads a class by its text, which is renamed in production; use the class selector\n",
    );
  });

  it("reports a part found by its data-slot, with the class to write for it", () => {
    const tabs = Object.keys(UI.CONTRACT).filter((part) =>
      part.startsWith("tabs-"),
    );
    const run = lint({
      "slot.css": [
        '.panel > [data-slot="button"]:hover,',
        ".orz-card :not([DATA-SLOT^=tabs-]) { color: red }",
        "@scope ([data-slot=card]) { :scope { color: red } }",
        "",
      ].join("\n"),
    });
    expect(run.code).toBe(1);
    expect(run.out).toBe(
      [
        'slot.css:1:10 orz: [data-slot="button"] finds a part by data-slot, which a production build does not write; use the class, .orz-button (in a script, sel("orz-button")); for an element of your own, write [data-slot="button"]:not(.orz-button)',
        `slot.css:2:16 orz: [DATA-SLOT^=tabs-] finds parts by data-slot, which a production build does not write; use the class, .orz-${tabs.slice(0, 3).join(", .orz-")} and ${tabs.length - 3} more (in a script, sel("orz-${tabs[0]}"))`,
        'slot.css:3:9 orz: [data-slot=card] finds a part by data-slot, which a production build does not write; use the class, .orz-card (in a script, sel("orz-card")); for an element of your own, write [data-slot=card]:not(.orz-card)',
        "",
      ].join("\n"),
    );
  });

  it("leaves a data-slot that is no part's, or that the selector says is the app's own", () => {
    const run = lint({
      "own-slot.css": [
        "[data-slot=my-panel], [data-slot^=my-], [data-slot] { color: red }",
        "[data-slot=card]:not(.orz-card) > p { color: red }",
        "p:not([data-slot=card]):not(.orz-card) { color: red }",
        "p:not([data-slot=card], .orz-card) { color: red }",
        ":is([data-slot=card], [data-slot=button]):not(.orz-card, .orz-button) { color: red }",
        "",
      ].join("\n"),
    });
    expect(run).toEqual({ code: 0, out: "", err: "" });
    // Of another element, the `:not()` says nothing of this one.
    const other = lint({
      "own-slot.css": [
        "[data-slot=card] > p:not(.orz-card) { color: red }",
        ":is([data-slot=card] p):not(.orz-card) { color: red }",
        "",
      ].join("\n"),
    });
    expect(other.code).toBe(1);
    expect(other.out.match(/^own-slot\.css:\d+:\d+/gm)).toEqual([
      "own-slot.css:1:1",
      "own-slot.css:2:5",
    ]);
  });

  describe("on a pseudo-element a base file draws", () => {
    const touch = { use: "hit-area", pointer: "coarse" } as const;
    const always = { use: "hit-area", pointer: "any" } as const;
    beforeAll(() => {
      writeFileSync(
        join(DIR, "pseudos.json"),
        JSON.stringify(
          contractData(UI, {
            pseudos: new Map<string, PartPseudos>([
              ["button", { "::after": touch }],
              ["toggle", { "::after": touch }],
              ["slider-thumb", { "::after": always }],
              [
                "nav-list-group-toggle",
                { "::after": { ...touch, when: ":not([data-icon-only])" } },
              ],
              [
                "media-marker",
                { "::after": { ...always, when: "[data-draggable]" } },
              ],
              ["kbd", { "::before": { use: "text", pointer: "any" } }],
              [
                "sheet-content",
                {
                  "::after": {
                    use: "ground",
                    pointer: "any",
                    when: '[data-over-keyboard]:not([data-state="closed"])',
                  },
                },
              ],
            ]),
          }),
        ),
      );
    });
    // In this process: a Node of its own for each case would take most of the file's time.
    const lintPseudos = async (...rules: string[]) => {
      const file = join(DIR, "hit.css");
      writeFileSync(file, `${rules.join("\n")}\n`);
      let out = "";
      let err = "";
      const code = await skinLint(
        ["--contract", join(DIR, "pseudos.json"), file],
        {
          out: (text) => {
            out += text.replaceAll(`${DIR}/`, "");
          },
          err: (text) => {
            err += text;
          },
        },
      );
      return { code, out, err };
    };

    it("reports what makes a hit area show, once a rule, and what to do instead", async () => {
      const run = await lintPseudos(
        '.orz-button::after { content: ""; width: 6px; background: red; border: 1px solid red }',
        ".mine :is(.orz-button--variant-ghost, .orz-toggle):hover:after { box-shadow: 0 0 1px red }",
        '.orz-button { &:hover { &::after { content: "→" } } }',
        ".orz-slider-thumb { &::after { @media (pointer: fine) { background: red } } }",
        '.orz-kbd::before { color: red; content: "" }',
      );
      expect(run.code).toBe(1);
      expect(run.out).toBe(
        [
          "hit.css:1:47 orz: background, border on .orz-button::after shows a hit area, which its base draws clear and on touch the size of a finger; draw on ::before, or in @media (pointer: fine)",
          "hit.css:2:66 orz: box-shadow on .orz-button::after, .orz-toggle::after shows a hit area, which its base draws clear and on touch the size of a finger; draw on ::before, or in @media (pointer: fine)",
          "hit.css:3:36 orz: content on .orz-button::after shows a hit area, which its base draws clear and on touch the size of a finger; draw on ::before, or in @media (pointer: fine)",
          "hit.css:4:57 orz: background on .orz-slider-thumb::after shows a hit area, which its base draws clear; draw on ::before",
          "hit.css:5:32 orz: content on .orz-kbd::before replaces the text its base writes there",
          "",
        ].join("\n"),
      );
    });

    it.each([
      [
        "what moves it, sizes it or shapes the pointer over it",
        '.orz-button::after { content: ""; inset: -4px; min-width: 3rem; border-radius: 4px; cursor: grab }',
      ],
      [
        "what clears it, or takes it away",
        ".orz-button::after { background: none; border: 0; outline: none } .orz-toggle::after { content: none }",
      ],
      [
        "the other pseudo-element, or a part without one",
        ".orz-button::before, .orz-badge::after { background: red }",
      ],
      [
        "another element, though it stands in the part",
        ".orz-button > span::after, .mine:not(.orz-button)::after { background: red }",
      ],
      [
        "a rule for a fine pointer, where it is there on touch alone",
        "@media (hover: hover) and (pointer: fine) { .orz-button::after { background: red } } @media not (pointer: coarse) { .orz-button { &::after { background: red } } }",
      ],
      [
        "the element its base leaves out",
        ".orz-nav-list-group-toggle[data-icon-only]::after, .orz-media-marker:not([data-draggable])::after { background: red }",
      ],
      [
        "the ground a base fills, a sheet's behind the keys (UI-785)",
        ".orz-sheet-content--side-bottom::after { background: red } .orz-sheet-content[data-over-keyboard]::after { background-color: red }",
      ],
      [
        "a colour for the text a base writes",
        ".orz-kbd::before { color: red; background: blue }",
      ],
    ])("leaves %s", async (_, css) => {
      expect(await lintPseudos(css)).toEqual({ code: 0, out: "", err: "" });
    });

    it.each([
      ["(pointer: fine), print"],
      ["not (pointer: fine)"],
      ["(pointer: fine) or (hover: hover)"],
      ["(hover: hover)"],
    ])(
      "reports a rule in @media %s, which a finger can meet",
      async (query) => {
        expect(
          (
            await lintPseudos(
              `@media ${query} { .orz-button::after { background: red } }`,
            )
          ).code,
        ).toBe(1);
      },
    );

    it("refuses a contract.json whose list it cannot read", () => {
      const contract = contractData(UI);
      Object.assign(contract.parts.button ?? {}, {
        pseudos: { "::after": "clear" },
      });
      writeFileSync(join(DIR, "odd-pseudos.json"), JSON.stringify(contract));
      writeFileSync(join(DIR, "hit.css"), ".orz-button { color: red }\n");
      expect(
        orzui("skin", "lint", "--contract", "odd-pseudos.json", "hit.css").code,
      ).toBe(2);
    });
  });

  describe("told which looks are off", () => {
    const HEAD =
      "\nParts of looks turned off that no file has a rule for. A part your app never shows needs none:\n";
    const PLUGIN = fileURLToPath(
      new URL("../src/vite/index.ts", import.meta.url),
    );
    const skin = join(DIR, "off.css");
    const run = (...args: string[]) => runBare(...args, skin);
    const runBare = async (...args: string[]) => {
      let out = "";
      let err = "";
      const code = await skinLint(
        args,
        {
          out: (text) => {
            out += text.replaceAll(`${DIR}/`, "");
          },
          err: (text) => {
            err += text.replaceAll(`${DIR}/`, "");
          },
        },
        { contract: join(DIR, "off.json"), cwd: DIR },
      );
      return { code, out, err };
    };
    const config = (name: string, text: string) => {
      const file = join(DIR, name);
      writeFileSync(
        file,
        `import { orz } from ${JSON.stringify(PLUGIN)};\n${text}\n`,
      );
      return file;
    };

    beforeAll(() => {
      const parts = Object.keys(UI.CONTRACT);
      const nothing = new Set(["card-action", "table-body"]);
      writeFileSync(
        join(DIR, "off.json"),
        JSON.stringify(
          contractData(UI, {
            drawn: new Set(parts.filter((part) => !nothing.has(part))),
          }),
        ),
      );
      writeFileSync(
        skin,
        [
          ".orz-card { &:hover { color: red } .orz-card-title { color: red } }",
          ".mine .orz-card-content > p, .orz-kbd { color: red }",
          ".orz-card-footer { /* bare on purpose */ }",
          "",
        ].join("\n"),
      );
    });

    it("names the parts without a rule, but for those their look draws nothing on, and passes", async () => {
      expect(await run("--unstyled", "card, kbd,label")).toEqual({
        code: 0,
        out: `${HEAD}  card: .orz-card-header, .orz-module-grid, .orz-module-marker\n  label: .orz-label\n`,
        err: "",
      });
      expect(await run("--unstyled=kbd")).toEqual({
        code: 0,
        out: "",
        err: "",
      });
      expect(await run()).toEqual({ code: 0, out: "", err: "" });
    });

    it("still fails on a problem, the reminder after it", async () => {
      const other = join(DIR, "off-typo.css");
      writeFileSync(other, ".orz-labl { color: red }\n");
      const { code, out } = await run("--unstyled=label", other);
      expect(code).toBe(1);
      expect(out).toMatch(
        /^off-typo\.css:1:1 orz: \.orz-labl is in no contract/,
      );
      expect(out.endsWith(`${HEAD}  label: .orz-label\n`)).toBe(true);
    });

    it("takes every look for `true`, as orz() does", async () => {
      const { out } = await run("--unstyled=true");
      expect(out).toContain("  label: .orz-label\n");
      expect(out).toContain("  button: .orz-button, .orz-field-button\n");
      expect(
        await run(
          "--config",
          config(
            "all.config.ts",
            "export default { plugins: [orz({ unstyled: true })] };",
          ),
        ),
      ).toEqual({ code: 0, out, err: "" });
    });

    it("reads them from the Vite config's orz(), wherever its plugins hold it", async () => {
      const file = config(
        "app.config.ts",
        `const OFF = ["label", "kbd"];
        export default async ({ command }: { command: string }) => ({
          plugins: [
            false,
            { name: "other" },
            Promise.resolve([[orz({ unstyled: command === "build" ? OFF : [] })]]),
          ],
        });`,
      );
      expect(await run("--config", file)).toEqual({
        code: 0,
        out: `${HEAD}  label: .orz-label\n`,
        err: "",
      });
      // A list on the command line stands in for the config's.
      expect((await run("--config", file, "--unstyled=kbd")).out).toBe("");
    });

    it("goes by the config's contracts and hash as well", async () => {
      const mine = join(DIR, "off-more.css");
      writeFileSync(
        mine,
        ".orz-alpha-list, .XXfZR, [data-slot=label] { color: red }\n",
      );
      expect((await run(mine)).code).toBe(1);
      expect(
        await run(
          "--config",
          config(
            "more.config.ts",
            `export default { plugins: [orz({ hash: false, contracts: [${JSON.stringify(ALPHA)}] })] };`,
          ),
          mine,
        ),
      ).toEqual({ code: 0, out: "", err: "" });
    });

    it("exits 2 on a look no contract has, and on a config it cannot read one from", async () => {
      const typo = await run("--unstyled=lable");
      expect(typo.code).toBe(2);
      expect(typo.err).toMatch(
        /^orz: unknown look "lable" in unstyled \(looks: avatar, /,
      );
      expect(
        await run(
          "--config",
          config("bare.config.ts", "export default { plugins: [] };"),
        ),
      ).toEqual({
        code: 2,
        out: "",
        err: "orzui: cannot read bare.config.ts: it has no orz() among its plugins\n",
      });
      const broken = await run(
        "--config",
        config("broken.config.ts", 'throw new Error("no API_URL");'),
      );
      expect(broken).toEqual({
        code: 2,
        out: "",
        err: "orzui: cannot read broken.config.ts: no API_URL\n",
      });
      const { code, err } = await run("--config=missing.config.ts");
      expect(code).toBe(2);
      expect(err).toMatch(/^orzui: cannot read missing\.config\.ts: /);
    });

    describe("by the skins of a Vite config", () => {
      const SKINS = join(DIR, "skinned/src");
      const skins = (name: string, options: string) =>
        config(
          name,
          `export default { root: "skinned", plugins: [orz(${options})] };`,
        );
      beforeAll(() => {
        mkdirSync(join(SKINS, "parts"), { recursive: true });
        const files = {
          "retro.css": [
            '@import url("https://fonts.example/a.css");',
            '@import "tailwindcss" source(none);',
            '@import "./parts/kbd.css" layer(components);',
            "@import url(parts/tokens.css);",
            ".orz-label { padding: var(--retro-pad) }",
          ],
          "parts/kbd.css": [
            // Back round to the file that brought it, which is read once.
            '@import "../retro.css";',
            ".orz-kbd { color: red }",
          ],
          "parts/tokens.css": [":root { --retro-pad: 1px }"],
          "plain.css": [".orz-card { color: red }", ".orz-labl { color: red }"],
        };
        for (const [file, lines] of Object.entries(files))
          writeFileSync(join(SKINS, file), `${lines.join("\n")}\n`);
      });

      it("checks one with the files it imports, for the looks off under it", async () => {
        const file = skins(
          "one.config.ts",
          '{ skins: { retro: { unstyled: ["label", "kbd"], css: "src/retro.css" } } }',
        );
        expect(await runBare("--config", file)).toEqual({
          code: 0,
          out: "",
          err: "",
        });
        // The looks off for every theme are the skin's to draw too.
        const more = skins(
          "more-off.config.ts",
          '{ unstyled: ["badge"], skins: { retro: { unstyled: ["kbd"], css: "src/retro.css" } } }',
        );
        expect(await runBare("--config", more)).toEqual({
          code: 0,
          out: `${HEAD}  badge: .orz-badge\n`,
          err: "",
        });
      });

      it("checks each of several apart, under its name, and fails when one does", async () => {
        const file = skins(
          "two.config.ts",
          `{ skins: {
            retro: { unstyled: ["label"], css: "src/retro.css" },
            plain: { unstyled: ["kbd"], css: ${JSON.stringify(join(SKINS, "plain.css"))} },
          } }`,
        );
        const { code, out, err } = await runBare("--config", file);
        expect({ code, err }).toEqual({ code: 1, err: "" });
        expect(out).toMatch(
          /^retro\nplain\nskinned\/src\/plain\.css:2:1 orz: \.orz-labl is in no contract/,
        );
        expect(out.endsWith(`${HEAD}  kbd: .orz-kbd\n`)).toBe(true);
      });

      it("leaves them where files are given", async () => {
        const file = skins(
          "files.config.ts",
          '{ unstyled: ["label"], skins: { retro: { unstyled: true, css: "src/none.css" } } }',
        );
        expect(await run("--config", file)).toEqual({
          code: 0,
          out: `${HEAD}  label: .orz-label\n`,
          err: "",
        });
      });

      it("exits 2 where there are none, one names a look there is none of, or a file is missing", async () => {
        const none = await runBare("--config", skins("none.config.ts", "{}"));
        expect(none.code).toBe(2);
        expect(none.err).toContain("Usage: orzui skin lint");
        const typo = await runBare(
          "--config",
          skins(
            "typo.config.ts",
            '{ skins: { retro: { unstyled: ["lable"], css: "src/retro.css" } } }',
          ),
        );
        expect(typo.code).toBe(2);
        expect(typo.err).toMatch(
          /^orz: unknown look "lable" in skins\.retro\.unstyled \(looks: /,
        );
        const gone = await runBare(
          "--config",
          skins(
            "gone.config.ts",
            '{ skins: { retro: { unstyled: true, css: "src/none.css" } } }',
          ),
        );
        expect(gone.code).toBe(2);
        expect(gone.err).toMatch(
          /^orzui: cannot read skinned\/src\/none\.css: ENOENT/,
        );
      });
    });
  });

  describe("on a part filled without its ground handed down", () => {
    const HEAD =
      "\nParts filled without handing the colour down: what stands in one draws on the ground round it. Set the token to the fill, or to `inherit` where the two are one colour:\n";
    const run = async (css: string, contract = "grounds.json") => {
      const file = join(DIR, "ground.css");
      writeFileSync(file, css);
      let out = "";
      let err = "";
      const code = await skinLint(["--contract", join(DIR, contract), file], {
        out: (text) => {
          out += text.replaceAll(`${DIR}/`, "");
        },
        err: (text) => {
          err += text;
        },
      });
      return { code, out, err };
    };
    beforeAll(() => {
      writeFileSync(
        join(DIR, "grounds.json"),
        JSON.stringify(contractData(UI, { handedDown: handedDown() })),
      );
    });

    it("names it at the fill, with the other tokens its look sets there, and passes", async () => {
      expect(
        await run(
          [
            ":is(.orz-card, .orz-dialog-content) { background: var(--orz-card) }",
            ".orz-pane--variant-sidebar { background: var(--orz-sidebar) }",
            ".orz-masthead { color: red; background: var(--orz-card) }",
            ".orz-popover-content { --orz-background: var(--orz-popover); background: var(--orz-popover) }",
            "",
          ].join("\n"),
        ),
      ).toEqual({
        code: 0,
        out: `${HEAD}${[
          "  ground.css:1:39 .orz-card: --orz-background",
          "  ground.css:1:39 .orz-dialog-content: --orz-background (its look sets --orz-color-current, --orz-color-raised, --orz-color-raised-hover, --orz-muted-foreground too)",
          "  ground.css:2:30 .orz-pane--variant-sidebar: --orz-background (its look sets --orz-accent, --orz-accent-foreground, --orz-color-groove too)",
          "  ground.css:3:29 .orz-masthead: --orz-background (its look sets --orz-color-groove too)",
        ].join("\n")}\n`,
        err: "",
      });
    });

    it("still fails on a problem, the reminder after it", async () => {
      const { code, out } = await run(
        ".orz-card { background: var(--crad) }\n",
      );
      expect(code).toBe(1);
      expect(out).toMatch(/^ground\.css:1:25 var\(--crad\) has no fallback/);
      expect(
        out.endsWith(`${HEAD}  ground.css:1:13 .orz-card: --orz-background\n`),
      ).toBe(true);
    });

    it("says nothing by a contract.json written before it listed them, and refuses an odd list", async () => {
      const css = ".orz-card { background: var(--orz-card) }\n";
      expect(await run(css, "contract.json")).toEqual({
        code: 0,
        out: "",
        err: "",
      });
      const odd = contractData(UI);
      Object.assign(odd.looks.card ?? {}, { handsDown: ["--orz-background"] });
      writeFileSync(join(DIR, "odd-grounds.json"), JSON.stringify(odd));
      expect((await run(css, "odd-grounds.json")).code).toBe(2);
    });
  });

  it("reports a var() with no fallback that neither the contract nor the skin declares", () => {
    const run = lint({
      "vars.css": [
        ".orz-button {",
        "  color: var(--orz-primary);",
        "  background: var(--fill, white);",
        "  border-color: var(--nope);",
        "  --mine: 1px;",
        "  padding: var(--mine) var( --also-nope );",
        "}",
        "",
      ].join("\n"),
    });
    expect(run.code).toBe(1);
    expect(run.out).toBe(
      [
        "vars.css:4:17 var(--nope) has no fallback and is neither a contract token nor declared in these files",
        "vars.css:6:24 var(--also-nope) has no fallback and is neither a contract token nor declared in these files",
        "",
      ].join("\n"),
    );
  });

  it("takes a look's own token for a contract token", () => {
    writeFileSync(
      join(DIR, "own-tokens.json"),
      JSON.stringify(
        contractData(UI, { tokens: new Map([["button", { "--x": "3px" }]]) }),
      ),
    );
    writeFileSync(
      join(DIR, "own.css"),
      ".orz-button { padding: var(--x); margin: var(--y); }\n",
    );
    const run = orzui(
      "skin",
      "lint",
      "--contract",
      "own-tokens.json",
      "own.css",
    );
    expect(run.code).toBe(1);
    expect(run.out).toBe(
      "own.css:1:42 var(--y) has no fallback and is neither a contract token nor declared in these files\n",
    );
    writeFileSync(join(DIR, "own.css"), ".orz-button { padding: var(--x); }\n");
    expect(
      orzui("skin", "lint", "--contract", "own-tokens.json", "own.css"),
    ).toEqual({ code: 0, out: "", err: "" });
  });

  it("checks against every --contract given, and those alone", () => {
    writeFileSync(join(DIR, "alpha.json"), alphaJson());
    writeFileSync(
      join(DIR, "two.css"),
      ".orz-alpha-list .orz-button { gap: var(--alpha-gap); color: var(--orz-primary) }\n",
    );
    expect(
      orzui(
        "skin",
        "lint",
        "--contract",
        "contract.json",
        "--contract=alpha.json",
        "two.css",
      ),
    ).toEqual({ code: 0, out: "", err: "" });
    const alone = orzui("skin", "lint", "--contract", "alpha.json", "two.css");
    expect(alone.code).toBe(1);
    expect(alone.out).toBe(
      [
        "two.css:1:17 orz: .orz-button is in no contract this app has (@orz/ui-alpha)",
        "two.css:1:61 var(--orz-primary) has no fallback and is neither a contract token nor declared in these files",
        "",
      ].join("\n"),
    );
  });

  it("knows ui-hex's parts by its contract alone, and none of them by its text", () => {
    const hex = CONTRACTS.find((each) => each.package === "@orz/ui-hex");
    writeFileSync(
      join(DIR, "hex.json"),
      JSON.stringify(contractData(hex as ContractInput)),
    );
    writeFileSync(
      join(DIR, "dump.css"),
      '.orz-hex .orz-hex-cell { color: red }\n[class*=" orz-hex-"] { color: red }\n',
    );
    const byText =
      'dump.css:2:1 orz: [class*=" orz-hex-"] reads a class by its text, which is renamed in production; use the class selector\n';
    const both = orzui(
      "skin",
      "lint",
      "--contract=contract.json",
      "--contract=hex.json",
      "dump.css",
    );
    expect(both).toEqual({ code: 1, out: byText, err: "" });
    const alone = orzui("skin", "lint", "--contract=contract.json", "dump.css");
    expect(alone.code).toBe(1);
    expect(alone.out).toContain(
      "dump.css:1:10 orz: .orz-hex-cell is in no contract this app has (@orz/ui)",
    );
    expect(alone.out).toContain(byText);
  });

  it("finds the contracts of the packages the current directory's package.json reaches", async () => {
    const app = join(DIR, "app");
    const alpha = join(app, "node_modules/@orz/ui-alpha");
    mkdirSync(join(alpha, "dist"), { recursive: true });
    mkdirSync(join(app, "src"));
    writeFileSync(
      join(app, "package.json"),
      JSON.stringify({ dependencies: { "@orz/ui-alpha": "^1.0.0" } }),
    );
    writeFileSync(
      join(alpha, "package.json"),
      JSON.stringify({
        name: "@orz/ui-alpha",
        exports: { "./contract.json": "./dist/contract.json" },
      }),
    );
    const skin = join(app, "src/skin.css");
    writeFileSync(
      skin,
      ".orz-alpha-list, .orz-button { gap: var(--alpha-gap) }\n.orz-alpha-lst { gap: 0 }\n",
    );
    // In this process: run from source, the command has no contract.json of @orz/ui's beside it.
    const run = async () => {
      let out = "";
      let err = "";
      const code = await skinLint(
        [skin],
        {
          out: (text) => {
            out += text;
          },
          err: (text) => {
            err += text;
          },
        },
        { contract: join(DIR, "contract.json"), cwd: join(app, "src") },
      );
      return { code, out, err };
    };
    expect(await run()).toEqual({
      code: 2,
      out: "",
      err: "orz: @orz/ui-alpha is installed without its contract (dist/contract.json); build it, or pass --contract <path> for each contract\n",
    });
    writeFileSync(join(alpha, "dist/contract.json"), alphaJson());
    expect(await run()).toEqual({
      code: 1,
      out: `${skin}:2:1 orz: .orz-alpha-lst is in no contract this app has (@orz/ui, @orz/ui-alpha) (did you mean .orz-alpha-list?)\n`,
      err: "",
    });
  });

  it("reports a class of the skin's own that a production build would collide with", () => {
    const run = lint({ "short.css": ".XXfZR { color: red }\n" });
    expect(run.code).toBe(1);
    expect(run.out).toBe(
      "short.css:1:1 orz: .XXfZR is a short name orz gives orz-button; rename this class\n",
    );
  });

  it("exits 2 on a stylesheet that does not parse", () => {
    const run = lint({ "broken.css": ".orz-button {\n  color: red;\n" });
    expect(run.code).toBe(2);
    expect(run.out).toBe("");
    expect(run.err).toBe("broken.css:1:1 Unclosed block\n");
  });

  it("exits 2 without a contract to read, saying how to get one", () => {
    writeFileSync(join(DIR, "plain.css"), ".orz-button { color: red }\n");
    const run = orzui("skin", "lint", "plain.css");
    expect(run.code).toBe(2);
    expect(run.err).toMatch(
      /^orzui: no contract at .*contract\.json; build @orz\/ui first, or pass --contract <path>\n$/,
    );
  });

  it("exits 2 on a --contract that is not a contract.json, naming the file", () => {
    writeFileSync(join(DIR, "plain.css"), ".orz-button { color: red }\n");
    writeFileSync(join(DIR, "odd.json"), '{ "names": {} }\n');
    expect(
      orzui("skin", "lint", "--contract", "odd.json", "plain.css"),
    ).toEqual({
      code: 2,
      out: "",
      err: "orz: odd.json is not a contract.json (one has a package, names, looks and tokens)\n",
    });
    const missing = orzui(
      "skin",
      "lint",
      "--contract",
      "none.json",
      "plain.css",
    );
    expect(missing.code).toBe(2);
    expect(missing.err).toMatch(
      /^orz: cannot read the contract none\.json: ENOENT/,
    );
  });

  it("exits 2 with no file to check", () => {
    const run = orzui("skin", "lint", "--contract", "contract.json");
    expect(run.code).toBe(2);
    expect(run.err).toContain("Usage: orzui skin lint");
  });
});

describe("orzui", () => {
  it("lists its commands and exits 2 without one, or with one it does not know", () => {
    for (const args of [[], ["skin"], ["skin", "fmt"], ["paint"]]) {
      const run = orzui(...args);
      expect(run.code).toBe(2);
      expect(run.out).toBe("");
      expect(run.err).toContain("Usage: orzui <command>");
      expect(run.err).toContain("[--contract <path>]… [<file.css>…]");
    }
  });

  it("prints its usage and exits 0 for --help", () => {
    const run = orzui("--help");
    expect(run.code).toBe(0);
    expect(run.out).toContain("[--contract <path>]… [<file.css>…]");
    const lintHelp = orzui("skin", "lint", "--help");
    expect(lintHelp.code).toBe(0);
    expect(lintHelp.out).toContain("Usage: orzui skin lint");
  });
});
