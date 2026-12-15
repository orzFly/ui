import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Banner } from "../src/components/banner.tsx";
import { Masthead } from "../src/components/masthead.tsx";
import { TabNav, TabNavLink } from "../src/components/tab-nav.tsx";
import { Tabs, TabsList, TabsTrigger } from "../src/components/tabs.tsx";
import { cascaded, rulesOf } from "./cascade.ts";
import { compiledCss } from "./compiled-selectors.ts";

/** A TabNav and a line of tabs, each standing in a bar's row, as a site's sections do. */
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

function parts(name: string) {
  const nav = screen.getByRole("navigation", { name: `${name} sections` });
  const list = screen.getByRole("tablist", { name: `${name} views` });
  const strip = list.closest<HTMLElement>("[data-slot=tabs-strip]");
  if (!strip) throw new Error("no strip");
  return { nav, strip, tab: list.querySelector("[role=tab]") as HTMLElement };
}

// The pixel a line of tabs reaches past its box is there to lay its rule on the rule of the bar
// it stands at the foot of. A masthead has no rule: the pixel past its foot is the page's, and
// a click there landed on the tabs, which drew nothing there (UI-531).
describe("a line of tabs at a bar's foot", () => {
  it("reaches over a ruled bar's rule, and keeps inside a masthead", async () => {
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
    const ruled = parts("Banner");
    const masthead = parts("Masthead");
    const classes = [ruled, masthead].flatMap((group) =>
      Object.values(group).flatMap((el) => [...el.classList]),
    );
    const rules = rulesOf(await compiledCss(classes));
    const reach = (el: Element) => ({
      margin: cascaded(rules, el, "margin-bottom"),
      rule: cascaded(rules, el, "border-bottom-width"),
    });
    // On the banner the TabNav and the strip lay a rule of their own on its rule, and the tab
    // reaches over the strip's, as before.
    expect(reach(ruled.nav)).toEqual({ margin: "-1px", rule: "1px" });
    expect(reach(ruled.strip)).toEqual({ margin: "-1px", rule: "1px" });
    expect(reach(ruled.tab).margin).toBe("-1px");
    // On the masthead none of them reaches past its box, and neither draws a rule it would
    // only keep the room of.
    for (const el of [masthead.nav, masthead.strip]) {
      expect(reach(el)).toEqual({
        margin: "0px",
        rule: "0px",
      });
    }
    expect(reach(masthead.tab).margin).toBe("0px");
  });
});
