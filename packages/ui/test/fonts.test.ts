// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import * as fontkit from "fontkit";
import { describe, expect, it } from "vitest";

// The faces fonts.css ships, read as a browser gets them: the woff2 files and the rules naming
// them. scripts/fonts/ writes both; these hold what the library leans on.

// Not `new URL(…, import.meta.url)`: under happy-dom `URL` is the window's class, which
// node:fs refuses as a file URL.
const PACKAGE = join(import.meta.dirname, "..");
const FONTS = join(PACKAGE, "fonts");
const require = createRequire(join(PACKAGE, "package.json"));

function codepoints(spec: string): Set<number> {
  const out = new Set<number>();
  for (const part of spec.split(",")) {
    const [a, b = a] = part.trim().replace(/^U\+/i, "").split("-");
    for (let cp = Number.parseInt(a, 16); cp <= Number.parseInt(b, 16); cp++)
      out.add(cp);
  }
  return out;
}

interface Rule {
  name: string;
  file: string;
  weight: string;
  style: string;
  range: Set<number>;
  body: string;
}

/** A generated stylesheet's rules, each with the comment naming it, as fontsource writes them. */
function rules(css: string): Rule[] {
  const text = readFileSync(join(FONTS, css), "utf8");
  return [...text.matchAll(/\/\* ([\w-]+) \*\/\s*@font-face \{([^}]*)\}/g)].map(
    ([, name, body]) => {
      const prop = (key: string) =>
        new RegExp(`${key}:\\s*([^;]+);`).exec(body)?.[1].trim() ?? "";
      return {
        name,
        file: /url\("\.\/([^"]+)"\)/.exec(body)?.[1] ?? "",
        weight: prop("font-weight"),
        style: prop("font-style"),
        range: codepoints(prop("unicode-range")),
        body,
      };
    },
  );
}

// The tables fontkit parses but does not type.
interface Coverage {
  version: number;
  glyphs?: number[];
  rangeRecords?: { start: number; end: number; startCoverageIndex: number }[];
}
interface SingleSubst {
  version: number;
  coverage: Coverage;
  deltaGlyphID?: number;
  // restructure's lazy array
  substitute?: { get(index: number): number };
}
interface Tables {
  GSUB?: {
    featureList: { tag: string; feature: { lookupListIndexes: number[] } }[];
    lookupList: {
      get(i: number): { lookupType: number; subTables: SingleSubst[] };
    };
  };
  GDEF?: {
    glyphClassDef?: {
      version: number;
      startGlyph?: number;
      classValueArray?: number[];
      classRangeRecord?: { start: number; end: number; class: number }[];
    };
  };
  italicAngle: number;
  "OS/2": { typoAscender: number; typoDescender: number; typoLineGap: number };
}

type Font = fontkit.Font & Tables;

const cache = new Map<string, Font>();
/** A font file, at a weight for a variable one. */
function open(path: string, wght?: number): Font {
  const key = `${path}@${wght}`;
  let font = cache.get(key);
  if (font === undefined) {
    font = fontkit.create(readFileSync(path)) as Font;
    if (wght !== undefined) font = font.getVariation({ wght }) as Font;
    cache.set(key, font);
  }
  return font;
}

/** The characters a file maps to a glyph; fontkit lists cmap's 0xFFFF end marker too. */
const charactersOf = (font: Font) =>
  font.characterSet.filter((cp) => font.glyphForCodePoint(cp).id !== 0);

function glyphClass(font: Font, id: number): number {
  const def = font.GDEF?.glyphClassDef;
  if (def === undefined) return 0;
  if (def.version === 1) {
    return def.classValueArray?.[id - (def.startGlyph ?? 0)] ?? 0;
  }
  return (
    def.classRangeRecord?.find((r) => r.start <= id && id <= r.end)?.class ?? 0
  );
}

/** What a feature's single substitutions turn the glyph `id` into. */
function substituted(font: Font, tag: string, id: number): number | undefined {
  const gsub = font.GSUB;
  const feature = gsub?.featureList.find((f) => f.tag === tag);
  for (const index of feature?.feature.lookupListIndexes ?? []) {
    const lookup = gsub?.lookupList.get(index);
    if (lookup?.lookupType !== 1) continue;
    for (const table of lookup.subTables) {
      const { coverage } = table;
      let at = -1;
      if (coverage.version === 1) at = coverage.glyphs?.indexOf(id) ?? -1;
      else {
        const range = coverage.rangeRecords?.find(
          (r) => r.start <= id && id <= r.end,
        );
        if (range) at = range.startCoverageIndex + id - range.start;
      }
      if (at < 0) continue;
      if (table.version === 1) return id + (table.deltaGlyphID ?? 0);
      return table.substitute?.get(at);
    }
  }
  return undefined;
}

