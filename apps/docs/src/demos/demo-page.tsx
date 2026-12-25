import demoApis from "virtual:orz-demo-api";
import { Pane } from "@orz/ui/components/pane";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@orz/ui/components/segmented-control";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@orz/ui/components/sheet";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@orz/ui/components/tabs";
import {
  Toolbar,
  ToolbarButton,
  ToolbarLabel,
  ToolbarSpacer,
} from "@orz/ui/components/toolbar";
import { clsx } from "clsx";
import {
  ArrowUpRightIcon,
  InfoIcon,
  MaximizeIcon,
  MinimizeIcon,
} from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { DraftingLook } from "../../drafting/drafting-look.tsx";
import { SiteBreadcrumb } from "../crumbs.tsx";
import {
  type Pointer,
  PointerSegments,
  useOverlaysFollow,
} from "../example.tsx";
import type { PageMeta } from "../page.ts";
import { loadedPage, pages } from "../pages.ts";
import { BASE, Link, useRouter } from "../router.tsx";
import { storybookHref } from "../routes.ts";
import { pointerOf, useSizes } from "../site-sizes.ts";
import { DemoCode } from "./demo-code.tsx";
import { WearSkin } from "./demo-page-first-frame.tsx";
import {
  setAboutOpen,
  setLookParam,
  setSourceParam,
  useAboutOpen,
  useLookParam,
  useSourceParam,
} from "./demo-page-state.ts";
import { firstFileName } from "./demo-source.ts";

/** The Storybook pages a demo's files use, worked out from their imports. */
const apiOf = (route: string) => demoApis[demoDir(route)] ?? [];

/** Back to the look the skin's demo is still in. */
const leaveSkin = () => setLookParam(null);

/** `/demos/mail/` is the demo in `src/demos/mail/`. */
export const demoDir = (route: string) => route.split("/").at(-2) ?? "";

/**
 * A demo's page: a bar over the demo, which fills the rest of the frame's screen below the site
 * header. The demo's root takes `h-full` and lays itself out in that box; anything taller scrolls
 * inside it. The bar switches between the demo and its source (the files under `src/demos/<page>/`, the
 * files beside them in `src/demos/` they import, and the fixtures), forces either pointer's sizes,
 * opens the About panel with `meta`'s
 * description and `meta.guidelines`, and takes the frame full screen. A demo page is
 * `layout: "bare"`.
 */
export function DemoPage({
  children,
  drafting = false,
}: {
  children: ReactNode;
  /** This demo is also drawn by the skin in drafting/, which the bar switches to. */
  drafting?: boolean;
}) {
  const { route } = useRouter();
  const meta = loadedPage(route)?.meta;
  const dir = demoDir(route);
  const source = useSourceParam();
  const asked = useLookParam();
  const look = drafting ? asked : null;
  const aboutOpen = useAboutOpen();
  const [pointer, setPointer] = useState<Pointer>();
  const sizes = useSizes();
  const preview = useRef<HTMLDivElement>(null);
  useOverlaysFollow(preview, pointer);
  const fullScreen = useFullScreen();
  const [aboutSheet, setAboutSheet] = useState(false);
  const aboutSheetButton = useRef<HTMLButtonElement>(null);
  const about = <About meta={meta} api={apiOf(route)} />;
  return (
    <Tabs
      value={source === null ? "preview" : "code"}
      onValueChange={(value) =>
        setSourceParam(value === "code" ? firstFileName(dir, look) : null)
      }
      className={clsx(
        "gap-0 bg-background",
        fullScreen.on
          ? "fixed inset-0 z-50"
          : "h-[calc(100dvh-var(--site-header))]",
      )}
    >
      {/* 44px under either pointer, past the toolbar's touch spacing. */}
      <Pane
        variant="toolbar"
        edge="bottom"
        className="flex min-h-11 shrink-0 items-stretch gap-2 bg-card px-2 touch:min-h-11 md:gap-3 md:px-4"
      >
        {/* The way down to the demo stands in the bar itself, so it gives up its room, down
            to its least, before the parts beside it shrink. */}
        <SiteBreadcrumb
          route={route}
          end="heading"
          size="sm"
          className="self-center"
        />
        <TabsList
          variant="line"
          data-pagefind-ignore
          className="ml-auto sm:ml-0"
        >
          <TabsTrigger value="preview">Preview</TabsTrigger>
          <TabsTrigger value="code">Code</TabsTrigger>
        </TabsList>
        {/* One bar, so its parts are one size and fold into its ⋯ together. */}
        <Toolbar
          pane={false}
          size="sm"
          aria-label="Demo"
          data-pagefind-ignore
          className="px-0 sm:ml-auto md:min-w-0 md:flex-1"
        >
          <ToolbarSpacer />
          {drafting && (
            <SegmentedControl
              aria-label="Look"
              value={look ?? "default"}
              onValueChange={(value) =>
                setLookParam(value === "drafting" ? value : null)
              }
            >
              {/* A page opened in the skin has its segment pressed before React is here. */}
              <SegmentedControlItem
                value="default"
                data-look-segment="default"
                suppressHydrationWarning
              >
                Default
              </SegmentedControlItem>
              <SegmentedControlItem
                value="drafting"
                data-look-segment="drafting"
                suppressHydrationWarning
              >
                Drafting
              </SegmentedControlItem>
            </SegmentedControl>
          )}
          {source === null && (
            <PointerSegments
              pointer={pointer}
              onChange={setPointer}
              priority={-1}
              className="max-md:hidden"
            />
          )}
          <ToolbarButton
            aria-pressed={aboutOpen}
            onClick={() => setAboutOpen(!aboutOpen)}
            className="max-lg:hidden"
          >
            <InfoIcon />
            <ToolbarLabel>About</ToolbarLabel>
          </ToolbarButton>
          <ToolbarButton
            ref={aboutSheetButton}
            aria-label="About this demo"
            className="lg:hidden"
            onClick={() => setAboutSheet(true)}
          >
            <InfoIcon />
          </ToolbarButton>
          {fullScreen.available && (
            <ToolbarButton
              className="max-md:hidden"
              onClick={fullScreen.toggle}
            >
              {fullScreen.on ? <MinimizeIcon /> : <MaximizeIcon />}
              <ToolbarLabel>
                {fullScreen.on ? "Exit full screen" : "Full screen"}
              </ToolbarLabel>
            </ToolbarButton>
          )}
        </Toolbar>
        <Sheet open={aboutSheet} onOpenChange={setAboutSheet}>
          <SheetContent
            side="bottom"
            className="gap-0"
            // Opened from a bar's command rather than a trigger of its own, it hands the focus
            // back to that command itself.
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              aboutSheetButton.current?.focus();
            }}
          >
            <SheetHeader>
              <SheetTitle>{meta?.title}</SheetTitle>
              <SheetDescription className="sr-only">
                What the demo shows, and the guidelines it puts into practice
              </SheetDescription>
            </SheetHeader>
            {/* A link the Tab key scrolls to stops clear of the edge, its ring whole. */}
            <SheetBody className="scroll-py-2 p-0">{about}</SheetBody>
          </SheetContent>
        </Sheet>
      </Pane>
      <div className="flex min-h-0 flex-1">
        {/* Mounted while hidden, so the demo keeps its state across a look at the code. */}
        <TabsContent
          value="preview"
          forceMount
          // The demo is fixture data and controls; its About panel is what search should find.
          data-pagefind-ignore
          className="min-w-0 flex-1 data-[state=inactive]:hidden"
        >
          <div
            ref={preview}
            data-pointer={pointer}
            // What a demo's picture on /demos/ shows (scripts/wall.ts).
            data-demo-preview
            className="h-full overflow-auto"
          >
            {drafting ? (
              <DraftingLook
                on={look === "drafting"}
                pointer={pointer ?? pointerOf(sizes)}
                onFail={leaveSkin}
              >
                <WearSkin />
                {children}
              </DraftingLook>
            ) : (
              children
            )}
          </div>
        </TabsContent>
        <TabsContent
          value="code"
          data-pagefind-ignore
          className="min-w-0 flex-1"
        >
          <DemoCode
            dir={dir}
            look={look}
            source={source}
            onSource={setSourceParam}
          />
        </TabsContent>
        {/* Rendered while closed too, so search indexes the description it holds. */}
        <Pane edge="start" asChild>
          <aside
            aria-label="About this demo"
            className={clsx(
              "hidden w-80 shrink-0 flex-col",
              aboutOpen && "lg:flex",
            )}
          >
            <div className="min-h-0 flex-1 overflow-y-auto">{about}</div>
          </aside>
        </Pane>
      </div>
    </Tabs>
  );
}

