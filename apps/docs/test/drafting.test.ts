// @vitest-environment node
// The Drafting skin (drafting/): held to the looks it turns off, to the contracts it is written
// against, by orzui skin lint, and to the theme.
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
import {
  compileCss,
  ownTokens,
  shippedPseudos,
} from "../../../packages/ui/scripts/build-css.ts";
import { contractData } from "../../../packages/ui/scripts/contract-data.ts";
import { handedDown } from "../../../packages/ui/scripts/handed-down.ts";
import { skinLint } from "../../../packages/ui/src/cli/skin-lint.ts";
import { lookIn } from "../../../packages/ui/src/names/shape.ts";
import {
  flatSelector,
  landsOn,
} from "../../../packages/ui/src/vite/selectors.ts";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { UNSTYLED } from "../drafting/unstyled.ts";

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

describe("the looks the Drafting skin turns off", () => {
  const lookOf = new Map(
    CONTRACTS.flatMap((contract) =>
      Object.keys(contract.CONTRACT).map((part): [string, string] => [
        part,
        lookIn(contract, part),
      ]),
    ),
  );
  const off = new Set<string>(UNSTYLED);
  /** Where each rule on a part stands, and the looks of the parts it lands on. */
  const drawn = sheets.flatMap(({ file, root }) => {
    const found: { at: string; looks: string[] }[] = [];
    root.walkRules((rule) => {
      for (const each of selectorParser().astSync(flatSelector(rule)).nodes) {
        const looks = landsOn(each).map((part) => lookOf.get(part) ?? part);
        if (looks.length > 0)
          found.push({ at: `${at(file, rule)} ${each}`.trim(), looks });
      }
    });
    return found;
  });

  it("are each drawn by it, or their parts would stand bare", () => {
    const looks = new Set(drawn.flatMap((each) => each.looks));
    expect(UNSTYLED.filter((look) => !looks.has(look))).toEqual([]);
  });

  it("are all it draws, or a part would be drawn twice", () => {
    // An element of two parts is the skin's to draw where one of them is.
    expect(
      drawn
        .filter(({ looks }) => !looks.some((look) => off.has(look)))
        .map((each) => each.at),
    ).toEqual([]);
  });
});

