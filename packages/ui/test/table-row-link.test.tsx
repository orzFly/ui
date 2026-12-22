import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import {
  Table,
  TableBody,
  TableCell,
  TableRow,
  TableRowLink,
} from "../src/components/table.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded } from "./part-css.ts";

function inRow(name: ReactNode) {
  render(
    <Table>
      <TableBody>
        <TableRow aria-current="true">
          <TableCell>{name}</TableCell>
        </TableRow>
      </TableBody>
    </Table>,
  );
}

// What a link draws is read from its CSS and the caller's classes on it (part-css.ts), the
// caller's winning in every state as they come in a later layer.
const LINE = "text-decoration-line";
const STATES = [{ hover: true }, { focusVisible: true }] as const;

// A struck-through name's write-back: the caller's `line-through` replaces each state's
// underline, so the states that underline the link strike it too (DESIGN.md, "Menus and rows").
const STRUCK =
  "text-muted-foreground line-through hover:[text-decoration-line:underline_line-through] focus-visible:[text-decoration-line:underline_line-through]";

describe("TableRowLink", () => {
  it("is a link to the item", () => {
    inRow(<TableRowLink href="#alpha">Alpha</TableRowLink>);
    const link = screen.getByRole("link", { name: "Alpha" });
    expect(link.getAttribute("href")).toBe("#alpha");
    expect(link.dataset.slot).toBe("table-row-link");
    expect(readPart(link, "table-row-link")).toEqual({});
  });

  it("draws the router's link it is given", () => {
    inRow(
      <TableRowLink asChild className="truncate">
        <a href="#beta" data-router="">
          Beta
        </a>
      </TableRowLink>,
    );
    const link = screen.getByRole("link", { name: "Beta" });
    expect(link.dataset.router).toBe("");
    expect(link.dataset.slot).toBe("table-row-link");
    expect(readPart(link, "table-row-link")).toEqual({});
    expect(link.classList).toContain("truncate");
  });

  it("takes the row's colour, with no line until pointed at", () => {
    inRow(<TableRowLink href="#gamma">Gamma</TableRowLink>);
    const link = screen.getByRole("link");
    expect(partCascaded(link, "color")).toBeUndefined();
    expect(partCascaded(link, LINE)).toBeUndefined();
    expect(partCascaded(link, "font-weight")).toBe(
      drawn("table-row-link", "font-medium", "font-weight"),
    );
    // Underlined under the pointer and on the keyboard's focus, which rings it too.
    for (const state of STATES)
      expect(partCascaded(link, LINE, state), JSON.stringify(state)).toBe(
        drawn("table-row-link", "underline", LINE),
      );
    expect(partCascaded(link, "outline-style", { focusVisible: true })).toBe(
      drawn("table-row-link", "focus-visible:focus-ring", "outline-style", {
        focusVisible: true,
      }),
    );
    expect(partCascaded(link, LINE, { active: true })).toBeUndefined();
  });

  it("keeps a caller's muted, struck-through name", () => {
    inRow(
      <TableRowLink href="#delta" className={STRUCK}>
        Delta
      </TableRowLink>,
    );
    const link = screen.getByRole("link");
    expect(partCascaded(link, "color")).toBe(
      drawn("table-row-link", "text-muted-foreground", "color"),
    );
    expect(partCascaded(link, LINE)).toBe(
      drawn("table-row-link", "line-through", LINE),
    );
  });

  // A state's `underline` sets text-decoration-line, which would drop the strike for as long as
  // the state holds; the caller's `line-through` comes after the link's look and replaces its
  // underline in every state, so the struck name writes each state back.
  it("keeps a struck-through name's strike under each state's underline", () => {
    inRow(
      <TableRowLink href="#epsilon" className={STRUCK}>
        Epsilon
      </TableRowLink>,
    );
    const link = screen.getByRole("link");
    expect(partCascaded(link, LINE)).toBe("line-through");
    for (const state of STATES)
      expect(partCascaded(link, LINE, state), JSON.stringify(state)).toBe(
        "underline line-through",
      );
  });
});
