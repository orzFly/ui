import { Button } from "@orz/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@orz/ui/components/card";
import {
  LinkCard,
  LinkCardLabel,
  LinkCardTitle,
} from "@orz/ui/components/link-card";
import { Masthead } from "@orz/ui/components/masthead";
import {
  NavList,
  NavListGroup,
  NavListGroupContent,
  NavListGroupRow,
  NavListGroupToggle,
  NavListHeading,
  NavListItem,
  NavListLink,
} from "@orz/ui/components/nav-list";
import { Pane } from "@orz/ui/components/pane";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@orz/ui/components/sheet";
import { TabNav, TabNavLink } from "@orz/ui/components/tab-nav";
import { ThemeMenu } from "@orz/ui/components/theme-menu";
import { usableViewport, useScrollInsets } from "@orz/ui/hooks/scroll-insets";
import { useSlashShortcut } from "@orz/ui/hooks/use-slash-shortcut";
import { useVisualViewportInsets } from "@orz/ui/hooks/viewport-chrome";
import { isApplePlatform } from "@orz/ui/lib/platform";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  ListIcon,
  MenuIcon,
  SearchIcon,
  SettingsIcon,
} from "lucide-react";
import {
  Fragment,
  type MouseEvent,
  type RefObject,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { ClientOnly } from "./hydrated.tsx";
import { inTheDemosToc } from "./in-the-demos.tsx";
import type { PageMeta, TocEntry } from "./page.ts";
import { nav } from "./pages.ts";
import { BASE, Link, useRouter } from "./router.tsx";
import { type NavNode, pagesIn, storybookHref } from "./routes.ts";
import { SearchBox, SheetSearch } from "./search-box.tsx";
import { useShortcutsEnabled } from "./shortcuts.ts";

/** The top bar's sections: content/'s top-level pages and directories, Home aside. */
const sections = nav.children;

function Logo() {
  return (
    <Link
      to="/"
      className="font-semibold tracking-tight outline-none focus-visible:focus-ring"
    >
      @orz<span className="font-medium text-muted-foreground">/ui</span>
    </Link>
  );
}

/** ThemeMenu's own trigger reads matchMedia while rendering, which the server cannot. */
function ThemeButton() {
  return (
    <ClientOnly
      fallback={
        <Button variant="ghost" size="icon" aria-label="Theme" disabled />
      }
    >
      <ThemeMenu />
    </ClientOnly>
  );
}

/** Whether the phone nav is open, and whether it opened to search. */
type NavOpen = boolean | "search";

/**
 * ⌘K on an Apple keyboard, Ctrl+K elsewhere, reaches the search whether
 * character keys are on or not: a key with a modifier is no stray
 * keystroke, so WCAG 2.1.4 lets it stay. A field that takes the key for
 * itself (`defaultPrevented`) keeps it.
 */
function useSearchKey(onKey: () => void) {
  const latest = useRef(onKey);
  latest.current = onKey;
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || event.altKey || event.shiftKey) {
        return;
      }
      const apple = isApplePlatform();
      const held = apple
        ? event.metaKey && !event.ctrlKey
        : event.ctrlKey && !event.metaKey;
      if (!held || event.defaultPrevented) return;
      event.preventDefault();
      latest.current();
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}