type Point = [number, number];

/** A glyph's contours as their on- and off-curve points, unslanted by the face's italic angle. */
function contours(font: Font, id: number, unslant = true): Point[][] {
  const slant = unslant ? Math.tan((-font.italicAngle * Math.PI) / 180) : 0;
  const out: Point[][] = [];
  for (const { command, args } of font.getGlyph(id).path.commands) {
    if (command === "moveTo") out.push([]);
    for (let i = 0; i + 1 < args.length; i += 2) {
      out.at(-1)?.push([args[i] - args[i + 1] * slant, args[i + 1]]);
    }
  }
  return out;
}

/** A glyph's straight edges, unslanted by the face's italic angle. */
function straights(font: Font, id: number): [Point, Point][] {
  const slant = Math.tan((-font.italicAngle * Math.PI) / 180);
  const upright = (x = 0, y = 0): Point => [x - y * slant, y];
  const out: [Point, Point][] = [];
  let start: Point = [0, 0];
  let at: Point = [0, 0];
  for (const { command, args } of font.getGlyph(id).path.commands) {
    if (command === "moveTo") {
      start = at = upright(args[0], args[1]);
    } else if (command === "closePath") {
      out.push([at, start]);
      at = start;
    } else {
      const end = upright(args.at(-2), args.at(-1));
      if (command === "lineTo") out.push([at, end]);
      at = end;
    }
  }
  return out;
}

/** The longest straight edge of a glyph lying level at height `y`, give or take a unit. */
function levelAt(font: Font, id: number, y: number): number {
  const lengths = straights(font, id)
    .filter(([a, b]) => Math.abs(a[1] - y) <= 1 && Math.abs(b[1] - y) <= 1)
    .map(([a, b]) => Math.abs(b[0] - a[0]));
  return Math.max(0, ...lengths);
}

/** The width of a glyph's ink, unslanted. */
function inkWidth(font: Font, id: number): number {
  const xs = contours(font, id)
    .flat()
    .map(([x]) => x);
  return Math.max(...xs) - Math.min(...xs);
}

/**
 * Whether a zero's slash runs from top left to bottom right: its ring and the two counters the
 * slash cuts it into, the upper of which reaches lowest on the right of the ring's middle.
 */
function reverseSlashed(font: Font, id: number): boolean {
  const shapes = contours(font, id);
  if (shapes.length !== 3) return false;
  const xs = (shape: Point[]) => shape.map(([x]) => x);
  const width = (shape: Point[]) =>
    Math.max(...xs(shape)) - Math.min(...xs(shape));
  const [ring, ...counters] = [...shapes].sort((a, b) => width(b) - width(a));
  const middle = (Math.min(...xs(ring)) + Math.max(...xs(ring))) / 2;
  const meanY = (shape: Point[]) =>
    shape.reduce((sum, [, y]) => sum + y, 0) / shape.length;
  const [upper] = counters.sort((a, b) => meanY(b) - meanY(a));
  const lowest = upper.reduce((low, point) =>
    point[1] < low[1] ? point : low,
  );
  return lowest[0] > middle;
}

const OPENMONO = rules("openmono.css");
const NOTO_CSS = ["wght.css", "wght-italic.css"]
  .map((css) =>
    readFileSync(
      require.resolve(`@fontsource-variable/noto-sans/${css}`),
      "utf8",
    ),
  )
  .join("\n");
const ATKINSON = rules("atkinson-hyperlegible-next-ui.css");
const FONTSOURCE = [
  "latin",
  "latin-ext",
  "vietnamese",
  "greek",
  "greek-ext",
  "cyrillic",
  "cyrillic-ext",
];
const SYMBOLS = ["arrows", "box", "controls", "symbols"];
const rangeOf = (rule: Rule) => /^openmono-(.+)-\d+-\w+$/.exec(rule.name)?.[1];

