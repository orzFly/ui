import { builtinThemes, DEFAULT_STYLE, raymondStyle } from "@orz/themes";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@orz/ui/components/segmented-control";
import { cn } from "@orz/ui/lib/utils";
import type { ThemePref } from "@orz/ui/theme";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import type { Tab } from "../demos/releases/details.tsx";
import { HomeWindow, HomeWindowCard } from "./window.tsx";

/** What a claim shows in the window when it reaches the middle of the screen. */
export type Shows = "pointer" | "theme" | "viewers";
type Stop = "cover" | Shows;
type Pointer = "fine" | "coarse";
type Viewer = Extract<Tab, "log" | "diff" | "recording">;

const themeLabel = (id: string) => {
  const theme = builtinThemes.find((each) => each.id === id);
  if (!theme) throw new Error(`The tour: no built-in theme ${id}`);
  return theme.label;
};

/** The looks the theme claim walks through, in order, and the pick each one is. */
const LOOKS = {
  raymond: {
    label: raymondStyle.label,
    pref: {
      style: raymondStyle.id,
      ui: { theme: "windows-standard", mode: "light" },
    },
  },
  dracula: {
    label: themeLabel("dracula"),
    pref: { style: DEFAULT_STYLE, ui: { theme: "dracula", mode: "dark" } },
  },
  kabushiki: {
    label: themeLabel("kabushiki"),
    pref: { style: DEFAULT_STYLE, ui: { theme: "kabushiki", mode: "light" } },
  },
  "warm-ink": {
    label: themeLabel("warm-ink"),
    pref: { style: DEFAULT_STYLE, ui: { theme: "warm-ink", mode: "light" } },
  },
} satisfies Record<string, { label: string; pref: ThemePref }>;
type Look = keyof typeof LOOKS | "yours";
const CYCLE = Object.keys(LOOKS) as (keyof typeof LOOKS)[];

/** How long the theme claim shows each look before the next. */
export const LOOK_MS = 2200;

const STILL = "(prefers-reduced-motion: reduce)";

/** Where the tour is, and what the visitor picked there; a new stop starts with no picks. */
type Visit = {
  stop: Stop;
  pointer?: Pointer;
  look?: Look;
  viewer?: Viewer;
  /** How many looks the theme claim has walked through. */
  turn: number;
};

type Choice = Partial<Pick<Visit, "pointer" | "look" | "viewer">>;

/** A pick under a claim makes that claim the one shown, wherever the page is scrolled. */
type Tour = { visit: Visit; pick: (stop: Shows, patch: Choice) => void };

const TourContext = createContext<Tour | null>(null);

/** The column's inset, the cover's and the claims' alike, so their words start at one edge. */
const INSET = "px-5 md:px-10 xl:pr-4 xl:pl-8";

/**
 * The home page's first part. From xl: the cover and the claims down a narrow column, and beside
 * them the Releases window, pinned, which shows each claim as it reaches the middle of the screen
 * and leaves once the last claim's words have gone under the site header. Below xl: the cover, a
 * link card to the demo, and the claims as plain sections.
 */
export function HomeTour({
  cover,
  children,
}: {
  cover: ReactNode;
  children: ReactNode;
}) {
  const [visit, setVisit] = useState<Visit>({ stop: "cover", turn: 0 });
  const column = useRef<HTMLDivElement>(null);

  // A line across the middle of the screen; the stop it crosses is the one shown. The stops run
  // edge to edge, so past the cover one always does, until the room under the last.
  useEffect(() => {
    const root = column.current;
    if (root === null) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const stop = (entry.target as HTMLElement).dataset.tourStop as Stop;
          setVisit((now) => (now.stop === stop ? now : { stop, turn: 0 }));
        }
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    for (const stop of root.querySelectorAll("[data-tour-stop]")) {
      observer.observe(stop);
    }
    return () => observer.disconnect();
  }, []);

  const walking = visit.stop === "theme" && visit.look === undefined;
  useEffect(() => {
    // Read here rather than through useMediaQuery, which has no answer on the server.
    if (!walking || matchMedia(STILL).matches) return;
    const timer = setInterval(() => {
      setVisit((now) => ({ ...now, turn: now.turn + 1 }));
    }, LOOK_MS);
    return () => clearInterval(timer);
  }, [walking]);

  const tour: Tour = {
    visit,
    pick: (stop, patch) =>
      setVisit((now) =>
        now.stop === stop ? { ...now, ...patch } : { stop, turn: 0, ...patch },
      ),
  };
  const look = lookOf(visit);

  return (
    <TourContext.Provider value={tour}>
      <div className="grid gap-module xl:mb-24 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <div
          ref={column}
          // The room under the last claim: as tall as the window, less the 18vh under the
          // claim's words, so the window lets go as those words leave under the header.
          className="min-w-0 xl:pb-[calc(100dvh-var(--site-header)-var(--viewport-gap)-2*var(--spacing-module)-18vh)]"
        >
          <div
            data-tour-stop="cover"
            className={cn(
              INSET,
              "pt-10 pb-6 xl:flex xl:min-h-[calc(100dvh-var(--site-header)-var(--viewport-gap)-2*var(--spacing-module))] xl:flex-col xl:justify-center xl:py-0",
            )}
          >
            {cover}
          </div>
          <HomeWindowCard className="mx-5" />
          {children}
        </div>
        <div className="max-xl:hidden">
          <div className="sticky top-[calc(var(--site-header)+var(--spacing-module))] h-[calc(100dvh-var(--site-header)-var(--viewport-gap)-2*var(--spacing-module))]">
            <HomeWindow
              className="h-full"
              pref={look === "yours" ? undefined : LOOKS[look].pref}
              pointer={
                visit.stop === "pointer"
                  ? (visit.pointer ?? "coarse")
                  : undefined
              }
              tab={
                visit.stop === "viewers" ? (visit.viewer ?? "log") : "overview"
              }
            />
          </div>
        </div>
      </div>
    </TourContext.Provider>
  );
}