export function SiteHeader({ section }: { section: NavNode | undefined }) {
  const box = useRef<HTMLInputElement>(null);
  const sheetBox = useRef<HTMLInputElement>(null);
  const header = useRef<HTMLElement>(null);
  const held = useRef<HTMLDivElement>(null);
  useScrollInsets({ top: [header, held] });
  const [nav, setNav] = useState<NavOpen>(false);
  // The top bar's box is hidden on a phone; there the key opens the nav at its box.
  const openSearch = () => {
    if (box.current?.checkVisibility()) box.current.focus();
    else setNav("search");
  };
  useSlashShortcut(openSearch, { enabled: useShortcutsEnabled() });
  useSearchKey(openSearch);
  return (
    <Masthead
      asChild
      className="sticky top-0 z-40 h-(--site-header) pt-[env(safe-area-inset-top)]"
    >
      <header ref={header}>
        {/* The room of the page's title held under the header, on every page as in styles.css:
            the held bar itself counts for nothing until it shows, and a jump is what shows it. With
            the 8px the hook adds, it makes the 3.5rem there. */}
        <div ref={held} aria-hidden className="absolute h-12" />
        <div className="flex h-full items-center gap-2 pr-[max(0.75rem,env(safe-area-inset-right))] pl-[max(0.75rem,env(safe-area-inset-left))] md:gap-6 md:pr-[max(1.25rem,env(safe-area-inset-right))] md:pl-[max(1.25rem,env(safe-area-inset-left))]">
          <MobileNav
            section={section}
            open={nav}
            onOpenChange={setNav}
            searchRef={sheetBox}
          />
          <Logo />
          <TabNav aria-label="Site" className="hidden md:flex">
            {sections.map((node) => (
              <TabNavLink key={node.route} current={node === section} asChild>
                <Link to={firstPage(node).route}>{node.title}</Link>
              </TabNavLink>
            ))}
            <TabNavLink href={storybookHref(BASE)}>
              Storybook
              <ArrowUpRightIcon />
            </TabNavLink>
          </TabNav>
          <div className="ml-auto flex items-center gap-1 md:gap-2">
            <SearchBox
              inputRef={box}
              className="hidden w-56 md:block lg:w-64"
            />
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label="Search"
              onClick={() => setNav("search")}
            >
              <SearchIcon />
            </Button>
            <ThemeButton />
            <Button variant="ghost" size="icon" asChild>
              <Link to="/settings/" aria-label="Settings">
                <SettingsIcon />
              </Link>
            </Button>
          </div>
        </div>
      </header>
    </Masthead>
  );
}

/** A section's own page, or its first one when the directory has no index. */
function firstPage(node: NavNode): NavNode {
  return pagesIn(node)[0] ?? node;
}

function MobileNav({
  section,
  open,
  onOpenChange,
  searchRef,
}: {
  section: NavNode | undefined;
  open: NavOpen;
  onOpenChange: (open: NavOpen) => void;
  searchRef: RefObject<HTMLInputElement | null>;
}) {
  const { route } = useRouter();
  useVisualViewportInsets();
  // biome-ignore lint/correctness/useExhaustiveDependencies: a navigation closes the sheet.
  useEffect(() => onOpenChange(false), [route]);
  return (
    <Sheet open={open !== false} onOpenChange={onOpenChange}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          aria-label="Menu"
        >
          <MenuIcon />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="left"
        className="gap-0"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          // Focus on the box would raise a phone's keyboard over a nav the
          // reader opened to browse.
          if (open === "search") searchRef.current?.focus();
          else (event.currentTarget as HTMLElement).focus();
        }}
      >
        <SheetHeader>
          <SheetTitle>
            <Logo />
          </SheetTitle>
          <SheetDescription className="sr-only">
            Site navigation
          </SheetDescription>
        </SheetHeader>
        {/* The search scrolls with the nav, so on a phone held sideways, its keyboard up, the
            results have what height is left. The keyboard covers the sheet's foot rather than
            shrink it, so the body ends above it. */}
        <SheetBody
          data-vv-follow
          className="px-2 pt-0 pb-8"
          style={{ marginBottom: "var(--orz-vv-bottom, 0px)" }}
        >
          <SheetSearch inputRef={searchRef} onPick={() => onOpenChange(false)}>
            <nav aria-label="Site" className="mt-2">
              <NavList className="px-0">
                {sections.map((node) => (
                  <NavListItem key={node.route}>
                    {node.children.length === 0 ? (
                      <NavListLink asChild current={node === section}>
                        <Link to={firstPage(node).route}>{node.title}</Link>
                      </NavListLink>
                    ) : (
                      <NavListGroup>
                        <NavListGroupRow>
                          <NavListLink asChild>
                            <Link to={firstPage(node).route}>{node.title}</Link>
                          </NavListLink>
                          <NavListGroupToggle />
                        </NavListGroupRow>
                        <NavListGroupContent>
                          <NavTree node={node} depth={1} />
                        </NavListGroupContent>
                      </NavListGroup>
                    )}
                  </NavListItem>
                ))}
                <NavListItem>
                  <NavListLink href={storybookHref(BASE)}>
                    Storybook
                    <ArrowUpRightIcon />
                  </NavListLink>
                </NavListItem>
              </NavList>
            </nav>
          </SheetSearch>
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}