describe("OpenMono", () => {
  const files = OPENMONO.map((rule) => ({
    rule,
    font: open(join(FONTS, rule.file)),
  }));

  it("ships six styles across fontsource's seven ranges and four of symbols", () => {
    const styles = new Set(OPENMONO.map((r) => `${r.weight} ${r.style}`));
    expect([...styles].sort()).toEqual([
      "400 italic",
      "400 normal",
      "500 normal",
      "600 normal",
      "700 italic",
      "700 normal",
    ]);
    const ranges = new Set(OPENMONO.map(rangeOf));
    expect([...ranges].sort()).toEqual([...FONTSOURCE, ...SYMBOLS].sort());
  });

  it("draws every glyph one cell wide, and a combining mark or a joiner none", () => {
    for (const { rule, font } of files) {
      const chars = new Map<number, number[]>();
      for (const cp of charactersOf(font)) {
        const id = font.glyphForCodePoint(cp).id;
        chars.set(id, [...(chars.get(id) ?? []), cp]);
      }
      // ZWJ and ZWNJ, which a browser never draws, and the soft hyphen, drawn a cell wide where
      // a line breaks at it.
      const format = (id: number) =>
        (chars.get(id) ?? []).length > 0 &&
        (chars.get(id) ?? []).every((cp) =>
          /\p{Cf}/u.test(String.fromCodePoint(cp)),
        );
      for (let id = 1; id < font.numGlyphs; id++) {
        const glyph = font.getGlyph(id);
        if (glyph.path.commands.length === 0) continue;
        const widths =
          glyphClass(font, id) === 3 ? [0] : format(id) ? [0, 600] : [600];
        expect(widths, `${rule.file} glyph ${id}`).toContain(
          glyph.advanceWidth,
        );
      }
    }
    // Every outline of 66 files: 1.5 s alone, past the default 5 s beside the whole suite.
  }, 30_000);

  it.each(["→", "…", "—", "●", "⌘", "⏎", "⌫"])(
    "draws %s, two cells wide by default, in one",
    (char) => {
      const cp = char.codePointAt(0) ?? 0;
      const holding = files.filter(
        ({ rule, font }) =>
          rule.weight === "400" &&
          rule.style === "normal" &&
          charactersOf(font).includes(cp),
      );
      expect(holding.length).toBeGreaterThan(0);
      for (const { font } of holding) {
        expect(font.glyphForCodePoint(cp).advanceWidth).toBe(600);
      }
    },
  );

  it("joins nothing, and keeps no feature that brings another zero back", () => {
    for (const { rule, font } of files) {
      const tags = new Set(font.GSUB?.featureList.map((f) => f.tag));
      for (const tag of [
        "calt",
        "dlig",
        "NWID",
        "WWID",
        "zero",
        "cv01",
        "onum",
      ]) {
        expect(tags.has(tag), `${rule.file} ${tag}`).toBe(false);
      }
    }
  });

  it("slashes its zero from top left to bottom right, as numerator and denominator too", () => {
    const latin = files.filter(({ rule }) => rangeOf(rule) === "latin");
    expect(latin).toHaveLength(6);
    for (const { rule, font } of latin) {
      const zero = font.glyphForCodePoint(0x30).id;
      expect(reverseSlashed(font, zero), rule.file).toBe(true);
      for (const tag of ["numr", "dnom"]) {
        const sub = substituted(font, tag, zero);
        expect(sub, `${rule.file} ${tag}`).toBeDefined();
        expect(sub).not.toBe(zero);
        expect(reverseSlashed(font, sub ?? 0), `${rule.file} ${tag}`).toBe(
          true,
        );
      }
    }
  });

  it("keeps its symbol ranges apart from each other and from fontsource's", () => {
    const regular = OPENMONO.filter(
      (r) => r.weight === "400" && r.style === "normal",
    );
    const taken = new Set(
      regular
        .filter((r) => FONTSOURCE.includes(rangeOf(r) ?? ""))
        .flatMap((r) => [...r.range]),
    );
    const seen = new Set<number>();
    for (const rule of regular.filter((r) =>
      SYMBOLS.includes(rangeOf(r) ?? ""),
    )) {
      for (const cp of rule.range) {
        expect(taken.has(cp), `${rule.name} U+${cp.toString(16)}`).toBe(false);
        expect(seen.has(cp), `${rule.name} U+${cp.toString(16)}`).toBe(false);
        seen.add(cp);
      }
    }
    expect(seen.size).toBeGreaterThan(0);
  });
});

