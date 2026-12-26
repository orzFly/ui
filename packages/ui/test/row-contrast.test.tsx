import { inksOf, type Tokens } from "@orz/themes";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { surfacesOf } from "../../themes/src/surfaces.ts";
import { resolvedPalettes as PALETTES } from "../../themes/test/palettes.ts";
import { FileStatusMark } from "../src/components/file-tree.tsx";
import { List, ListItem, ListSet } from "../src/components/list.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableRow,
} from "../src/components/table.tsx";
import { partClass } from "../src/names/index.ts";
import type { PartQuery } from "./part-css.ts";
import { drawnAs } from "./row-look.ts";
import { contrast, type Lab, mix, oklab, over } from "./theme-colour.ts";

// The words of a row in every palette and in every state, those scripts/contrast-probe.ts does not
// force among them: under the pointer, held down and where a drop would land. Each ground and each ink
// is read from the look (part-css.ts), as the shares it mixes by are what the numbers hang on.

/** WCAG AA for normal-size text. */
const AA = 4.5;

/** The text between the brackets that open at `from`, split at its top-level commas. */
function args(text: string, from: number): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = from + 1;
  for (let i = from; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")" && --depth === 0) {
      out.push(text.slice(start, i).trim());
      return out;
    } else if (text[i] === "," && depth === 1) {
      out.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  throw new Error(`unclosed: ${text}`);
}

type Palette = Pick<(typeof PALETTES)[number], "name" | "tokens" | "scheme">;

/** A palette's surfaces and inks, worked out once: each step of an ink is measured on them all. */
const WORKED = new WeakMap<
  Tokens,
  { surfaces: ReturnType<typeof surfacesOf>; inks: ReturnType<typeof inksOf> }
>();
function worked({ tokens, scheme }: Palette) {
  const known = WORKED.get(tokens);
  if (known) return known;
  const found = {
    surfaces: surfacesOf(tokens, scheme),
    inks: inksOf(tokens, scheme),
  };
  WORKED.set(tokens, found);
  return found;
}

/** What a tree lies on, by the token it reads as its ground, and each palette as it reads there. */
const TREE_ON = (
  [
    ["paper", "background"],
    ["shell", "sidebar"],
    ["block", "card"],
  ] as const
).map(([surface, token]) => ({
  surface,
  palettes: PALETTES.map((palette) => ({
    floor: worked(palette).surfaces[surface],
    here: {
      ...palette,
      tokens: { ...palette.tokens, background: palette.tokens[token] },
    },
  })),
}));

/** `value` worked out in a palette, laid over `on` where it is thin. */
function colour(value: string | undefined, palette: Palette, on: Lab): Lab {
  const { tokens, scheme } = palette;
  const { surfaces, inks } = worked(palette);
  const ink = oklab(tokens.foreground);
  const dark = scheme === "dark";
  // What theme.css mixes from the tokens, held to it by surfaces.test.ts and theme-css.test.ts.
  const thin = (share: number) => over(ink, share, on);
  const derived: Record<string, () => Lab> = {
    "color-groove": () => surfaces.groove,
    "color-chosen": () => surfaces.chosen,
    "color-card-hover": () => surfaces.hover,
    "color-tone-1": () => thin(0.045),
    "color-tone-2": () => thin(0.08),
    "color-highlight": () => thin(dark ? 0.06 : 0.08),
    "color-pressed": () =>
      dark
        ? over(oklab(tokens.sidebar).map((v) => v * 0.65) as Lab, 0.4, on)
        : thin(0.13),
  };
  const read = (text: string): Lab => {
    const v = text.trim();
    if (v === "transparent" || v === "#0000") return on;
    const variable = /^var\(--orz-([\w-]+)(?:, (.+))?\)$/.exec(v);
    if (variable) {
      const [, name = "", fallback] = variable;
      if (name in derived) return (derived[name] as () => Lab)();
      if (name in inks) return oklab(inks[name as keyof typeof inks]);
      if (name in tokens) return oklab(tokens[name as keyof Tokens]);
      if (fallback) return read(fallback);
    }
    if (!v.startsWith("color-mix(")) throw new Error(`unread: ${v}`);
    const [space, first = "", second = ""] = args(v, v.indexOf("("));
    expect(space).toBe("in oklab");
    const [a, b] = [first, second].map((part) => {
      const share = / ([\d.]+)%$/.exec(part);
      return {
        share: share && Number(share[1]) / 100,
        colour: read(part.replace(/ [\d.]+%$/, "")),
      };
    }) as [
      { share: number | null; colour: Lab },
      { share: number | null; colour: Lab },
    ];
    return mix(a.colour, b.colour, a.share ?? 1 - (b.share ?? 0.5));
  };
  if (value === undefined) return on;
  return read(value.replace(/\s+/g, " "));
}

