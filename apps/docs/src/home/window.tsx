import { Button } from "@orz/ui/components/button";
import {
  LinkCard,
  LinkCardDescription,
  LinkCardTitle,
} from "@orz/ui/components/link-card";
import { Pane } from "@orz/ui/components/pane";
import { DelayedSkeleton, Skeleton } from "@orz/ui/components/skeleton";
import { MD_UP, useMediaQuery } from "@orz/ui/hooks/use-media-query";
import { Maximize2Icon } from "lucide-react";
import { lazy, type RefObject, Suspense, useId, useRef, useState } from "react";
import { ClientOnly } from "../hydrated.tsx";
import { useFirstInView } from "../in-view.ts";
import { pages } from "../pages.ts";
import { Link } from "../router.tsx";

/** The demo the window holds: its page names the window, and Open goes there. */
const ROUTE = "/demos/releases/";

// Its own chunk, so the home page's code carries none of it and a phone never fetches it.
const Releases = lazy(() =>
  import("../demos/releases/releases.tsx").then((module) => ({
    default: module.Releases,
  })),
);

function pageAt(route: string) {
  const page = pages.find((entry) => entry.route === route);
  if (!page) throw new Error(`The home window: no page at ${route}`);
  return page.meta;
}

/** The window's body until its demo has loaded: nothing for a moment, then a skeleton. */
function Waiting() {
  return (
    <DelayedSkeleton aria-busy="true" className="absolute inset-0 p-module">
      <Skeleton className="size-full" />
    </DelayedSkeleton>
  );
}

/**
 * The demo, mounted once the window is wide enough to show and first nears the view, and kept
 * from then on: a window narrowed out of sight keeps its state for when it widens again.
 */
function WindowBody({ frame }: { frame: RefObject<HTMLElement | null> }) {
  const wide = useMediaQuery(MD_UP);
  const near = useFirstInView(frame, { rootMargin: "50% 0px" });
  const [opened, setOpened] = useState(false);
  if (!opened && wide && near) setOpened(true);
  if (!opened) return <Waiting />;
  return (
    <Suspense fallback={<Waiting />}>
      <div className="absolute inset-0">
        <Releases embedded />
      </div>
    </Suspense>
  );
}

/**
 * The page's one demo, as a window of its own on the page's ground from md up, named after the
 * demo's page with Open to go there. A phone draws no window and fetches no demo: a link card to
 * the page stands in its place.
 */
export function HomeWindow() {
  const { title, description } = pageAt(ROUTE);
  const titleId = useId();
  const frame = useRef<HTMLElement>(null);
  return (
    <>
      <Pane purpose="window" asChild>
        <section
          ref={frame}
          aria-labelledby={titleId}
          data-pagefind-ignore
          className="flex h-[44rem] min-h-0 flex-col overflow-hidden max-md:hidden"
        >
          <Pane purpose="titlebar" asChild>
            <header className="flex shrink-0 items-center gap-2 py-1 pr-1 pl-3">
              <h2
                id={titleId}
                className="min-w-0 flex-1 truncate font-medium text-ui"
              >
                {title}
              </h2>
              <Button asChild variant="ghost" size="sm">
                <Link to={ROUTE}>
                  <Maximize2Icon aria-hidden />
                  Open
                </Link>
              </Button>
            </header>
          </Pane>
          <div className="relative min-h-0 flex-1">
            <ClientOnly fallback={<Waiting />}>
              <WindowBody frame={frame} />
            </ClientOnly>
          </div>
        </section>
      </Pane>
      <LinkCard asChild className="mx-5 md:hidden" data-pagefind-ignore>
        <Link to={ROUTE}>
          <LinkCardTitle>{title}</LinkCardTitle>
          <LinkCardDescription>{description}</LinkCardDescription>
        </Link>
      </LinkCard>
    </>
  );
}
