import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbMenu,
  BreadcrumbMenuLink,
  BreadcrumbMenuSub,
  BreadcrumbPage,
  BreadcrumbText,
} from "@orz/ui/components/breadcrumb";
import type { ReactNode } from "react";
import { nav } from "./pages.ts";
import { Link } from "./router.tsx";
import { type NavNode, trail } from "./routes.ts";

/**
 * The rows of a level's menu: its pages, each a link, and its directories, each a submenu of
 * its own rows, led by its own page as Overview when it has one. The rows on the way to `route`
 * are marked.
 */
export function rowsUnder(node: NavNode, route: string): ReactNode {
  return node.children.map((child) => {
    if (child.children.length === 0) {
      return (
        <BreadcrumbMenuLink
          key={child.route}
          asChild
          current={child.route === route}
        >
          <Link to={child.route}>{child.title}</Link>
        </BreadcrumbMenuLink>
      );
    }
    return (
      <BreadcrumbMenuSub
        key={child.route}
        label={child.title}
        current={route.startsWith(child.route)}
      >
        {child.page && (
          <BreadcrumbMenuLink asChild current={child.route === route}>
            <Link to={child.route}>Overview</Link>
          </BreadcrumbMenuLink>
        )}
        {rowsUnder(child, route)}
      </BreadcrumbMenuSub>
    );
  });
}

/**
 * The way down the site to `route`, Home left out, each level with a menu of the pages under it.
 * `end` says where it stops: at the page's parent, ending on the parent's menu (`parent`), or at
 * the page itself, as words (`page`) or as the page's `h1` (`heading`). A page with nothing to
 * draw, as one right under Home is with `parent`, gets nothing.
 */
export function SiteBreadcrumb({
  route,
  end,
  size,
  flush,
  className,
}: {
  route: string;
  end: "parent" | "page" | "heading";
  size?: "xs" | "sm" | "default";
  flush?: boolean;
  className?: string;
}) {
  const chain = trail(nav, route).slice(1);
  const levels = end === "parent" ? chain.slice(0, -1) : chain;
  if (levels.length === 0) return null;
  return (
    <Breadcrumb
      size={size}
      flush={flush}
      className={className}
      data-pagefind-ignore
    >
      {levels.map((node, index) => {
        const last = index === levels.length - 1;
        if (last && end !== "parent") {
          return (
            <BreadcrumbItem key={node.route}>
              {end === "heading" ? (
                <BreadcrumbPage asChild>
                  <h1>{node.title}</h1>
                </BreadcrumbPage>
              ) : (
                <BreadcrumbPage>{node.title}</BreadcrumbPage>
              )}
            </BreadcrumbItem>
          );
        }
        return (
          <BreadcrumbItem key={node.route}>
            {node.page ? (
              <BreadcrumbLink asChild>
                <Link to={node.route}>{node.title}</Link>
              </BreadcrumbLink>
            ) : (
              <BreadcrumbText>{node.title}</BreadcrumbText>
            )}
            <BreadcrumbMenu label={`Pages in ${node.title}`}>
              {rowsUnder(node, route)}
            </BreadcrumbMenu>
          </BreadcrumbItem>
        );
      })}
    </Breadcrumb>
  );
}