type Row = { el: Element; where: string; query?: PartQuery };

const under = (rows: { name: string; ratio: number }[]) =>
  rows
    .filter(({ ratio }) => !(ratio >= AA))
    .map(({ name, ratio }) => `${name} ${ratio.toFixed(2)}:1`);

const BEHIND = { pseudo: "::before" } as const;

/** `drawnAs` of `el` in `query`, asked once in each mode: the palette is no part of the cascade. */
function rowLook(el: Element, query: PartQuery = {}) {
  const read = new Map<string, string | undefined>();
  return (scheme: string, property: string, more: PartQuery = {}) => {
    const key = `${scheme} ${property} ${more.pseudo ?? ""}`;
    if (!read.has(key))
      read.set(
        key,
        drawnAs(el, property, { ...query, ...more, dark: scheme === "dark" }),
      );
    return read.get(key);
  };
}

describe("a list row's words", () => {
  /** A list's rows: at rest, picked, open and both, and where `open` another beside them is. */
  function rowsOf(framed: boolean, open: boolean): Row[] {
    const flags = [
      ["rest", {}],
      ["picked", { selected: true }],
      ["open", { current: true }],
      ["open and picked", { current: true, selected: true }],
    ] as const;
    return flags.flatMap(([name, props]) => {
      if (!open && "current" in props) return [];
      const { container } = render(
        <ListSet>
          <List variant="listbox" framed={framed}>
            <ListItem {...props}>Row</ListItem>
          </List>
          <List variant="listbox" framed={framed}>
            <ListItem current={open}>Another</ListItem>
          </List>
        </ListSet>,
      );
      const el = container.querySelector('[data-slot="list-item"]') as Element;
      return [{}, { hover: true }, { hover: true, active: true }].map(
        (query) => ({
          el,
          where: `${framed ? "framed" : "loose"} ${name}${open ? ", one open" : ""} ${Object.keys(query).join(" ")}`,
          query,
        }),
      );
    });
  }

  it("hold AA in ink and in quiet ink, whatever the row says of itself", () => {
    const failing: string[] = [];
    for (const framed of [true, false])
      for (const open of [true, false])
        for (const { el, where, query } of rowsOf(framed, open)) {
          const look = rowLook(el, query);
          const rows = PALETTES.flatMap((palette) => {
            const { scheme } = palette;
            const on = worked(palette).surfaces;
            // A framed list's floor, or the paper or the card a loose one lies on.
            return (framed ? [on.groove] : [on.paper, on.block]).flatMap(
              (floor) => {
                const own = colour(
                  look(scheme, "background-color"),
                  palette,
                  floor,
                );
                const raised = el.hasAttribute("data-current");
                const ground = raised
                  ? colour(
                      look(scheme, "background-color", BEHIND),
                      palette,
                      own,
                    )
                  : own;
                const held =
                  raised && "active" in (query ?? {})
                    ? colour("var(--orz-color-pressed)", palette, ground)
                    : ground;
                return (
                  [
                    ["ink", "var(--orz-foreground)"],
                    [
                      "quiet",
                      look(scheme, "--orz-muted-foreground") ??
                        "var(--orz-muted-foreground)",
                    ],
                  ] as const
                ).map(([what, ink]) => ({
                  name: `${where} ${what}: ${palette.name}`,
                  ratio: contrast(colour(ink, palette, held), held),
                }));
              },
            );
          });
          failing.push(...under(rows));
        }
    expect(failing).toEqual([]);
  });
});