describe("Atkinson Hyperlegible Next UI", () => {
  const styles = ["normal", "italic"] as const;
  const cut = (name: string, style: string, wght?: number) => {
    const rule = ATKINSON.find(
      (r) => r.name === `atkinson-hyperlegible-next-ui-${name}-${style}`,
    );
    if (rule === undefined) throw new Error(`no ${name} ${style}`);
    return open(join(FONTS, rule.file), wght);
  };

  it.each(styles)(
    "covers every character Noto Sans's latin and latin-ext rules send their files, once (%s)",
    (style) => {
      const files = ["latin", "latin-ext", "rare"].map((name) =>
        cut(name, style),
      );
      const seen = new Map<number, number>();
      for (const font of files) {
        for (const cp of charactersOf(font))
          seen.set(cp, (seen.get(cp) ?? 0) + 1);
      }
      const twice = [...seen].filter(([, n]) => n > 1).map(([cp]) => cp);
      // The two marks fontsource's latin and latin-ext ranges both name.
      expect(twice.sort()).toEqual([0x304, 0x308]);
      for (const subset of ["latin", "latin-ext"]) {
        const name = `noto-sans-${subset}-wght-${style}`;
        const noto = open(
          require.resolve(`@fontsource-variable/noto-sans/files/${name}.woff2`),
        );
        // What its rule sends it: the file maps a few characters more.
        const start = NOTO_CSS.indexOf(`/* ${name} */`);
        const range = codepoints(
          /unicode-range: ([^;]+);/.exec(NOTO_CSS.slice(start))?.[1] ?? "",
        );
        expect(start).toBeGreaterThanOrEqual(0);
        const missing = charactersOf(noto).filter(
          (cp) => range.has(cp) && !seen.has(cp),
        );
        expect(missing.map((cp) => cp.toString(16))).toEqual([]);
      }
    },
  );

  it.each(styles)(
    "claims what text holds and nothing draws, so no browser fetches Noto's latin file for it (%s)",
    (style) => {
      const font = cut("latin", style);
      const id = (cp: number) => font.glyphForCodePoint(cp).id;
      // A line break or a tab in running text, which WebKit looks up as a character.
      for (const cp of [0x09, 0x0a, 0x0d]) expect(id(cp)).toBe(id(0x20));
      expect(id(0xad)).toBe(id(0x2d));
      const start = NOTO_CSS.indexOf(`/* noto-sans-latin-wght-${style} */`);
      const format = [
        ...codepoints(
          /unicode-range: ([^;]+);/.exec(NOTO_CSS.slice(start))?.[1] ?? "",
        ),
      ].filter((cp) => cp !== 0xad && /\p{Cf}/u.test(String.fromCodePoint(cp)));
      // ZWSP, ZWJ and ZWNJ, the bidi controls, the word joiner, the BOM.
      expect(format).toEqual(expect.arrayContaining([0x200b, 0x200d, 0xfeff]));
      for (const cp of [0x00, ...format]) {
        const glyph = font.glyphForCodePoint(cp);
        expect(glyph.id, `U+${cp.toString(16)}`).not.toBe(0);
        expect(glyph.advanceWidth, `U+${cp.toString(16)}`).toBe(0);
        expect(glyph.path.commands, `U+${cp.toString(16)}`).toEqual([]);
      }
    },
  );

  it.each([400, 700])(
    "builds ĉ, ǚ and ḍ on Atkinson's own c, u and d at %i",
    (wght) => {
      for (const style of styles) {
        const ext = cut("latin-ext", style, wght);
        const latin = cut("latin", style, wght);
        for (const [accented, base] of [
          ["ĉ", "c"],
          ["ǚ", "u"],
          ["ḍ", "d"],
        ]) {
          const glyph = ext.glyphForCodePoint(accented.codePointAt(0) ?? 0);
          const letter = latin.glyphForCodePoint(base.codePointAt(0) ?? 0);
          expect(glyph.path.toSVG()).toContain(letter.path.toSVG());
          expect(glyph.advanceWidth).toBe(letter.advanceWidth);
        }
      }
    },
  );

  it("draws Noto Sans's letters at Atkinson's weights and x-height", () => {
    for (const style of styles) {
      const eng = 0x14b;
      expect(
        cut("rare", style, 700).glyphForCodePoint(eng).advanceWidth,
      ).not.toBe(cut("rare", style, 400).glyphForCodePoint(eng).advanceWidth);
      // Round, so it overshoots the x-height as Atkinson's o does.
      const schwa = cut("rare", style, 400).glyphForCodePoint(0x259).bbox.maxY;
      const o = cut("latin", style, 400).glyphForCodePoint(0x6f).bbox.maxY;
      expect(Math.abs(schwa - o) / o).toBeLessThan(0.02);
    }
  });

  it.each([400, 700])(
    "writes the 3 with a flat top, as OpenMono does, the tabular 3 and ³ too, at %i",
    (wght) => {
      for (const style of styles) {
        const font = cut("latin", style, wght);
        const three = font.glyphForCodePoint(0x33);
        const tabular = substituted(font, "tnum", three.id);
        expect(tabular, style).toBeDefined();
        // The superior's bar tops out with ¹'s flag.
        const flag = font.glyphForCodePoint(0xb9).bbox.maxY;
        for (const [id, top] of [
          [three.id, font.capHeight],
          [tabular ?? 0, font.capHeight],
          [font.glyphForCodePoint(0xb3).id, flag],
        ]) {
          const bar = levelAt(font, id, top);
          expect(bar / inkWidth(font, id), `${style} ${id}`).toBeGreaterThan(
            0.85,
          );
        }
        if (wght === 400) expect(three.advanceWidth, style).toBe(576);
      }
    },
  );

  it.each([400, 700])("draws its arrows to its minus at %i", (wght) => {
    for (const style of styles) {
      const font = cut("latin", style, wght);
      const minus = font.glyphForCodePoint(0x2212).bbox;
      const thickness = minus.maxY - minus.minY;
      // The shaft at its tail, the points furthest from the head; upright in the italic too.
      const right = contours(
        font,
        font.glyphForCodePoint(0x2192).id,
        false,
      ).flat();
      const tail = Math.min(...right.map(([x]) => x));
      const ys = right
        .filter(([x]) => Math.abs(x - tail) < 1)
        .map(([, y]) => y);
      expect(
        Math.abs(Math.max(...ys) - Math.min(...ys) - thickness),
      ).toBeLessThanOrEqual(1);
      const up = font.glyphForCodePoint(0x2191).bbox;
      expect(up.minY).toBe(0);
      expect(up.maxY).toBe(font.capHeight);
      // The head grows with the stroke, but never past the baseline: at 700 it reaches it.
      const head = font.glyphForCodePoint(0x2192).bbox;
      const tall = head.maxY - head.minY;
      if (wght === 400) {
        const arms = 0.1696 * font.capHeight + thickness * (0.5 + Math.SQRT1_2);
        expect(Math.abs(tall - 2 * arms)).toBeLessThanOrEqual(1);
      }
      expect(head.minY).toBeGreaterThanOrEqual(0);
      if (wght === 700) expect(head.minY).toBeLessThanOrEqual(1);
      expect(Math.abs(up.maxX - up.minX - tall)).toBeLessThanOrEqual(1);
    }
  });

  it.each([200, 800])("draws ↵ and ⏎ to its arrows at %i", (wght) => {
    for (const style of styles) {
      const rule = ATKINSON.find(
        (r) => r.name === `atkinson-hyperlegible-next-ui-latin-${style}`,
      );
      expect(rule?.range.has(0x21b5)).toBe(true);
      expect(rule?.range.has(0x23ce)).toBe(true);
      const font = cut("latin", style, wght);
      const minus = font.glyphForCodePoint(0x2212).bbox;
      const thickness = minus.maxY - minus.minY;
      // ↵'s tail turns up into a stroke as thick as the minus, to the cap height.
      const ret = font.glyphForCodePoint(0x21b5);
      const top = contours(font, ret.id, false)
        .flat()
        .filter(([, y]) => Math.abs(y - font.capHeight) < 1)
        .map(([x]) => x);
      expect(ret.bbox.maxY).toBe(font.capHeight);
      expect(
        Math.abs(Math.max(...top) - Math.min(...top) - thickness),
      ).toBeLessThanOrEqual(1);
      // ⏎ is drawn in outline: a contour inside another.
      const shapes = contours(
        font,
        font.glyphForCodePoint(0x23ce).id,
        false,
      ).map((shape) => {
        const xs = shape.map(([x]) => x);
        const ys = shape.map(([, y]) => y);
        return [
          Math.min(...xs),
          Math.min(...ys),
          Math.max(...xs),
          Math.max(...ys),
        ];
      });
      expect(shapes).toHaveLength(2);
      const [outer, inner] = shapes.sort((a, b) => a[0] - b[0]);
      expect(inner[0]).toBeGreaterThan(outer[0]);
      expect(inner[1]).toBeGreaterThan(outer[1]);
      expect(inner[2]).toBeLessThan(outer[2]);
      expect(inner[3]).toBeLessThan(outer[3]);
    }
  });

  it("names itself apart from fontsource's Atkinson", () => {
    for (const rule of ATKINSON) {
      expect(open(join(FONTS, rule.file)).familyName).toBe(
        "Atkinson Hyperlegible Next UI",
      );
    }
  });

  it("is drawn at 105% and leaves the line box to the face", () => {
    expect(ATKINSON).toHaveLength(6);
    for (const rule of ATKINSON) {
      expect(rule.body).toContain("size-adjust: 105%;");
      expect(rule.body).not.toMatch(
        /ascent-override|descent-override|line-gap-override/,
      );
      expect(rule.weight).toBe("200 800");
    }
  });
});