/** The look the window wears: the visitor's own, save at the theme claim. */
function lookOf(visit: Visit): Look {
  if (visit.stop !== "theme") return "yours";
  return (
    visit.look ?? (CYCLE[visit.turn % CYCLE.length] as (typeof CYCLE)[number])
  );
}

function useTour() {
  const tour = useContext(TourContext);
  if (tour === null) throw new Error("A HomeClaim belongs in a HomeTour");
  return tour;
}

/** The control under a claim, from xl, where the window it drives is drawn. */
function ClaimControl({ shows }: { shows: Shows }) {
  const { visit, pick } = useTour();
  const here = visit.stop === shows;
  if (shows === "pointer") {
    return (
      <SegmentedControl
        className="w-fit"
        aria-label="The window's sizes"
        value={here ? (visit.pointer ?? "coarse") : "fine"}
        onValueChange={(value) => pick(shows, { pointer: value as Pointer })}
      >
        <SegmentedControlItem value="fine">Mouse</SegmentedControlItem>
        <SegmentedControlItem value="coarse">Touch</SegmentedControlItem>
      </SegmentedControl>
    );
  }
  if (shows === "theme") {
    return (
      <SegmentedControl
        className="w-fit"
        aria-label="The window's theme"
        value={here ? lookOf(visit) : "yours"}
        onValueChange={(value) => pick(shows, { look: value as Look })}
      >
        <SegmentedControlItem value="yours">Yours</SegmentedControlItem>
        {CYCLE.map((id) => (
          <SegmentedControlItem key={id} value={id}>
            {LOOKS[id].label}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
    );
  }
  return (
    <SegmentedControl
      className="w-fit"
      aria-label="The window's viewer"
      value={here ? (visit.viewer ?? "log") : "log"}
      onValueChange={(value) => pick(shows, { viewer: value as Viewer })}
    >
      <SegmentedControlItem value="log">Log</SegmentedControlItem>
      <SegmentedControlItem value="diff">Diff</SegmentedControlItem>
      <SegmentedControlItem value="recording">Recording</SegmentedControlItem>
    </SegmentedControl>
  );
}

/**
 * One claim of the tour: its words, and from xl a control for what the window shows of it. Its
 * heading is in ink while the window shows it, quiet while it shows another.
 */
export function HomeClaim({
  shows,
  title,
  children,
}: {
  shows: Shows;
  title: string;
  children: ReactNode;
}) {
  const { visit } = useTour();
  const id = useId();
  return (
    <section
      data-tour-stop={shows}
      aria-labelledby={id}
      className={cn(INSET, "py-8 xl:py-[18vh]")}
    >
      <h2
        id={id}
        className={cn(
          "max-w-[22ch] text-balance font-semibold text-heading-2 tracking-tight transition-colors duration-200 xl:text-heading-1",
          visit.stop !== shows && "xl:text-muted-foreground",
        )}
      >
        {title}
      </h2>
      <p className="mt-3 max-w-[48ch] text-pretty text-muted-foreground text-prose leading-prose">
        {children}
      </p>
      <div className="mt-5 max-xl:hidden" data-pagefind-ignore>
        <ClaimControl shows={shows} />
      </div>
    </section>
  );
}