describe("a table row's words", () => {
  it("hold AA in ink and in quiet ink, whatever the row says of itself", () => {
    const { container } = render(
      <>
        {[false, true].map((open) => (
          <Table key={String(open)}>
            <TableBody>
              <TableRow data-where="rest">
                <TableCell>Row</TableCell>
              </TableRow>
              <TableRow data-where="picked" data-state="selected">
                <TableCell>Row</TableCell>
              </TableRow>
              <TableRow
                data-where="open"
                aria-current={open ? "true" : undefined}
              >
                <TableCell>Row</TableCell>
              </TableRow>
              <TableRow
                data-where="open and picked"
                aria-current={open ? "true" : undefined}
                data-state="selected"
              >
                <TableCell>Row</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        ))}
      </>,
    );
    const failing = [...container.querySelectorAll("tr")].flatMap((tr) =>
      [{}, { hover: true }].flatMap((query) => {
        const look = rowLook(tr, query);
        return under(
          PALETTES.flatMap((palette) => {
            const { scheme } = palette;
            const { groove } = worked(palette).surfaces;
            const ground = colour(
              look(scheme, "--orz-table-row"),
              palette,
              groove,
            );
            return (
              [
                ["ink", "var(--orz-foreground)"],
                [
                  "quiet",
                  look(scheme, "--orz-muted-foreground") ??
                    "var(--orz-muted-foreground)",
                ],
              ] as const
            ).map(([what, ink]) => ({
              name: `${tr.dataset.where} ${what}: ${palette.name}`,
              ratio: contrast(colour(ink, palette, ground), ground),
            }));
          }),
        );
      }),
    );
    expect(container.querySelectorAll("tr")).toHaveLength(8);
    expect(failing).toEqual([]);
  });
});

describe("a file tree row's words", () => {
  const STATES: [name: string, attributes: string[], after?: string[]][] = [
    ["rest", []],
    ["open", ["data-current"]],
    ["picked", ["data-selected"]],
    ["open and picked", ["data-current", "data-selected"]],
    ["open in a patch", ["data-current", "data-selected"], ["data-selected"]],
    ["taking a drop", ["data-drop-target"]],
    ["in what takes a drop", ["data-drop-inside"]],
  ];

  /** A tree's row with a marked file in it, in `attributes`, before one in `after`. */
  function row(attributes: string[], after: string[] | undefined) {
    const { container } = render(
      <div className={partClass("tree")}>
        <div className={partClass("tree-row")}>
          <FileStatusMark status="modified" />
        </div>
        <div className={partClass("tree-row")} />
      </div>,
    );
    const [el, next] = container.querySelectorAll(
      ".orz-tree-row",
    ) as unknown as [Element, Element];
    for (const name of attributes) el.setAttribute(name, "");
    for (const name of after ?? []) next.setAttribute(name, "");
    return el;
  }

  it("hold AA in ink, in quiet ink and in a status's, on the page, in a sidebar and on a card", () => {
    const failing: string[] = [];
    for (const [name, attributes, after] of STATES) {
      const el = row(attributes, after);
      for (const query of [{}, { hover: true }]) {
        const look = rowLook(el, query);
        failing.push(
          ...under(
            TREE_ON.flatMap(({ surface, palettes }) =>
              palettes.flatMap(({ floor, here }) => {
                const { scheme } = here;
                const ground = colour(
                  look(scheme, "background-color"),
                  here,
                  floor,
                );
                const step = look(scheme, "--orz-file-status-step") ?? "0%";
                const words = [
                  ["ink", look(scheme, "color") ?? "var(--orz-foreground)"],
                  [
                    "quiet",
                    look(scheme, "--orz-muted-foreground") ??
                      "var(--orz-muted-foreground)",
                  ],
                  ...(["success", "warning", "destructive"] as const).map(
                    (status) => [
                      status,
                      `color-mix(in oklab, var(--orz-${status}-ink), var(--orz-foreground) ${step})`,
                    ],
                  ),
                ] as [string, string][];
                return words.map(([what, ink]) => ({
                  name: `${name} ${Object.keys(query).join(" ")} ${what} on ${surface}: ${here.name}`,
                  ratio: contrast(colour(ink, here, ground), ground),
                }));
              }),
            ),
          ),
        );
      }
    }
    expect(failing).toEqual([]);
  });
});
