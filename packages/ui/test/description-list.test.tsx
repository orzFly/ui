import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  DescriptionItem,
  DescriptionList,
} from "../src/components/description-list.tsx";

const classesOf = (el: Element | null | undefined) =>
  el?.className.split(/\s+/) ?? [];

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
    expect(classesOf(dl?.querySelector("dt")?.parentElement)).toContain(
      "contents",
    );
  });

  it("lays facts out term first and keys out keys last", () => {
    const { container, rerender } = render(
      <DescriptionList>
        <DescriptionItem term="To">production</DescriptionItem>
      </DescriptionList>,
    );
    expect(classesOf(container.querySelector("dl"))).toContain(
      "grid-cols-[auto_minmax(0,1fr)]",
    );
    rerender(
      <DescriptionList purpose="keys">
        <DescriptionItem term="Search">/</DescriptionItem>
      </DescriptionList>,
    );
    const dl = container.querySelector("dl");
    expect(dl?.getAttribute("data-purpose")).toBe("keys");
    expect(classesOf(dl)).toContain("grid-cols-[minmax(0,1fr)_auto]");
    expect(classesOf(dl?.querySelector("dd"))).toContain(
      "group-data-[purpose=keys]/dl:justify-self-end",
    );
  });

  // A figure is the item, term over value: the pair is a box of its own, and
  // the value is set large in the type a style redraws, not Tailwind's steps.
  it("stacks a figure's term over its value, the value large", () => {
    const { container } = render(
      <DescriptionList purpose="figures">
        <DescriptionItem term="Open">38</DescriptionItem>
        <DescriptionItem term="Closed this week">112</DescriptionItem>
      </DescriptionList>,
    );
    const dl = container.querySelector("dl");
    expect(dl?.getAttribute("data-purpose")).toBe("figures");
    expect(classesOf(dl)).toEqual(
      expect.arrayContaining(["flex", "flex-wrap"]),
    );
    expect(classesOf(dl)).not.toContain("grid");
    const item = dl?.querySelector("dt")?.parentElement;
    expect(classesOf(item)).toContain("group-data-[purpose=figures]/dl:grid");
    expect(classesOf(dl?.querySelector("dt"))).toContain(
      "group-data-[purpose=figures]/dl:text-muted-foreground",
    );
    expect(classesOf(dl?.querySelector("dd"))).toEqual(
      expect.arrayContaining([
        "group-data-[purpose=figures]/dl:text-heading-3",
        "group-data-[purpose=figures]/dl:font-bold",
        "group-data-[purpose=figures]/dl:tabular-nums",
      ]),
    );
  });

  // What a key does takes the list's colour, so a list of keys turned off
  // mutes as a whole; only a fact's term is quiet of its own.
  it("quiets a fact's term only", () => {
    const { container } = render(
      <DescriptionList>
        <DescriptionItem term="To">production</DescriptionItem>
      </DescriptionList>,
    );
    const dt = classesOf(container.querySelector("dt"));
    expect(dt).toContain("group-data-[purpose=facts]/dl:text-muted-foreground");
    expect(dt).not.toContain("text-muted-foreground");
    expect(dt).not.toContain("text-foreground");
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
