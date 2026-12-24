import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Banner } from "../src/components/banner.tsx";
import { Masthead } from "../src/components/masthead.tsx";
import { TabNav, TabNavLink } from "../src/components/tab-nav.tsx";
import { Tabs, TabsList, TabsTrigger } from "../src/components/tabs.tsx";
import { partCascaded } from "./part-css.ts";

/** A TabNav and a set of tabs, each standing in a bar's row, as a site's sections do. */
function Row({ name }: { name: string }) {
  return (
    <div className="flex h-11 items-stretch">
      <TabNav aria-label={`${name} sections`}>
        <TabNavLink href="#a" current>
          A
        </TabNavLink>
      </TabNav>
      <Tabs defaultValue="a">
        <TabsList aria-label={`${name} views`}>
          <TabsTrigger value="a">A</TabsTrigger>
        </TabsList>
      </Tabs>
    </div>
  );
}

// A row of tabs once laid a rule on the rule of the bar it stood in, a pixel past its box. A
// masthead has none there: the pixel past its foot was the page's, and a click there landed on the
// tabs, which drew nothing there (UI-531). The current tab is a block now, and no row reaches out of
// any bar.
describe("a row of tabs in a bar", () => {
  it("keeps inside its box, and draws no rule, on any bar", () => {
    render(
      <>
        <Banner>
          <Row name="Banner" />
        </Banner>
        <Masthead>
          <Row name="Masthead" />
        </Masthead>
      </>,
    );
    for (const name of ["Banner", "Masthead"]) {
      const nav = screen.getByRole("navigation", { name: `${name} sections` });
      const list = screen.getByRole("tablist", { name: `${name} views` });
      const strip = list.closest("[data-slot=tabs-strip]") as Element;
      const tab = list.querySelector("[role=tab]") as Element;
      for (const el of [nav, strip, tab])
        for (const property of ["margin-bottom", "border-bottom-width"])
          expect(partCascaded(el, property), `${name} ${property}`).toBe(
            undefined,
          );
    }
  });
});
