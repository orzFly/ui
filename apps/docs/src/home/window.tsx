import { Button } from "@orz/ui/components/button";
import {
  LinkCard,
  LinkCardDescription,
  LinkCardTitle,
} from "@orz/ui/components/link-card";
import { DelayedSkeleton, Skeleton } from "@orz/ui/components/skeleton";
import { Window, WindowTitleBar } from "@orz/ui/components/window";
import { useMediaQuery } from "@orz/ui/hooks/use-media-query";
import { cn } from "@orz/ui/lib/utils";
import { type ThemePref, useTheme } from "@orz/ui/theme";
import { Maximize2Icon } from "lucide-react";
import { lazy, type RefObject, Suspense, useId, useRef, useState } from "react";
import type { Tab } from "../demos/releases/details.tsx";
import { ClientOnly } from "../hydrated.tsx";
import { useFirstInView } from "../in-view.ts";
import { OwnTheme } from "../own-theme.tsx";
import { pages } from "../pages.ts";
import { Link } from "../router.tsx";

/** The demo the window holds: its page names the window, and Open goes there. */
const ROUTE = "/demos/releases/";

/** Tailwind's `xl`, from which the tour has its two columns and the window is drawn. */
const XL_UP = "(min-width: 1280px)";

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
    <DelayedSkeleton aria-busy="true" className="absolute inset-0 p-2">
      <Skeleton className="size-full" />
    </DelayedSkeleton>
  );
}

/**
 * The demo, mounted once the window is wide enough to show and first nears the view, and kept
 * from then on: a window narrowed out of sight keeps its state for when it widens again.
 */
function WindowBody({
  frame,
  tab,
}: {
  frame: RefObject<HTMLElement | null>;
  tab: Tab;
}) {
  const wide = useMediaQuery(XL_UP);
  const near = useFirstInView(frame, { rootMargin: "50% 0px" });
  const [opened, setOpened] = useState(false);
  if (!opened && wide && near) setOpened(true);
  if (!opened) return <Waiting />;
  return (
    <Suspense fallback={<Waiting />}>
      <div className="absolute inset-0">
        <Releases embedded tab={tab} />
      </div>
    </Suspense>
  );
}

/**
 * The tour's window from xl up: the Releases console in a window of its own, named after the
 * demo's page with Open to go there, wearing the theme and the pointer's sizes the tour gives it.
 * `pref` left out is the visitor's own pick; `pointer` left out is the device's own.
 */
export function HomeWindow({
  pref,
  pointer,
  tab,
  className,
}: {
  pref?: ThemePref;
  pointer?: "fine" | "coarse";
  tab: Tab;
  className?: string;
}) {
  const { title } = pageAt(ROUTE);
  const titleId = useId();
  const frame = useRef<HTMLElement>(null);
  const { pref: visitors } = useTheme();
  return (
    <OwnTheme
      eager
      pref={pref ?? visitors}
      pointer={pointer}
      data-pagefind-ignore
      className={cn("max-xl:hidden bg-transparent", className)}
    >
      {/* Tiled beside the tour's words as a pane, square, on the seam rather than floating. */}
      <Window asChild docked="fill" className="shadow-seam">
        <section
          ref={frame}
          aria-labelledby={titleId}
          className="flex h-full min-h-0 flex-col overflow-hidden"
        >
          <WindowTitleBar asChild>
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
          </WindowTitleBar>
          <div className="relative min-h-0 flex-1">
            <ClientOnly fallback={<Waiting />}>
              <WindowBody frame={frame} tab={tab} />
            </ClientOnly>
          </div>
        </section>
      </Window>
    </OwnTheme>
  );
}

/** The window's stand-in below xl, where no window is drawn and no demo fetched: its page, linked. */
export function HomeWindowCard({ className }: { className?: string }) {
  const { title, description } = pageAt(ROUTE);
  return (
    <LinkCard
      asChild
      className={cn("xl:hidden", className)}
      data-pagefind-ignore
    >
      <Link to={ROUTE}>
        <LinkCardTitle>{title}</LinkCardTitle>
        <LinkCardDescription>{description}</LinkCardDescription>
      </Link>
    </LinkCard>
  );
}
