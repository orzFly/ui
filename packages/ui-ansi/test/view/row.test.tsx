import { WRAP_MARKER, WRAP_MARKER_FORCED } from "@orz/ui/lib/wrap-hang";
import { render } from "@testing-library/react";
import type { CSSProperties } from "react";
import { describe, expect, it } from "vitest";
import { rulesOf } from "../../../ui/test/cascade.ts";
import { compiledParts } from "../../../ui/test/compiled-selectors.ts";
import { drawnInDocument } from "../../../ui/test/in-document.ts";
import { partCascaded } from "../../../ui/test/part-css.ts";
import {
  detectLevel,
  LEVEL_INHERITED,
  LEVELS,
  levelCode,
} from "../../src/parse/levels.ts";
import { parseAnsi } from "../../src/parse/parser.ts";
import { AnsiRow, type AnsiRowProps } from "../../src/view/row.tsx";
import { createStyleCache } from "../../src/view/run-style.ts";

function renderLine(
  source: string,
  props: Partial<AnsiRowProps> & { detect?: boolean } = {},
) {
  const { lines, styles } = parseAnsi(source);
  const line = lines[0];
  const cache = createStyleCache(styles);
  const styleOf = (id: number): CSSProperties => cache(id, false);
  const { detect, ...rest } = props;
  const match = detect ? detectLevel(line.text) : undefined;
  const { container } = render(
    <AnsiRow
      lineIndex={0}
      line={line}
      from={0}
      to={line.text.length}
      styles={styles}
      styleOf={styleOf}
      gutterDigits={0}
      level={match ? levelCode(match.level) : 0}
      levelMatch={match}
      {...rest}
    />,
  );
  const row = container.querySelector<HTMLElement>("[data-line]");
  if (!row) throw new Error("no row");
  const text = row.querySelector<HTMLElement>("[data-text]");
  if (!text) throw new Error("no text");
  const fragments = [...text.children] as HTMLElement[];
  return { container, row, text, fragments, line };
}

/** A run's own ink, as it is handed to the look. */
const inkOf = (run: HTMLElement) =>
  run.style.getPropertyValue("--orz-ansi-run-fg");

const parts = (fragments: HTMLElement[]) => fragments.map((f) => f.textContent);

describe("AnsiRow levels", () => {
  it.each(LEVELS)("marks a %s line", (level) => {
    const { row } = renderLine("x", { level: levelCode(level) });
    expect(row.dataset.level).toBe(level);
    expect(row.hasAttribute("data-inherited")).toBe(false);
  });

  it("marks an inherited line", () => {
    const { row } = renderLine("    at db.example.Pool.acquire", {
      level: levelCode("error") | LEVEL_INHERITED,
    });
    expect(row.dataset.level).toBe("error");
    expect(row.hasAttribute("data-inherited")).toBe(true);
  });

  it("leaves a line without a level unmarked", () => {
    const { row } = renderLine("Done in 3.2s.");
    expect(row.hasAttribute("data-level")).toBe(false);
    expect(row.hasAttribute("data-inherited")).toBe(false);
    expect(row.hasAttribute("data-coloured")).toBe(false);
  });

  it("cuts the level word out of a plain line", () => {
    const { fragments, text, line } = renderLine(
      "09:14:03.007 WARN [pool-1] slow query on db.example",
      { detect: true },
    );
    expect(parts(fragments)).toEqual([
      "09:14:03.007 ",
      "WARN",
      " [pool-1] slow query on db.example",
    ]);
    expect(fragments.map((f) => f.hasAttribute("data-level-word"))).toEqual([
      false,
      true,
      false,
    ]);
    expect(text.textContent).toBe(line.text);
  });

  it("colours only the part of the word inside a wrapped row", () => {
    const { fragments, text } = renderLine("[error] host-one down", {
      detect: true,
      from: 3,
      to: 10,
    });
    expect(parts(fragments)).toEqual(["ror", "] ho"]);
    expect(fragments[0].hasAttribute("data-level-word")).toBe(true);
    expect(text.textContent).toBe("ror] ho");
  });

  it("leaves a coloured line's word and run colours alone", () => {
    const { row, fragments } = renderLine(
      "\x1b[31mERROR\x1b[0m connect to host-one",
      {
        detect: true,
      },
    );
    expect(row.dataset.level).toBe("error");
    expect(row.hasAttribute("data-coloured")).toBe(true);
    expect(row.querySelector("[data-level-word]")).toBeNull();
    expect(parts(fragments)).toEqual(["ERROR", " connect to host-one"]);
    expect(inkOf(fragments[0])).toBe(
      "var(--orz-page-ansi-red, var(--orz-ansi-red))",
    );
  });

  it("counts inverse as coloured, and bold as not", () => {
    expect(
      renderLine("\x1b[7mWARN\x1b[0m x", { detect: true }).row.hasAttribute(
        "data-coloured",
      ),
    ).toBe(true);
    expect(
      renderLine("\x1b[1mWARN\x1b[0m x", { detect: true }).row.hasAttribute(
        "data-coloured",
      ),
    ).toBe(false);
  });
});

