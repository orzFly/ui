// The Drafting skin (drafting/): held to the contracts it is written against, to what a skin
// leaves to the base files, and to the theme. Whether it draws every look it turns off is for
// its build to say (drafting/coverage.ts); the check itself is tested here.
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import postcss, { type AnyNode, type Declaration, type Rule } from "postcss";
import selectorParser from "postcss-selector-parser";
import { describe, expect, it } from "vitest";
import { contractData } from "../../../packages/ui/scripts/contract-data.ts";
import { skinLint } from "../../../packages/ui/src/cli/skin-lint.ts";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { coverageProblems, landsOn } from "../drafting/coverage.ts";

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
  it("names only what the contracts hold", () => {
    const dir = mkdtempSync(join(ROOT, "node_modules/.cache-drafting-"));
    try {
      const contracts = CONTRACTS.flatMap((contract, i) => {
        const file = join(dir, `${i}.json`);
        writeFileSync(file, JSON.stringify(contractData(contract)));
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

  // On touch the hit area of a control is its ::after, which its base file draws: painted, it
  // would show as a block the size of a finger, and sized, it would stop taking the tap.
  it("draws nothing on a ::after a base file uses", () => {
    const partsWithAfter = (rule: Rule) => {
      let selector = rule.selector;
      for (
        let parent = rule.parent;
        parent;
        parent = parent.parent as typeof parent
      )
        if (parent.type === "rule")
          selector = selector.replaceAll("&", (parent as Rule).selector);
      return selectorParser()
        .astSync(selector)
        .nodes.filter((each) => /::?after\b/.test(String(each)))
        .flatMap((each) => landsOn(each, partNamed));
    };
    const used = new Set<string>();
    for (const { dir } of CONTRACTS) {
      const css = join(ROOT, dir, "src/css");
      for (const file of readdirSync(css))
        if (file.endsWith(".base.css"))
          postcss
            .parse(readFileSync(join(css, file), "utf8"))
            .walkRules((rule) => {
              for (const part of partsWithAfter(rule)) used.add(part);
            });
    }
    expect(used.size).toBeGreaterThan(20);
    expect(
      sheets.flatMap(({ file, root }) => {
        const found: string[] = [];
        root.walkRules((rule) => {
          if (partsWithAfter(rule).some((part) => used.has(part)))
            found.push(`${at(file, rule)} ${rule.selector}`);
        });
        return found;
      }),
    ).toEqual([]);
  });

  it("reads parts and states, never a slot, which production leaves out", () => {
    for (const { file, root } of sheets)
      root.walkRules((rule) => {
        expect(rule.selector, at(file, rule)).not.toContain("data-slot");
      });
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
