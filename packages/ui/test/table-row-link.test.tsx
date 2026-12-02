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

/** The classes that set a colour or a line without a state in front of them. */
const plainLooks = (element: HTMLElement) =>
  element.className
    .split(/\s+/)
    .filter((name) =>
      /^(text-(?!ui)|underline$|no-underline$|line-through$)/.test(name),
    );

describe("TableRowLink", () => {
  it("is a link to the item", () => {
    inRow(<TableRowLink href="#alpha">Alpha</TableRowLink>);
    const link = screen.getByRole("link", { name: "Alpha" });
    expect(link.getAttribute("href")).toBe("#alpha");
    expect(link.dataset.slot).toBe("table-row-link");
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
    expect(link.classList).toContain("truncate");
  });

  it("takes the row's colour, with no line until pointed at", () => {
    inRow(<TableRowLink href="#gamma">Gamma</TableRowLink>);
    expect(plainLooks(screen.getByRole("link"))).toEqual([]);
  });

  it("keeps a caller's muted, struck-through name", () => {
    inRow(
      <TableRowLink
        href="#delta"
        className="text-muted-foreground line-through"
      >
        Delta
      </TableRowLink>,
    );
    expect(plainLooks(screen.getByRole("link"))).toEqual([
      "text-muted-foreground",
      "line-through",
    ]);
  });

  // A state's `underline` sets text-decoration-line, which would drop the strike for as long as
  // the state holds; happy-dom draws no CSS, so this reads the classes.
  it("keeps a struck-through name's strike under each state's underline", () => {
    inRow(<TableRowLink href="#epsilon">Epsilon</TableRowLink>);
    const classes = [...screen.getByRole("link").classList];
    const states = classes
      .filter((name) => /^[\w-]+:underline$/.test(name))
      .map((name) => name.slice(0, -":underline".length));
    expect(states).toEqual(["hover", "focus-visible"]);
    for (const state of states) {
      expect(classes).toContain(
        `[&.line-through]:${state}:[text-decoration-line:underline_line-through]`,
      );
    }
  });
});