describe("AnsiRow marks", () => {
  it("splits a plain run around a mark", () => {
    const { fragments } = renderLine("GET app.example/health 200", {
      marks: [[4, 15, false]],
    });
    expect(parts(fragments)).toEqual(["GET ", "app.example", "/health 200"]);
    expect(fragments.map((f) => f.dataset.match)).toEqual([
      undefined,
      "",
      undefined,
    ]);
  });

  it("marks the current match apart", () => {
    const { fragments } = renderLine("ab ab ab", {
      marks: [
        [0, 2, false],
        [3, 5, true],
        [6, 8, false],
      ],
    });
    expect(fragments.map((f) => [f.textContent, f.dataset.match])).toEqual([
      ["ab", ""],
      [" ", undefined],
      ["ab", "current"],
      [" ", undefined],
      ["ab", ""],
    ]);
  });

  it("splits a mark that spans two runs, keeping each run's style", () => {
    const { fragments, text, line } = renderLine(
      "plain \x1b[32mgreen\x1b[0m tail",
      { marks: [[3, 8, false]] },
    );
    expect(parts(fragments)).toEqual(["pla", "in ", "gr", "een", " tail"]);
    expect(fragments.map((f) => f.dataset.match)).toEqual([
      undefined,
      "",
      "",
      undefined,
      undefined,
    ]);
    expect(inkOf(fragments[2])).toBe(
      "var(--orz-page-ansi-green, var(--orz-ansi-green))",
    );
    expect(inkOf(fragments[1])).toBe("");
    expect(text.textContent).toBe(line.text);
  });

  it("splits a mark overlapping the level word", () => {
    const { fragments } = renderLine("ERROR on host-one", {
      detect: true,
      marks: [[3, 8, true]],
    });
    expect(
      fragments.map((f) => [
        f.textContent,
        f.hasAttribute("data-level-word"),
        f.dataset.match,
      ]),
    ).toEqual([
      ["ERR", true, undefined],
      ["OR", true, "current"],
      [" on", false, "current"],
      [" host-one", false, undefined],
    ]);
  });

  it("skips marks outside the row and clips those crossing it", () => {
    const { fragments, text } = renderLine("abcdefghij", {
      from: 4,
      to: 8,
      marks: [
        [0, 2, false],
        [3, 5, false],
        [7, 10, false],
      ],
    });
    expect(fragments.map((f) => [f.textContent, f.dataset.match])).toEqual([
      ["e", ""],
      ["fg", undefined],
      ["h", ""],
    ]);
    expect(text.textContent).toBe("efgh");
  });

  it("finds a row's marks among many on a long line", () => {
    const marks = Array.from(
      { length: 500 },
      (_, i) => [i * 2, i * 2 + 1, i === 301] as const,
    );
    const { fragments, text } = renderLine("a".repeat(1000), {
      from: 601,
      to: 605,
      marks,
    });
    expect(fragments.map((f) => [f.textContent, f.dataset.match])).toEqual([
      ["a", undefined],
      ["a", "current"],
      ["a", undefined],
      ["a", ""],
    ]);
    expect(text.textContent).toBe("aaaa");
  });

  it("keeps a link as a link inside a mark", () => {
    const { fragments } = renderLine(
      "\x1b]8;;https://example.com/\x07docs\x1b]8;;\x07 page",
      { marks: [[1, 3, false]] },
    );
    expect(fragments.map((f) => [f.tagName, f.textContent])).toEqual([
      ["A", "d"],
      ["A", "oc"],
      ["A", "s"],
      ["SPAN", " page"],
    ]);
    expect(fragments[1].dataset.match).toBe("");
  });
});