describe("the stand-ins", () => {
  const STAND_INS = rules("standins.css");
  const SOURCES = JSON.parse(
    readFileSync(join(PACKAGE, "../../scripts/fonts/sources.json"), "utf8"),
  );
  const { arial, consolas } = SOURCES.standIns;
  const percent = (rule: Rule, key: string) =>
    Number(new RegExp(`${key}: ([\\d.]+)%`).exec(rule.body)?.[1]) / 100;
  const standIn = (face: string, weight: number, style = "normal") => {
    const rule = STAND_INS.find((r) => r.name === `${face}-${weight}-${style}`);
    if (rule === undefined) throw new Error(`no ${face} ${weight} ${style}`);
    return rule;
  };
  /** Arial's letters in em, at a scale. */
  const arialAt = (weight: number, scale: number) => (text: string) => {
    const widths = weight < 600 ? arial.regular : arial.bold;
    let sum = 0;
    for (const ch of text) sum += widths[ch.charCodeAt(0) - 0x20];
    return (scale * sum) / arial.unitsPerEm;
  };
  /** Atkinson's, as its own rule scales it. */
  const atkinsonAt = (weight: number, style = "normal") => {
    const rule = ATKINSON.find(
      (r) => r.name === `atkinson-hyperlegible-next-ui-latin-${style}`,
    );
    if (rule === undefined) throw new Error(`no latin ${style}`);
    const font = open(join(FONTS, rule.file), weight);
    const scale = percent(rule, "size-adjust");
    return (text: string) => {
      let sum = 0;
      for (const ch of text)
        sum += font.glyphForCodePoint(ch.charCodeAt(0)).advanceWidth;
      return (scale * sum) / font.unitsPerEm;
    };
  };

  // The docs site's own prose, as it stands, not the letter counts the sizes were worked out from.
  const GUIDELINES = join(PACKAGE, "../../apps/docs/src/content/guidelines");
  const PROSE = readdirSync(GUIDELINES, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".mdx"))
    .flatMap((file) =>
      readFileSync(join(GUIDELINES, file), "utf8").split(/\n\n+/),
    )
    .filter((block) => /^[A-Z][a-z]/.test(block))
    .map((block) => block.replace(/[^\x20-\x7e]+/g, " ").trim());

  /** The lines a paragraph takes in a column so many em wide. */
  function lines(text: string, column: number, width: (t: string) => number) {
    let count = 1;
    let at = 0;
    for (const word of text.split(/\s+/)) {
      const w = width(word);
      if (at > 0 && at + width(" ") + w > column) {
        count++;
        at = w;
      } else at += (at > 0 ? width(" ") : 0) + w;
    }
    return count;
  }

  it("run as wide as Atkinson at every weight, in prose", () => {
    const text = PROSE.join(" ");
    for (const weight of [400, 500, 600, 700])
      for (const style of ["normal", "italic"]) {
        const scale = percent(
          standIn("atkinson", weight, style),
          "size-adjust",
        );
        const ratio =
          arialAt(weight, scale)(text) / atkinsonAt(weight, style)(text);
        expect(Math.abs(ratio - 1), `${weight} ${style}`).toBeLessThan(0.005);
      }
  });

  // The guard on what a reader sees: each line a paragraph gains or loses as the face arrives
  // moves everything below it by one.
  it.each([
    ["a desk's column", 37],
    ["a phone's", 22],
  ])("wrap paragraphs where Atkinson does, in %s", (_, column) => {
    const real = atkinsonAt(400);
    const off = (width: (text: string) => number) =>
      PROSE.map(
        (text) => lines(text, column, width) - lines(text, column, real),
      );
    const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
    const matched = off(
      arialAt(400, percent(standIn("atkinson", 400), "size-adjust")),
    );
    const total = sum(PROSE.map((text) => lines(text, column, real)));
    expect(total).toBeGreaterThan(1000);
    expect(Math.abs(sum(matched)) / total).toBeLessThan(0.01);
    // Arial as it comes, for the scale of what is matched away.
    expect(Math.abs(sum(off(arialAt(400, 1)))) / total).toBeGreaterThan(0.02);
  });

  it("give Consolas OpenMono's cell", () => {
    for (const [weight, style] of [
      [400, "normal"],
      [700, "normal"],
      [400, "italic"],
      [700, "italic"],
    ] as const) {
      const scale = percent(standIn("openmono", weight, style), "size-adjust");
      expect((scale * consolas.advance) / consolas.unitsPerEm).toBeCloseTo(
        0.6,
        4,
      );
    }
  });

  it("have the line box of the face they stand for", () => {
    for (const rule of STAND_INS) {
      const scale = percent(rule, "size-adjust");
      const [face, size] = rule.name.startsWith("openmono")
        ? [open(join(FONTS, "openmono/OpenMono-Regular-latin.woff2")), 1]
        : [
            open(
              join(FONTS, "atkinson-hyperlegible-next-ui/latin-normal.woff2"),
            ),
            1.05,
          ];
      // Of the size the browser has already adjusted.
      const os2 = face["OS/2"];
      for (const [key, part] of [
        ["ascent-override", os2.typoAscender],
        ["descent-override", -os2.typoDescender],
        ["line-gap-override", os2.typoLineGap],
      ] as const) {
        expect(
          Math.abs(
            scale * percent(rule, key) - (size * part) / face.unitsPerEm,
          ),
          `${rule.name} ${key}`,
        ).toBeLessThan(0.001);
      }
    }
  });

  it("draw nothing the face itself would not", () => {
    for (const rule of STAND_INS) {
      const range = rule.name.startsWith("openmono")
        ? OPENMONO.find((r) => r.name === "openmono-latin-400-normal")?.range
        : ATKINSON.find(
            (r) =>
              r.name === `atkinson-hyperlegible-next-ui-latin-${rule.style}`,
          )?.range;
      expect([...rule.range], rule.name).toEqual([...(range ?? [])]);
    }
  });

  it("come from the machine alone, under a name of their own", () => {
    expect(readFileSync(join(PACKAGE, "fonts.css"), "utf8")).toContain(
      '@import "./fonts/standins.css";',
    );
    for (const { body } of STAND_INS) {
      expect(body).toMatch(/src: local\(/);
      expect(body).not.toContain("url(");
      expect(body).toMatch(
        /font-family: "(Atkinson Hyperlegible Next UI|OpenMono) Fallback";/,
      );
    }
  });
});

describe("the font stylesheets", () => {
  const files: string[] = JSON.parse(
    readFileSync(join(PACKAGE, "package.json"), "utf8"),
  ).files;

  it("ship the files they name", () => {
    expect(files).toContain("fonts");
    for (const rule of [...OPENMONO, ...ATKINSON]) {
      expect(existsSync(join(FONTS, rule.file)), rule.file).toBe(true);
    }
  });

  it("name every character each file draws in its unicode-range", () => {
    for (const rule of [...OPENMONO, ...ATKINSON]) {
      const outside = charactersOf(open(join(FONTS, rule.file))).filter(
        (cp) => !rule.range.has(cp),
      );
      expect(outside, rule.file).toEqual([]);
    }
  });

  it("load nothing from the machine", () => {
    for (const css of ["openmono.css", "atkinson-hyperlegible-next-ui.css"]) {
      expect(readFileSync(join(FONTS, css), "utf8")).not.toContain("local(");
    }
  });
});
