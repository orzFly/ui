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
import { describe, expect, it } from "vitest";
import { shippedPseudos } from "../../../packages/ui/scripts/build-css.ts";
import { contractData } from "../../../packages/ui/scripts/contract-data.ts";
import { handedDown } from "../../../packages/ui/scripts/handed-down.ts";
import { skinLint } from "../../../packages/ui/src/cli/skin-lint.ts";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { coverageProblems } from "../drafting/coverage.ts";

const ROOT = join(import.meta.dirname, "../../..");
const SKIN = join(import.meta.dirname, "../drafting/skin");
const sheets = readdirSync(SKIN)
  .sort()
  .map((file) => ({
    file,
    path: join(SKIN, file),
    root: postcss.parse(readFileSync(join(SKIN, file), "utf8")),
  }));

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
  /** What orzui skin lint says of the skin's files as `edit` leaves them. */
  async function lint(edit = (css: string) => css) {
    const dir = mkdtempSync(join(ROOT, "node_modules/.cache-drafting-"));
    try {
      const pseudos = await Promise.all(
        CONTRACTS.map((contract) => shippedPseudos(contract.dir)),
      );
      const contracts = CONTRACTS.flatMap((contract, i) => {
        const file = join(dir, `${i}.json`);
        const data = contractData(contract, {
          pseudos: pseudos[i],
          handedDown: handedDown(),
        });
        writeFileSync(file, JSON.stringify(data));
        return ["--contract", file];
      });
      const files = sheets.map(({ file, path }) => {
        writeFileSync(join(dir, file), edit(readFileSync(path, "utf8")));
        return join(dir, file);
      });
      let said = "";
      const say = (text: string) => {
        said += text.replaceAll(`${dir}/`, "");
      };
      const code = await skinLint([...contracts, ...files], {
        out: say,
        err: say,
      });
      return { code, said };
    } finally {
      rmSync(dir, { recursive: true });
    }
  }

  it("passes orzui skin lint, which finds every ground it fills handed down", async () => {
    expect(await lint()).toEqual({ code: 0, said: "" });
  });

  it("is told by it of each part it would fill without", async () => {
    const { code, said } = await lint((css) =>
      css.replace(/^ *--orz-background:.*\n/gm, ""),
    );
    expect(code).toBe(0);
    expect(
      [...said.matchAll(/^ {2}\S+\.css:\d+:\d+ (.*?): --orz-background/gm)]
        .flatMap(([, parts = ""]) => parts.split(", "))
        .sort(),
    ).toEqual([
      ".orz-dialog-content",
      ".orz-dropdown-menu-content",
      ".orz-dropdown-menu-sub-content",
      ".orz-hover-card-content",
      ".orz-masthead",
      ".orz-pane--variant-sidebar",
      ".orz-pane-group",
      ".orz-popover-content",
      ".orz-query-box--panel-float .orz-query-box-panel",
      ".orz-select-content",
      ".orz-sheet-content",
    ]);
  });

  it("takes every colour from the theme and every size of type from its scale", () => {
    // `in oklab` names the space a mix is worked out in, `--orz-tag-blue` a token, and a colour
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
            !/^(?:var\(--(?:orz-text-[\w-]+|ds-field-text)\)|inherit|revert-layer)$/.test(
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
});