function About({
  meta,
  api,
}: {
  meta: PageMeta | undefined;
  api: readonly string[];
}) {
  const id = useId();
  const guidelines = meta?.guidelines ?? [];
  return (
    <div className="p-5 text-ui">
      {meta?.description && (
        <p className="text-prose text-muted-foreground">{meta.description}</p>
      )}
      {guidelines.length > 0 && (
        <section aria-labelledby={`${id}-guidelines`} className="mt-6">
          <h2 id={`${id}-guidelines`} className="mb-2 font-semibold">
            Guidelines shown here
          </h2>
          <ul className="grid gap-3">
            {guidelines.map(({ route, where }) => (
              <li key={route}>
                <Link
                  to={route}
                  className="inline-flex min-h-8 items-center font-medium underline underline-offset-4"
                >
                  {pageTitle(route)}
                </Link>
                <p className="text-muted-foreground">{where}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {api.length > 0 && (
        <section aria-labelledby={`${id}-components`} className="mt-6">
          <h2 id={`${id}-components`} className="mb-1 font-semibold">
            Components
          </h2>
          {/* A search for an export belongs on the pages that speak of it; an agent reading the
              demo as Markdown learns from here what it is built from. */}
          <ul data-pagefind-ignore data-markdown-keep>
            {api.map((title) => (
              <li key={title}>
                {/* Several packages export a `Content` page, so a demo names the package too. */}
                <a
                  href={storybookHref(BASE, title)}
                  className="inline-flex min-h-8 items-center text-muted-foreground hover:text-foreground"
                >
                  {title.replace(/\/(?:[A-Z]\w*\/)?/, " · ")}
                  <ArrowUpRightIcon className="ml-0.5 size-3.5" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/**
 * The whole document goes full screen rather than the frame: a demo's menus and dialogs portal to
 * `<body>`, outside the frame, and would not show. The frame covers the site header meanwhile.
 * Unavailable where a page cannot go full screen (an iPhone).
 */
function useFullScreen() {
  const [available, setAvailable] = useState(false);
  const [on, setOn] = useState(false);
  useEffect(() => {
    setAvailable(document.fullscreenEnabled);
    const onChange = () => setOn(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      // A page without the frame would be left full screen with nothing to leave it by.
      if (document.fullscreenElement) void document.exitFullscreen();
    };
  }, []);
  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen();
  };
  return { available, on, toggle };
}

const pageTitle = (route: string) =>
  pages.find((page) => page.route === route)?.meta.title ?? route;
