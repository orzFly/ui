// @vitest-environment node
// The Drafting skin (drafting/): held to the contracts it is written against, by orzui skin lint,
// and to the theme. Whether it draws every look it turns off is for its build to say
// (drafting/coverage.ts); the check itself is tested here.
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import postcss, { type AnyNode, type Declaration } from "postcss";
import selectorParser from "postcss-selector-parser";
import { describe, expect, it } from "vitest";
import { shippedPseudos } from "../../../packages/ui/scripts/build-css.ts";
import { contractData } from "../../../packages/ui/scripts/contract-data.ts";
import { skinLint } from "../../../packages/ui/src/cli/skin-lint.ts";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { coverageProblems, landsOn } from "../drafting/coverage.ts";
import { UNSTYLED } from "../drafting/unstyled.ts";
import { handedDown, handedDownIn, landings } from "../scripts/handed-down.ts";

const ROOT = join(import.meta.dirname, "../../..");
const SKIN = join(import.meta.dirname, "../drafting/skin");
const sheets = readdirSync(SKIN)
  .sort()
  .map((file) => ({
    file,
    path: join(SKIN, file),
    root: postcss.parse(readFileSync(join(SKIN, file), "utf8")),
  }));

const partNamed = (name: string) =>
  name.startsWith("orz-")
    ? name.slice("orz-".length).split("--")[0]
    : undefined;

const at = (file: string, node: AnyNode) =>
  `${file}:${node.source?.start?.line}`;

const declarations = (read: (decl: Declaration) => boolean) =>
  sheets.flatMap(({ file, root }) => {
    const found: string[] = [];
    root.walkDecls((decl) => {
      if (read(decl)) found.push(`${at(file, decl)} ${decl}`);
    });
    return found;
  });

