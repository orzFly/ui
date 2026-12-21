import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  DescriptionItem,
  DescriptionList,
} from "../src/components/description-list.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded } from "./part-css.ts";

/** What `property` of `el` cascades to, against what `classes` give it in the look's vocabulary. */
const draws = (el: Element | null | undefined, property: string) => {
  if (!el) throw new Error("no element");
  return partCascaded(el, property);
};
const value = (classes: string, property: string) =>
  drawn("description-list", classes, property);

describe("DescriptionList", () => {
  it("is a list of terms, each with its value", () => {
    const { container } = render(
      <DescriptionList>
        <DescriptionItem term="Started">Today</DescriptionItem>
        <DescriptionItem term="To">production</DescriptionItem>
      </DescriptionList>,
    );
    const dl = container.querySelector("dl");
    expect(
      [...(dl?.querySelectorAll("dt") ?? [])].map((dt) => dt.textContent),
    ).toEqual(["Started", "To"]);
    expect(
      [...(dl?.querySelectorAll("dt + dd") ?? [])].map((dd) => dd.textContent),
    ).toEqual(["Today", "production"]);
    // Each pair is wrapped, as a dl allows, and the wrapper lays out nothing.
    expect(draws(dl?.querySelector("dt")?.parentElement, "display")).toBe(
      "contents",
    );
  });

  it("lays facts out term first and keys out keys last", () => {
    const { container, rerender } = render(
      <DescriptionList>
        <DescriptionItem term="To">production</DescriptionItem>
      </DescriptionList>,
    );
    expect(draws(container.querySelector("dl"), "grid-template-columns")).toBe(
      value("grid-cols-[auto_minmax(0,1fr)]", "grid-template-columns"),
    );
    rerender(
      <DescriptionList variant="keys">
        <DescriptionItem term="Search">/</DescriptionItem>
      </DescriptionList>,
    );
    const dl = container.querySelector("dl");
    expect(dl && readPart(dl, "description-list")?.variant).toBe("keys");
    expect(draws(dl, "grid-template-columns")).toBe(
      value("grid-cols-[minmax(0,1fr)_auto]", "grid-template-columns"),
    );
    expect(draws(dl?.querySelector("dd"), "justify-self")).toBe(
      value("justify-self-end", "justify-self"),
    );
  });

  // A figure is the item, term over value: the pair is a box of its own, and
  // the value is set large in the library's type scale, not Tailwind's steps.
  it("stacks a figure's term over its value, the value large", () => {
    const { container } = render(
      <DescriptionList variant="figures">
        <DescriptionItem term="Open">38</DescriptionItem>
        <DescriptionItem term="Closed this week">112</DescriptionItem>
      </DescriptionList>,
    );
    const dl = container.querySelector("dl");
    expect(dl && readPart(dl, "description-list")?.variant).toBe("figures");
    expect(draws(dl, "display")).toBe("flex");
    expect(draws(dl, "flex-wrap")).toBe("wrap");
    const item = dl?.querySelector("dt")?.parentElement;
    expect(draws(item, "display")).toBe("grid");
    expect(draws(dl?.querySelector("dt"), "color")).toBe(
      value("text-muted-foreground", "color"),
    );
    const dd = dl?.querySelector("dd");
    for (const [classes, property] of [
      ["text-heading-3", "font-size"],
      ["font-bold", "font-weight"],
      ["tabular-nums", "font-variant-numeric"],
    ])
      expect(draws(dd, property), classes).toBe(value(classes, property));
  });

  // What a key does takes the list's colour, so a list of keys turned off
  // mutes as a whole; only a fact's term is quiet of its own.
  it("quiets a fact's term only", () => {
    const { container } = render(
      <DescriptionList>
        <DescriptionItem term="To">production</DescriptionItem>
      </DescriptionList>,
    );
    expect(draws(container.querySelector("dt"), "color")).toBe(
      value("text-muted-foreground", "color"),
    );
    // A list of its own: happy-dom keeps a selector's match on an element whose ancestor
    // changed class.
    const keys = render(
      <DescriptionList variant="keys">
        <DescriptionItem term="Search">/</DescriptionItem>
      </DescriptionList>,
    );
    expect(draws(keys.container.querySelector("dt"), "color")).toBeUndefined();
  });

  it("makes the term the label of a value that is a control", () => {
    render(
      <DescriptionList>
        <DescriptionItem term="Status" htmlFor="status">
          <input id="status" type="checkbox" />
        </DescriptionItem>
      </DescriptionList>,
    );
    const box = screen.getByRole("checkbox", { name: "Status" });
    fireEvent.click(screen.getByText("Status"));
    expect((box as HTMLInputElement).checked).toBe(true);
  });
});