describe("the Drafting skin", () => {
  it("is every stylesheet beside index.css, each imported by it once", () => {
    const index = sheets.find(({ file }) => file === "index.css");
    const imported: string[] = [];
    index?.root.walkAtRules("import", ({ params }) => {
      imported.push(params.replace(/^"\.\/|"$/g, ""));
    });
    expect(imported.sort()).toEqual(
      sheets.map(({ file }) => file).filter((file) => file !== "index.css"),
    );
  });

  /** The tokens a look's base file declares for itself, which a skin may read, by look. */
  async function lookTokens(dir: string) {
    const source = join(ROOT, dir, "src/css");
    const files = readdirSync(source).filter(
      (file) =>
        file.endsWith(".base.css") &&
        readFileSync(join(source, file), "utf8").includes(
          "@layer orz.tokens {",
        ),
    );
    return new Map(
      await Promise.all(
        files.map(
          async (file) =>
            [
              file.replace(/\.base\.css$/, ""),
              ownTokens(await compileCss(join(source, file))),
            ] as const,
        ),
      ),
    );
  }

  /** What orzui skin lint says of the skin's files as `edit` leaves them. */
  async function lint(edit = (css: string) => css) {
    const dir = mkdtempSync(join(ROOT, "node_modules/.cache-drafting-"));
    try {
      const pseudos = await Promise.all(
        CONTRACTS.map((contract) => shippedPseudos(contract.dir)),
      );
      const tokens = await Promise.all(
        CONTRACTS.map((contract) => lookTokens(contract.dir)),
      );
      const contracts = CONTRACTS.flatMap((contract, i) => {
        const file = join(dir, `${i}.json`);
        const data = contractData(contract, {
          pseudos: pseudos[i],
          tokens: tokens[i],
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
      ".orz-attachment-list--variant-card",
      ".orz-attachment-list--variant-frame",
      ".orz-dialog-content",
      ".orz-dropdown-menu-content",
      ".orz-dropdown-menu-sub-content",
      ".orz-empty-state--orientation-vertical",
      ".orz-frame",
      ".orz-hover-card-content",
      ".orz-masthead",
      ".orz-pane--variant-sidebar",
      ".orz-pane--variant-statusbar",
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

// A contrast theme paints every fill the page's own colour and draws no gradient and no shadow. What
// the skin says by one of those alone, contrast.css says again by a line or in a colour it leaves.
describe("the Drafting skin in a contrast theme", () => {
  const CONTRAST = "contrast.css";
  const spelled = (selector: string) =>
    selector
      .replace(/\s+/g, " ")
      .replace(/([(>]) /g, "$1 ")
      .replace(/\( /g, "(")
      .replace(/ \)/g, ")")
      .trim();
  /** Each selector of a file's rules by itself, with what the rule says. */
  const rulesOf = (read: (file: string) => boolean) =>
    sheets
      .filter(({ file }) => read(file))
      .flatMap(({ file, root }) => {
        const found: { at: string; subject: string; says: string }[] = [];
        root.walkRules((rule) => {
          const says = rule.nodes
            .filter((node) => node.type === "decl")
            .map(({ prop, value }) => `${prop}: ${value.replace(/\s+/g, " ")}`)
            .join("; ");
          for (const each of selectorParser().astSync(flatSelector(rule)).nodes)
            found.push({
              at: at(file, rule),
              subject: spelled(`${each}`),
              says,
            });
        });
        return found;
      });
  const contrast = new Map(
    rulesOf((file) => file === CONTRAST).map(({ subject, says }) => [
      subject,
      says,
    ]),
  );

  /** What may go: nothing is told by it that is not told beside it. */
  const LET_GO: Record<string, string> = {
    ".orz-board": "the squared paper under the columns",
    ".orz-table-container[data-fill]": "the squared paper past the last row",
    ".page": "the ruler's strokes, whose figures stay",
  };

  it("draws every mark that is a gradient, or a pseudo-element's fill", () => {
    const marks = rulesOf((file) => file !== CONTRAST).filter(
      ({ subject, says }) => {
        const [, fill = ""] =
          /(?:^|; )background(?:-image)?: ([^;]+)/.exec(says) ?? [];
        return (
          /gradient\(|--ds-(?:centre|phantom|grip|grid)/.test(fill) ||
          (/::(?:before|after)$/.test(subject) &&
            fill !== "" &&
            !/^(?:none|transparent)$/.test(fill))
        );
      },
    );
    expect(marks.length).toBeGreaterThan(12);
    expect(
      marks
        .filter(({ subject }) => !contrast.has(subject) && !(subject in LET_GO))
        .map((each) => `${each.at} ${each.subject}`),
    ).toEqual([]);
    const drawn = new Set(marks.map(({ subject }) => subject));
    expect(Object.keys(LET_GO).filter((each) => !drawn.has(each))).toEqual([]);
  });

  it.each([
    [
      "the place you are",
      ".orz-nav-list-link[aria-current]::before",
      "background: Highlight",
    ],
    [
      "the open row",
      '.orz-table-body > .orz-table-row[aria-current="true"]',
      "outline: 3px solid Highlight",
    ],
    ["the choice made", ".orz-radio-group-indicator", "background: Highlight"],
    [
      "a segment inked in",
      '.orz-segmented-control-item[aria-pressed="true"]',
      "background: Highlight",
    ],
    [
      "a key that stays on",
      '.orz-toggle[data-state="on"]',
      "background: Highlight",
    ],
    [
      "the option lit in a list",
      ".orz-select-item:focus",
      "outline: 1px solid",
    ],
    [
      "the option lit in a query box",
      '.orz-query-box-option[aria-selected="true"]',
      "outline: 1px solid",
    ],
    [
      "the box of a tooltip",
      ":is(.orz-avatar-badge, .orz-board-ghost-count, .orz-tooltip-content)",
      "border: 1px solid",
    ],
  ])("shows %s", (_, subject, says) => {
    expect(contrast.get(subject)).toContain(says);
  });

  it("does all of it under the query alone, and in no colour but the theme's", () => {
    const { root } = sheets.find(({ file }) => file === CONTRAST) ?? {};
    root?.walkRules((rule) => {
      const query = rule.parent;
      expect(
        query?.type === "atrule" && "params" in query && query.params,
      ).toBe("(forced-colors: active)");
    });
    for (const says of contrast.values()) expect(says).not.toContain("var(");
  });
});
