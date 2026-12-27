import { inksOf, LANE_TINT } from "@orz/themes";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { contrast, labOf, type Rgb, srgb } from "../../themes/src/rgb.ts";
import { surfacesOf, tintedGroove } from "../../themes/src/surfaces.ts";
import { labOfLch, labOfValue, lchOf } from "../../themes/src/tag.ts";
import { resolvedPalettes } from "../../themes/test/palettes.ts";
import { Button, type ButtonVariant } from "../src/components/button.tsx";
import { Toggle } from "../src/components/toggle.tsx";
import { ToolbarButton, ToolbarGroup } from "../src/components/toolbar.tsx";
import { type PartQuery, partCascaded } from "./part-css.ts";

// What a control that stays on is told by where its sunk face is all but the colour of what it is cut
// into (css/shared/kept-on.css): a line round it on dark, and nothing more than before on light.

const EDGE = "var(--orz-control-edge)";

/** The colour of the line inside `el`'s edge, or null where none is drawn. */
function line(el: Element, looks: PartQuery = {}): string | null {
  const ring = partCascaded(el, "--tw-inset-ring-shadow", looks) ?? "";
  if (!ring.includes("inset 0 0 0 1px")) return null;
  return partCascaded(el, "--tw-inset-ring-color", looks) ?? null;
}
const named = (name: string) => screen.getByRole("button", { name });
const DARK = { dark: true } as const;

describe("a control that stays on", () => {
  it("has a line round it on dark, a Toggle, a button and a toolbar's toggled command", () => {
    render(
      <>
        <Toggle pressed>#ci</Toggle>
        <Toggle pressed={false}>#docs</Toggle>
        <Button variant="ghost" aria-pressed>
          Wrap
        </Button>
        <Button variant="secondary" aria-pressed>
          Star
        </Button>
        <ToolbarGroup selection="single" label="View" defaultValue="list">
          <ToolbarButton value="list">List</ToolbarButton>
          <ToolbarButton value="grid">Grid</ToolbarButton>
        </ToolbarGroup>
      </>,
    );
    const list = screen.getByText("List").closest("button") as Element;
    const grid = screen.getByText("Grid").closest("button") as Element;
    for (const on of [named("#ci"), named("Wrap"), named("Star"), list])
      for (const looks of [{}, { hover: true }, { active: true }]) {
        expect(line(on, { ...DARK, ...looks }), on.textContent ?? "").toBe(
          EDGE,
        );
        expect(line(on, looks), `${on.textContent} on light`).toBeNull();
      }
    expect(line(named("#docs"), DARK)).toBeNull();
    expect(line(grid, DARK)).toBeNull();
  });

  it("has an outline's own rim on light, and the line in its place on dark", () => {
    render(
      <>
        <Button variant="outline">Off</Button>
        <Button variant="outline" aria-pressed>
          On
        </Button>
      </>,
    );
    expect(line(named("On"))).toBe(line(named("Off")));
    expect(line(named("Off"), DARK)).not.toBe(EDGE);
    expect(line(named("On"), DARK)).toBe(EDGE);
  });

  it("has none while it is only held, or open on its menu, or filled in a colour", () => {
    const variants: ButtonVariant[] = ["ghost", "secondary"];
    render(
      <>
        {variants.map((variant) => (
          <Button key={variant} variant={variant} aria-expanded>
            {variant}
          </Button>
        ))}
        <Button aria-pressed>Primary</Button>
        <Button variant="destructive" aria-pressed>
          Delete
        </Button>
        <Toggle pressed={false}>#held</Toggle>
      </>,
    );
    for (const name of [...variants, "Primary", "Delete", "#held"])
      expect(line(named(name), { ...DARK, active: true }), name).toBeNull();
  });

  it("fades the line with the words where the button is off", () => {
    render(
      <Button variant="ghost" aria-pressed disabled>
        Wrap
      </Button>,
    );
    expect(line(named("Wrap"), DARK)).toMatch(/control-edge\) 50%/);
  });

  // The line is inside the edge, so nothing is a pixel larger and no word moves.
  it("takes no room for it", () => {
    render(
      <>
        <Toggle pressed={false}>#off</Toggle>
        <Toggle pressed>#on</Toggle>
      </>,
    );
    for (const property of [
      "border-top-width",
      "border-left-width",
      "padding-left",
      "padding-top",
      "height",
    ])
      expect(partCascaded(named("#on"), property, DARK), property).toBe(
        partCascaded(named("#off"), property, DARK),
      );
  });

  it("keeps the line 3:1 on every layer and on a status's lid, and on its own face", () => {
    const dark = resolvedPalettes.filter(({ scheme }) => scheme === "dark");
    expect(dark.length).toBeGreaterThan(50);
    const short = dark.flatMap(({ name, tokens }) => {
      const on = surfacesOf(tokens, "dark");
      const edge = srgb(labOfValue(inksOf(tokens, "dark")["control-edge"]));
      const [l, c, h] = lchOf(on.shell);
      const tint = srgb(labOfLch([l * 0.65, c * 0.65, h]));
      const lids = (["success", "warning", "destructive"] as const).map(
        (status) =>
          tintedGroove(
            labOfValue(tokens[status]),
            labOfValue(tokens.muted),
            "dark",
            LANE_TINT.dark,
          ),
      );
      const { shell, paper, groove, block, hover, float } = on;
      return [shell, paper, groove, block, hover, float, ...lids].flatMap(
        (ground, i) => {
          const under = srgb(ground);
          // `--orz-color-pressed`, laid on the ground as a browser lays it.
          const face = srgb(
            labOf(under.map((v, k) => v + ((tint[k] ?? v) - v) * 0.4) as Rgb),
          );
          return [under, face]
            .map((each) => contrast(edge, each))
            .filter((ratio) => ratio < 3)
            .map((ratio) => `${name} ${i} ${ratio.toFixed(2)}`);
        },
      );
    });
    expect(short).toEqual([]);
  });
});