/** A section's pages; a directory is a heading over its own. */
function NavTree({ node, depth = 0 }: { node: NavNode; depth?: number }) {
  const { route } = useRouter();
  return (
    <NavList>
      {node.children.map((child) => (
        <NavListItem key={child.route}>
          {child.children.length === 0 ? (
            <NavListLink asChild depth={depth} current={child.route === route}>
              <Link to={child.route}>{child.title}</Link>
            </NavListLink>
          ) : (
            <>
              <NavListHeading asChild depth={depth}>
                <h3>
                  {child.page ? (
                    <Link to={child.route}>{child.title}</Link>
                  ) : (
                    child.title
                  )}
                </h3>
              </NavListHeading>
              <NavTree node={child} depth={depth} />
            </>
          )}
        </NavListItem>
      ))}
    </NavList>
  );
}

// The page paints the shell itself, so what stands on it shows it through, as in a PaneGroup: a
// fill of its own would cover the seam of the sheet beside it.
export function Sidebar({ section }: { section: NavNode }) {
  return (
    <Pane
      variant="sidebar"
      edge="end"
      asChild
      className="sticky top-(--site-header) hidden h-[calc(100dvh-var(--site-header))] w-60 shrink-0 flex-col bg-transparent pl-[max(0px,env(safe-area-inset-left)_-_0.5rem)] md:flex"
    >
      <aside>
        <div className="flex min-h-0 flex-1 flex-col">
          <nav
            aria-label={section.title}
            className="min-h-0 flex-1 overflow-y-auto pt-2 pb-4"
          >
            <NavTree node={section} />
          </nav>
        </div>
      </aside>
    </Pane>
  );
}

/**
 * The heading the reader is in: the last one scrolled up to where a jump to a heading lands it,
 * under the header and the page's held title.
 */