describe("AnsiRow gaps", () => {
  it("marks the first row of a line after a gap", () => {
    expect(renderLine("abc", { gap: true }).row.hasAttribute("data-gap")).toBe(
      true,
    );
  });

  it("leaves a wrapped line's later rows and an ungapped line unmarked", () => {
    expect(
      renderLine("abcdef", { gap: true, from: 3, to: 6 }).row.hasAttribute(
        "data-gap",
      ),
    ).toBe(false);
    expect(renderLine("abc").row.hasAttribute("data-gap")).toBe(false);
  });
});

describe("the rows a wrapped line goes on in", () => {
  const LINE = "    at com.example.api.Handler.load(Handler.java:88)";
  const goesOn = () => renderLine(LINE, { from: 24, hang: 6 });

  it("stand in as far as they were counted narrower, and the line's first row does not", () => {
    const { row, text } = goesOn();
    expect(row.hasAttribute("data-hang")).toBe(true);
    expect(row.style.getPropertyValue("--orz-ansi-view-hang")).toBe("6ch");
    expect(partCascaded(text, "margin-left")).toBe(
      "var(--orz-ansi-view-hang, 0ch)",
    );
    const first = renderLine(LINE, { to: 24 });
    expect(first.row.hasAttribute("data-hang")).toBe(false);
    expect(first.row.hasAttribute("style")).toBe(false);
    expect(partCascaded(first.text, "margin-left")).toBeUndefined();
  });

  it("stand behind the mark a wrapped line of code has, which is no text", () => {
    const { row, text } = goesOn();
    const mark = (property: string) =>
      partCascaded(row, property, { pseudo: "::after" });
    const plain = (url: string | undefined) => decodeURIComponent(url ?? "");
    expect(mark("content")).toBe('""');
    expect(plain(mark("mask-image"))).toBe(plain(WRAP_MARKER.maskImage));
    expect(mark("background-color")).toBe(WRAP_MARKER.backgroundColor);
    expect(row.textContent).toBe(text.textContent);
    expect(
      partCascaded(renderLine(LINE).row, "content", { pseudo: "::after" }),
    ).toBeUndefined();
  });

  it("keep the mark in a contrast theme, which paints every fill its own", () => {
    const [forced] = rulesOf(compiledParts().get("ansi-view.css") ?? "").filter(
      ({ selector, conditions }) =>
        selector.startsWith(".orz-ansi-view-row:is([data-hang]") &&
        conditions.some((each) => each.includes("forced-colors: active")),
    );
    expect(forced?.declarations).toEqual({
      "forced-color-adjust": WRAP_MARKER_FORCED.forcedColorAdjust,
      "background-color": WRAP_MARKER_FORCED.backgroundColor.toLowerCase(),
    });
  });
});

