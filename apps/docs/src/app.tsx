import { Pane } from "@orz/ui/components/pane";
import { Toaster } from "@orz/ui/components/sonner";
import {
  StickyTitle,
  StickyTitleActions,
  StickyTitleSection,
  StickyTitleText,
  StickyTitleTop,
} from "@orz/ui/components/sticky-title";
import { TextLink } from "@orz/ui/components/text-link";
import { useScrollInsets } from "@orz/ui/hooks/scroll-insets";
import { clsx } from "clsx";
import { type ReactNode, type RefObject, useEffect, useRef } from "react";
import { SiteBreadcrumb } from "./crumbs.tsx";
import { documentTitle } from "./head.ts";
import { ClientOnly } from "./hydrated.tsx";
import { InTheDemos } from "./in-the-demos.tsx";
import {
  PageContents,
  PageFooter,
  Sidebar,
  SiteHeader,
  Toc,
  useActiveHeading,
  usePageToc,
} from "./layout.tsx";
import { mdxComponents } from "./mdx.tsx";
import type { PageMeta, TocEntry } from "./page.ts";
import { loadedPage, nav } from "./pages.ts";
import { Link, useRouter } from "./router.tsx";
import { trail } from "./routes.ts";

function NotFound() {
  return (
    <ReadingPage>
      <article>
        <h1 className="font-semibold text-heading-1 tracking-tight md:text-heading-1-wide">
          Page not found
        </h1>
        <p className="mt-3 text-muted-foreground">
          Nothing lives at this address.{" "}
          <TextLink asChild>
            <Link to="/">Go to the home page</Link>
          </TextLink>
          .
        </p>
      </article>
    </ReadingPage>
  );
}

/** The room either side of the sheet's text, the held title's too, so it stands over the text's first letter. */
const SHEET_INSET =
  "pr-[max(1.25rem,env(safe-area-inset-right))] pl-[max(1.25rem,env(safe-area-inset-left))] md:px-10";

/**
 * A page that is read rather than used, laid out as an app is: the window is
 * the shell, and the article is one sheet of paper on it, running from the
 * header to the window's foot and centred in the window. The way around it (the
 * sidebar, the contents) stands on the shell beside it. The sheet turns a corner
 * where it meets the shell on two sides. The first column keeps the sidebar's
 * room on a page without one, so the sheet starts at one place on every page,
 * and a sidebar pushes it aside only once the window is too narrow to centre
 * it. On a phone the sheet is the screen. On paper the article is all there is,
 * and in no grid: Firefox breaks none across sheets, and left the first empty.
 */
function ReadingPage({
  sidebar,
  toc,
  after,
  sticky,
  children,
}: {
  sidebar?: ReactNode;
  toc?: ReactNode;
  /** What leads on, at the sheet's foot. */
  after?: ReactNode;
  /** The page's title, held at the sheet's head once its own has scrolled away. */
  sticky?: ReactNode;
  /** The article, which takes the sheet. */
  children: ReactNode;
}) {
  return (
    <div className="grid flex-1 grid-cols-1 md:grid-cols-[minmax(15rem,1fr)_2.5rem_minmax(0,48rem)_2.5rem_minmax(max(0px,env(safe-area-inset-right)_-_2.5rem),1fr)] md:bg-sidebar xl:grid-cols-[minmax(15rem,1fr)_2.5rem_minmax(0,48rem)_2.5rem_minmax(14rem,1fr)] print:block">
      {sidebar && (
        <div className="col-start-1 row-start-1 hidden md:block print:hidden">
          {sidebar}
        </div>
      )}
      {/* The sheet spans the text and the gaps either side of it, which
          become its padding; below xl it runs to the window's edge. */}
      <main
        className={clsx(
          "col-span-full row-start-1 flex flex-col md:grid md:grid-cols-subgrid xl:col-end-5 print:block",
          sidebar && "md:ml-60 print:ml-0",
        )}
      >
        <Pane className="flex flex-1 flex-col bg-background md:col-start-2 md:col-end-5 md:rounded-ss-(--orz-radius-paper) md:shadow-seam xl:rounded-se-(--orz-radius-paper)">
          {sticky}
          <div className={clsx(SHEET_INSET, "flex-1 py-8 md:py-10")}>
            {children}
          </div>
          {after && (
            <div className={clsx(SHEET_INSET, "pb-8 md:pb-10")}>{after}</div>
          )}
        </Pane>
      </main>
      {toc && (
        <div className="col-start-5 row-start-1 hidden md:block print:hidden">
          {toc}
        </div>
      )}
    </div>
  );
}