export function useActiveHeading(toc: TocEntry[]): string | undefined {
  const [active, setActive] = useState<string>();
  useEffect(() => {
    const onScroll = () => {
      const line = usableViewport().top || 96;
      let current: string | undefined;
      for (const { id } of toc) {
        const element = document.getElementById(id);
        // A pixel of grace: a heading a jump has just landed lies on the line, not past it.
        if (element && element.getBoundingClientRect().top < line + 1) {
          current = id;
        }
      }
      setActive(current ?? toc[0]?.id);
    };
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, [toc]);
  return active;
}

/** The page's headings, then the demos that show it. */
export function usePageToc(headings: TocEntry[], route: string) {
  return useMemo(
    () => [...headings, ...inTheDemosToc(route)],
    [headings, route],
  );
}

function TocList({
  toc,
  active,
  onPick,
}: {
  toc: TocEntry[];
  active: string | undefined;
  onPick?: (event: MouseEvent<HTMLAnchorElement>, id: string) => void;
}) {
  return (
    <NavList variant="rail">
      {toc.map((entry) => (
        <NavListItem key={entry.id}>
          <NavListLink
            href={`#${entry.id}`}
            current={entry.id === active ? "location" : undefined}
            depth={entry.depth === 3 ? 1 : 0}
            onClick={onPick && ((event) => onPick(event, entry.id))}
          >
            {entry.text}
          </NavListLink>
        </NavListItem>
      ))}
    </NavList>
  );
}

export function Toc({
  toc: headings,
  meta,
  route,
}: {
  toc: TocEntry[];
  meta: PageMeta;
  route: string;
}) {
  const toc = usePageToc(headings, route);
  const active = useActiveHeading(toc);
  const api = meta.api ?? [];
  if (toc.length === 0 && api.length === 0) return null;
  return (
    <Pane
      variant="sidebar"
      edge="start"
      asChild
      className="sticky top-(--site-header) hidden max-h-[calc(100dvh-var(--site-header))] w-56 shrink-0 overflow-y-auto bg-transparent px-4 pt-12 pb-8 text-prose-sm xl:block"
    >
      <aside>
        {toc.length > 0 && (
          <nav aria-label="On this page">
            <p className="mb-2 font-medium">On this page</p>
            <div>
              <TocList toc={toc} active={active} />
            </div>
          </nav>
        )}
        {api.length > 0 && <ApiLinks titles={api} className="mt-6" />}
      </aside>
    </Pane>
  );
}

/**
 * Below xl, where the side column is gone: the page's contents in a sheet
 * opened from the page header, and its Storybook pages on one line beside it.
 */
export function PageContents({
  toc: headings,
  meta,
  route,
}: {
  toc: TocEntry[];
  meta: PageMeta;
  route: string;
}) {
  const toc = usePageToc(headings, route);
  const active = useActiveHeading(toc);
  const [open, setOpen] = useState(false);
  // The sheet keeps the focus until it closes, so the jump waits for that.
  const target = useRef<string | null>(null);
  const api = meta.api ?? [];
  if (toc.length === 0 && api.length === 0) return null;
  return (
    <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-prose-sm xl:hidden">
      {toc.length > 0 && (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="sm" data-pagefind-ignore>
              <ListIcon />
              On this page
            </Button>
          </SheetTrigger>
          <SheetContent
            side="bottom"
            className="gap-0 pb-[max(1rem,env(safe-area-inset-bottom))]"
            onCloseAutoFocus={(event) => {
              const id = target.current;
              target.current = null;
              if (id === null) return;
              event.preventDefault();
              location.hash = id;
            }}
          >
            <SheetHeader className="pb-0">
              <SheetTitle icon={<ListIcon />}>On this page</SheetTitle>
              <SheetDescription className="sr-only">
                The sections of {meta.title}
              </SheetDescription>
            </SheetHeader>
            <SheetBody className="px-5 pt-3 text-prose">
              <nav aria-label="On this page">
                <TocList
                  toc={toc}
                  active={active}
                  onPick={(event, id) => {
                    event.preventDefault();
                    target.current = id;
                    setOpen(false);
                  }}
                />
              </nav>
            </SheetBody>
          </SheetContent>
        </Sheet>
      )}
      {api.length > 0 && (
        // A search for an export belongs where a page's text speaks of it, not on every page
        // that lists it; an agent reading the page as Markdown looks the exports up from here.
        <p
          className="flex flex-wrap items-center gap-x-3"
          data-pagefind-ignore
          data-markdown-keep
        >
          <span className="font-medium">API</span>
          {api.map((title) => (
            // The space draws nothing between flex items, and keeps the links apart as text.
            <Fragment key={title}>
              {" "}
              <a
                href={storybookHref(BASE, title)}
                className="inline-flex min-h-7 items-center text-muted-foreground hover:text-foreground touch:min-h-touch outline-none focus-visible:focus-ring"
              >
                {title.split("/").at(-1)}
                <ArrowUpRightIcon className="ml-0.5 size-3.5" />
              </a>
            </Fragment>
          ))}
        </p>
      )}
    </div>
  );
}

/** The Storybook pages for the components a page is about. */
export function ApiLinks({
  titles,
  className,
}: {
  titles: string[];
  className?: string;
}) {
  const id = useId();
  // A module of its own beside the sheet, so a card rather than a frame, which is set in a
  // surface's flow.
  return (
    <section aria-labelledby={id} data-pagefind-ignore className={className}>
      <Card size="sm">
        <CardHeader>
          <CardTitle id={id}>API</CardTitle>
        </CardHeader>
        <CardContent>
          <ul>
            {titles.map((title) => (
              <li key={title}>
                <a
                  href={storybookHref(BASE, title)}
                  className="inline-flex items-center py-0.5 text-muted-foreground hover:text-foreground touch:min-h-touch outline-none focus-visible:focus-ring"
                >
                  {title.split("/").at(-1)}
                  <ArrowUpRightIcon className="ml-0.5 size-3.5" />
                </a>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </section>
  );
}

/** Previous and next within the section, in nav order. */
export function PageFooter({
  section,
  route,
}: {
  section: NavNode;
  route: string;
}) {
  const order = pagesIn(section);
  const index = order.findIndex((node) => node.route === route);
  if (index < 0 || order.length < 2) return null;
  const previous = order[index - 1];
  const next = order[index + 1];
  return (
    <nav
      aria-label="Previous and next"
      data-pagefind-ignore
      className="grid gap-3 sm:grid-cols-2"
    >
      {previous ? (
        <LinkCard asChild>
          <Link to={previous.route}>
            <LinkCardLabel>
              <ArrowLeftIcon /> Previous
            </LinkCardLabel>
            <LinkCardTitle>{previous.title}</LinkCardTitle>
          </Link>
        </LinkCard>
      ) : (
        <span />
      )}
      {next && (
        <LinkCard asChild className="items-end text-right">
          <Link to={next.route}>
            <LinkCardLabel>
              Next <ArrowRightIcon />
            </LinkCardLabel>
            <LinkCardTitle>{next.title}</LinkCardTitle>
          </Link>
        </LinkCard>
      )}
    </nav>
  );
}