describe("a run's colours", () => {
  /** What the look draws a run in, the properties it reads as they stand on the run. */
  const drawnIn = (run: HTMLElement) =>
    ["color", "background-color"].map((property) =>
      partCascaded(run, property)?.replace(
        /^var\((--orz-ansi-run-[fb]g), (.*)\)$/,
        (_, name, otherwise) => run.style.getPropertyValue(name) || otherwise,
      ),
    );
  const property = (run: HTMLElement, name: string) =>
    partCascaded(run, name)?.replace(/\s+/g, " ") ?? "";

  it("are its own, held to what reads on the log's ground, or the row's ink on no ground", () => {
    const { fragments } = renderLine("plain \x1b[31;44mboth");
    const [plain, both] = fragments as HTMLElement[];
    // With a ground of its own a run keeps the pair, else its colour held, else the row's ink.
    const chain = "var(--orz-log-run-on, var(--orz-log-run, inherit))";
    expect(drawnIn(plain)).toEqual([chain, "transparent"]);
    expect(drawnIn(both)).toEqual([
      chain,
      "var(--orz-page-ansi-blue, var(--orz-ansi-blue))",
    ]);
    expect(property(both, "--orz-log-run")).toBe(
      "oklch(from var(--orz-ansi-run-fg) clamp(var(--orz-log-ink-least), l, var(--orz-log-ink-most)) min(c, var(--orz-log-chroma-most)) h)",
    );
    // Its own ink, unless that is a black or a white: then, on the page, the one that reads on its
    // ground. Neither has a value without a ground to name.
    expect(property(both, "--orz-log-run-on")).toBe(
      "color-mix(in oklab, var(--orz-log-run-plain) var(--orz-ansi-run-bw, 0%), var(--orz-ansi-run-fg, var(--orz-log-run-plain)))",
    );
    expect(property(both, "--orz-log-run-plain")).toMatch(
      /^lab\(from var\(--orz-ansi-run-bg\) clamp\(/,
    );
  });

  it("are the level's on its word, and stand reversed on it on a fatal line", () => {
    const word = (source: string) =>
      drawnIn(renderLine(source, { detect: true }).fragments[0] as HTMLElement);
    // A word the line dims is drawn in the colour that brings.
    expect(word("ERROR down")).toEqual([
      "var(--orz-log-run-on, var(--orz-log-run, var(--orz-log-level)))",
      "transparent",
    ]);
    const fatal = ["var(--orz-color-groove)", "var(--orz-destructive-ink)"];
    expect(word("FATAL down")).toEqual(fatal);
    expect(word("\x1b[2mFATAL\x1b[0m down")).toEqual(fatal);
  });

  it("give way to a match's, selected text, and the current one's, the primary", () => {
    const match = ["var(--orz-selection-foreground)", "var(--orz-selection)"];
    const current = ["var(--orz-primary-foreground)", "var(--orz-primary)"];
    const at = (source: string, now: boolean) =>
      renderLine(source, { detect: true, marks: [[0, 3, now]] })
        .fragments[0] as HTMLElement;
    for (const source of ["plain", "\x1b[31;44mred on blue", "ERROR down"]) {
      expect(drawnIn(at(source, false)), source).toEqual(match);
      expect(drawnIn(at(source, true)), source).toEqual(current);
    }
    // A fatal word keeps its ground, and is underlined where the search found it.
    const fatal = at("FATAL down", false);
    expect(drawnIn(fatal)[1]).toBe("var(--orz-destructive-ink)");
    expect(partCascaded(fatal, "text-decoration-line")).toBe("underline");
    expect(drawnIn(at("FATAL down", true))).toEqual(current);
  });

  it("are quiet on the row for debug and trace, but not on a line with its own", () => {
    const ink = (source: string) =>
      partCascaded(renderLine(source, { detect: true }).row, "color");
    expect(ink("DEBUG x")).toBe("var(--orz-muted-foreground-raised)");
    expect(ink("TRACE x")).toBe("var(--orz-muted-foreground-raised)");
    expect(ink("INFO x")).toBeUndefined();
    expect(ink("DEBUG \x1b[32mx")).toBeUndefined();
  });
});

describe("a line in a document", () => {
  it("draws its links as it does anywhere, with no arrow to push the line along", () => {
    const { container } = renderLine(
      "see \x1b]8;;https://example.com\x1b\\docs\x1b]8;;\x1b\\ first",
    );
    const { outside, inside } = drawnInDocument(container);
    const link = Object.keys(inside).find((key) => key.includes(" a."));
    expect(inside[link ?? ""]?.["::after content"]).toBe("none");
    expect(inside).toEqual(outside);
  });
});