describe("the Drafting skin", () => {
  it("passes orzui skin lint", async () => {
    const dir = mkdtempSync(join(ROOT, "node_modules/.cache-drafting-"));
    try {
      const pseudos = await Promise.all(
        CONTRACTS.map((contract) => shippedPseudos(contract.dir)),
      );
      const contracts = CONTRACTS.flatMap((contract, i) => {
        const file = join(dir, `${i}.json`);
        writeFileSync(
          file,
          JSON.stringify(contractData(contract, undefined, pseudos[i])),
        );
        return ["--contract", file];
      });
      let said = "";
      const say = (text: string) => {
        said += text;
      };
      const code = skinLint([...contracts, ...sheets.map(({ path }) => path)], {
        out: say,
        err: say,
      });
      expect(said).toBe("");
      expect(code).toBe(0);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it("hands down what the looks it turns off do, wherever it fills the same part", () => {
    // The bar is the sheet's own paper, which the pane group round it hands down.
    const onPaper = [".orz-masthead"];
    const rules = sheets.flatMap(({ root }) => {
      const found: { on: string[]; fills: boolean }[] = [];
      root.walkRules((rule) => {
        found.push({
          on: selectorParser()
            .astSync(rule.selector)
            .nodes.flatMap((selector) =>
              landings(selector).map(({ on }) => on),
            ),
          fills: rule.some(
            (node) =>
              node.type === "decl" &&
              /^background(?:-color)?$/.test(node.prop) &&
              !/^(?:none|transparent|revert-layer)$/.test(node.value),
          ),
        });
      });
      return found;
    });
    const skin = postcss.parse(
      sheets.map(({ root }) => root.toString()).join("\n"),
    );
    const asked: string[] = [];
    const missing: string[] = [];
    for (const { look, on, tokens } of handedDown()) {
      if (!(UNSTYLED as readonly string[]).includes(look)) continue;
      const contract = CONTRACTS.find(({ LOOKS }) => LOOKS.includes(look));
      if (!contract) throw new Error(`${look} is in no contract`);
      const given = handedDownIn(skin, contract, look);
      for (const part of on) {
        if (onPaper.includes(part)) continue;
        if (!rules.some((rule) => rule.fills && rule.on.includes(part)))
          continue;
        asked.push(part);
        const set = given.flatMap((row) =>
          row.on.includes(part) ? row.tokens : [],
        );
        for (const token of tokens)
          if (!set.includes(token)) missing.push(`${part} ${token}`);
      }
    }
    expect(missing).toEqual([]);
    expect(asked).toContain(".orz-pane-group");
    expect(asked).toContain(".orz-dialog-content");
  });

  it("takes every colour from the theme and every size of type from its scale", () => {
    // `in oklab` names the space a mix is worked out in, `--tag-blue` a token, and a colour
    // worked out `from` another is that one's.
    expect(
      declarations(({ value }) =>
        /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(|\b(?:white|black|gr[ae]y|red|blue)\b/i.test(
          value.replace(/\bin oklab\b|--[\w-]+|\boklch\(\s*from\b/g, ""),
        ),
      ),
    ).toEqual([]);
    expect(
      declarations(
        ({ prop, value }) =>
          (prop === "font-size" &&
            !/^(?:var\(--(?:text-[\w-]+|ds-field-text)\)|inherit|revert-layer)$/.test(
              value,
            )) ||
          (prop === "font" && value !== "inherit"),
      ),
    ).toEqual([]);
  });
});

describe("what a skin's build checks", () => {
  const right = {
    unstyled: ["toolbar", "button"],
    lookOf: new Map([
      ["toolbar", "toolbar"],
      ["toolbar-search", "toolbar"],
      ["button", "button"],
      ["frame-bar", "frame"],
      ["hex-encoding", "hex"],
    ]),
    loaded: new Set(["toolbar", "button", "frame", "hex"]),
    skin: [
      { at: "keys.css:1", parts: ["toolbar-search"] },
      { at: "keys.css:2", parts: ["button"] },
      // The page's own frame.
      { at: "page.css:1", parts: [] },
    ],
    defaults: new Set(["frame", "hex"]),
  };

  it("passes a skin that draws what it turns off", () => {
    expect(coverageProblems(right)).toEqual([]);
  });

  it("takes a part whose look is on where the element is also one whose look is off", () => {
    const skin = [
      ...right.skin,
      { at: "viewers.css:3", parts: ["toolbar", "frame-bar"] },
    ];
    expect(coverageProblems({ ...right, skin })).toEqual([]);
  });

  it("names each problem, all at once", () => {
    expect(
      coverageProblems({
        ...right,
        unstyled: ["toolbar", "button", "slider"],
        skin: [
          { at: "keys.css:1", parts: ["toolbar-search"] },
          { at: "keys.css:41", parts: ["hex-encoding"] },
        ],
        defaults: new Set(["toolbar", "hex"]),
      }),
    ).toEqual([
      'drafting: keys.css:41 draws "hex-encoding", but the "hex" look is on; turn it off, or start from a part whose look is off',
      'drafting: the output draws "toolbar" in orz.default, though its look is off; a stylesheet brings the default looks back',
      'drafting: "button" is off and the skin draws none of its parts; draw it, or take it out of unstyled.ts',
      'drafting: unstyled.ts lists "slider", which no page loads',
      'drafting: "slider" is off and the skin draws none of its parts; draw it, or take it out of unstyled.ts',
    ]);
  });

  it("reads what a rule lands on from its last compound that names a part", () => {
    const of = (selector: string) =>
      landsOn(selectorParser().astSync(selector).nodes[0], partNamed);
    expect(of(".orz-toolbar .orz-button--size-sm > svg")).toEqual(["button"]);
    expect(of(".orz-toolbar.orz-frame-bar")).toEqual(["toolbar", "frame-bar"]);
    expect(of(":is(.orz-toolbar .orz-button, .orz-toggle):hover")).toEqual([
      "button",
      "toggle",
    ]);
    expect(of(".orz-pane:not(.orz-toolbar):has(> .orz-button)")).toEqual([
      "pane",
    ]);
    expect(of(".page > span")).toEqual([]);
  });
});
