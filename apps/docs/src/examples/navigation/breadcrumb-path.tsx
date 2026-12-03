import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbMenu,
  BreadcrumbMenuLink,
  BreadcrumbPage,
} from "@orz/ui/components/breadcrumb";
import { Frame } from "@orz/ui/components/frame";
import { Pane } from "@orz/ui/components/pane";
import { isPlainClick } from "@orz/ui/lib/link";
import { type MouseEvent, useState } from "react";

interface Page {
  name: string;
  children?: Page[];
}

const HANDBOOK: Page = {
  name: "Handbook",
  children: [
    {
      name: "Engineering",
      children: [
        {
          name: "Onboarding",
          children: [
            { name: "Laptop setup" },
            { name: "First week" },
            { name: "Access requests" },
          ],
        },
        {
          name: "On call",
          children: [{ name: "Rotation" }, { name: "Escalation" }],
        },
      ],
    },
    {
      name: "Design",
      children: [
        {
          name: "Research",
          children: [{ name: "Interviews" }, { name: "Surveys" }],
        },
      ],
    },
  ],
};

/** The pages from the handbook down to the one named last in `path`. */
function pagesOn(path: readonly string[]): Page[] {
  const pages = [HANDBOOK];
  for (const name of path.slice(1)) {
    const next = pages.at(-1)?.children?.find((page) => page.name === name);
    if (!next) break;
    pages.push(next);
  }
  return pages;
}

const hrefOf = (path: readonly string[]) =>
  `#${path.map((name) => name.toLowerCase().replace(/ /g, "-")).join("/")}`;

// The frame's corner drags it narrower: the levels after the first go into
// the … from the second on, then the first, and only then is the page's name
// cut short. Every level and every row is a link; a plain click goes in
// place, as an app's router would.
export function BreadcrumbPath() {
  const [path, setPath] = useState([
    "Handbook",
    "Engineering",
    "Onboarding",
    "Laptop setup",
  ]);
  const pages = pagesOn(path);
  const go = (to: string[]) => (event: MouseEvent) => {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    setPath(to);
  };
  return (
    <Frame inset className="w-3xl min-w-32 max-w-full resize-x overflow-hidden">
      <Pane
        purpose="banner"
        edge="bottom"
        asChild
        className="flex items-center px-2 py-1.5"
      >
        <header>
          <Breadcrumb aria-label="Handbook">
            {pages.map((page, depth) => {
              const to = path.slice(0, depth + 1);
              const last = depth === pages.length - 1;
              return (
                <BreadcrumbItem key={to.join("/")}>
                  {last ? (
                    <BreadcrumbPage>{page.name}</BreadcrumbPage>
                  ) : (
                    <BreadcrumbLink href={hrefOf(to)} onClick={go(to)}>
                      {page.name}
                    </BreadcrumbLink>
                  )}
                  {!last && (
                    <BreadcrumbMenu label={`Pages in ${page.name}`}>
                      {page.children?.map((child) => {
                        const next = [...to, child.name];
                        return (
                          <BreadcrumbMenuLink
                            key={child.name}
                            href={hrefOf(next)}
                            current={child.name === path[depth + 1]}
                            onClick={go(next)}
                          >
                            {child.name}
                          </BreadcrumbMenuLink>
                        );
                      })}
                    </BreadcrumbMenu>
                  )}
                </BreadcrumbItem>
              );
            })}
          </Breadcrumb>
        </header>
      </Pane>
      <Pane purpose="document" className="px-4 py-6">
        <p className="font-semibold text-heading-3">{pages.at(-1)?.name}</p>
      </Pane>
    </Frame>
  );
}
