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

// What stands beside the sheet stands on the sidebar's fill, so its rows
// highlight and select in the sidebar's state fill, and a part that paints
// the ground it sits on paints the fill.
const ON_SIDEBAR =
  "text-sidebar-foreground [--orz-accent:var(--orz-sidebar-accent)] [--orz-accent-foreground:var(--orz-sidebar-accent-foreground)] [--orz-background:var(--orz-sidebar)]";

/**
 * A page that is read rather than used, tiled as an app is: its article one
 * sheet running from the header to the window's foot, centred in the window,
 * and the way around it (the sidebar, the contents) on the sidebar's fill
 * beside it, met on a hairline; what leads on (previous and next) is a row of
 * tiles under the sheet, on the same seams. The first column keeps the
 * sidebar's room on a page without one, so the sheet starts at one place on
 * every page, and a sidebar pushes it aside only once the window is too
 * narrow to centre it. On a phone the sheet is the screen.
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
  /** Under the sheet, on its seams. */
  after?: ReactNode;
  /** The page's title, held at the sheet's head once its own has scrolled away. */
  sticky?: ReactNode;
  /** The article, which takes the sheet. */
  children: ReactNode;
}) {
  return (
    <div className="grid flex-1 grid-cols-1 md:grid-cols-[minmax(15rem,1fr)_2.5rem_minmax(0,48rem)_2.5rem_minmax(max(0px,env(safe-area-inset-right)_-_2.5rem),1fr)] md:bg-sidebar xl:grid-cols-[minmax(15rem,1fr)_2.5rem_minmax(0,48rem)_2.5rem_minmax(14rem,1fr)]">
      {sidebar && (
        <div
          className={clsx(
            "col-start-1 row-start-1 hidden md:block",
            ON_SIDEBAR,
          )}
        >
          {sidebar}
        </div>
      )}
      {/* The sheet spans the text and the gaps either side of it, which
          become its padding, and takes the height the article leaves; below
          xl it runs to the window's edge. Its sides and the tiles under it
          draw their seams round themselves, a pixel apart. */}
      <main
        className={clsx(
          "col-span-full row-start-1 flex flex-col md:grid md:grid-cols-subgrid md:grid-rows-[1fr_auto] md:gap-y-px xl:col-end-5",
          sidebar && "md:ml-60",
        )}
      >
        <Pane className="flex-1 bg-card [--orz-background:var(--orz-card)] text-card-foreground md:col-start-2 md:col-end-5 md:shadow-seam">
          {sticky}
          <div className="py-8 pr-[max(1.25rem,env(safe-area-inset-right))] pl-[max(1.25rem,env(safe-area-inset-left))] md:px-10 md:py-10">
            {children}
          </div>
        </Pane>
        {after && <div className="md:col-start-2 md:col-end-5">{after}</div>}
      </main>
      {toc && (
        <div
          className={clsx(
            "col-start-5 row-start-1 hidden md:block",
            ON_SIDEBAR,
          )}
        >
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
  return (
    <StickyTitle
      watch={heading}
      className="top-(--site-header)"
      // The text's own inset, so the title stands over the article's first letter.
      barClassName="pr-[max(1.25rem,env(safe-area-inset-right))] pl-[max(1.25rem,env(safe-area-inset-left))] md:px-10"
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