/**
 * The page's title held at the sheet's head, under the site header, once the article's own
 * has scrolled away, with the section being read as the page's contents mark it.
 */
function PageStickyTitle({
  heading,
  toc,
  meta,
  route,
}: {
  heading: RefObject<HTMLHeadingElement | null>;
  toc: TocEntry[];
  meta: PageMeta;
  route: string;
}) {
  const entries = usePageToc(toc, route);
  const active = useActiveHeading(entries);
  const section = entries.find((entry) => entry.id === active)?.text;
  const title = useRef<HTMLDivElement>(null);
  useScrollInsets({ top: [title] });
  return (
    <StickyTitle
      ref={title}
      data-held-title=""
      watch={heading}
      className="top-(--site-header)"
      barClassName={SHEET_INSET}
    >
      <StickyTitleText>{meta.title}</StickyTitleText>
      {section && <StickyTitleSection>{section}</StickyTitleSection>}
      <StickyTitleActions>
        <StickyTitleTop />
      </StickyTitleActions>
    </StickyTitle>
  );
}

export function App() {
  const { route } = useRouter();
  const page = loadedPage(route);
  const meta = page?.meta;
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    document.title = documentTitle(meta);
  }, [meta]);

  const chain = trail(nav, route);
  // The top-level section the page is in; Home is in none.
  const section = chain[1];
  let body: ReactNode;
  if (!page || !meta) {
    body = <NotFound />;
  } else if (meta.layout === "bare") {
    body = (
      <main
        // A bare page lays out its own padding; the safe area adds to it.
        className="flex-1 pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]"
        data-pagefind-body
        // The bare page's own h1 is a headline, not its name.
        data-pagefind-meta="title[data-title]"
        data-title={meta.title}
      >
        <page.default components={mdxComponents} />
      </main>
    );
  } else {
    body = (
      <ReadingPage
        sidebar={
          section !== undefined &&
          section.children.length > 0 && <Sidebar section={section} />
        }
        toc={<Toc toc={page.toc} meta={meta} route={route} />}
        after={section && <PageFooter section={section} route={route} />}
        sticky={
          <PageStickyTitle
            heading={heading}
            toc={page.toc}
            meta={meta}
            route={route}
          />
        }
      >
        <article data-pagefind-body>
          <SiteBreadcrumb
            route={route}
            end="parent"
            size="sm"
            flush
            className="mb-1"
          />
          <h1
            ref={heading}
            className="font-semibold text-heading-1 tracking-tight md:text-heading-1-wide"
          >
            {meta.title}
          </h1>
          {meta.description && (
            <p className="mt-3 max-w-prose text-prose-lg text-muted-foreground">
              {meta.description}
            </p>
          )}
          <PageContents toc={page.toc} meta={meta} route={route} />
          <div className="mt-8">
            <page.default components={mdxComponents} />
          </div>
          <InTheDemos route={route} />
        </article>
      </ReadingPage>
    );
  }
  return (
    <div className="flex min-h-dvh flex-col text-prose">
      <SiteHeader section={section} />
      {body}
      {/* Here rather than beside App, so the server and the client render
          one tree and React's ids line up on hydration. */}
      <ClientOnly>
        <Toaster />
      </ClientOnly>
    </div>
  );
}
