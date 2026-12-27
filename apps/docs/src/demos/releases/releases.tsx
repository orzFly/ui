import { Badge } from "@orz/ui/components/badge";
import { ConfirmDialog } from "@orz/ui/components/confirm-dialog";
import { Pane, PaneGroup } from "@orz/ui/components/pane";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@orz/ui/components/sheet";
import { Timestamp, TimestampProvider } from "@orz/ui/components/timestamp";
import { TooltipProvider } from "@orz/ui/components/tooltip";
import { UnsavedChangesDialog } from "@orz/ui/components/unsaved-changes-dialog";
import { useMediaQuery } from "@orz/ui/hooks/use-media-query";
import { usePagedAppend } from "@orz/ui/hooks/use-paged-append";
import { useSelection } from "@orz/ui/hooks/use-selection";
import { copyToClipboard } from "@orz/ui/lib/clipboard";
import { ansiContent, logContent } from "@orz/ui-ansi";
import { asciinemaContent } from "@orz/ui-asciinema";
import { codeContent, patchContent } from "@orz/ui-code";
import { ContentRenderers } from "@orz/ui-content";
import {
  AttachmentViewerProvider,
  imageContent,
} from "@orz/ui-content/attachment";
import { hexContent } from "@orz/ui-hex/content";
import { jsonContent } from "@orz/ui-json/content";
import { mermaidContent } from "@orz/ui-mermaid";
import { clsx } from "clsx";
import {
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { ClientOnly } from "../../hydrated.tsx";
import { useStableActions } from "../stable-actions.ts";
import {
  DEFAULT_FILTERS,
  ENV_COLORS,
  type Env,
  FIRST_OPEN,
  type Filters,
  INCIDENTS,
  ME,
  matches,
  NOW,
  nextEnv,
  openIncidents,
  PAGE,
  PROMOTION_ORDER,
  RELEASES,
  type Release,
  type Tag,
} from "./data.ts";
import { type DetailActions, Details, type Tab } from "./details.tsx";
import { HeadingLevel } from "./headings.tsx";
import { type KeyAction, ShortcutsDialog, useReleaseKeys } from "./keys.tsx";
import { type Place, useReleasesPlace } from "./location.ts";
import { type Plan, planOf, samePlan } from "./overview.tsx";
import { type Navigation, NavigationContext } from "./parts.tsx";
import {
  type Grouping,
  type ListActions,
  ReleaseBar,
  ReleaseTable,
} from "./release-list.tsx";
import { ScheduleDialog } from "./schedule-dialog.tsx";
import { IncidentsSection, ServicesSection } from "./sections.tsx";
import { SettingsSheet } from "./settings-sheet.tsx";
import { Sidebar } from "./sidebar.tsx";
import { ReleaseSearch, TopBar } from "./top-bar.tsx";

// In the order the registry tries them: a diagram fence before code, a log before codeContent,
// which would take it as plain text, and hexContent last, for whatever binary is left.
const RENDERERS = [
  mermaidContent,
  logContent,
  ansiContent,
  asciinemaContent,
  imageContent(),
  jsonContent,
  patchContent,
  codeContent,
  hexContent,
];

/** Tailwind's `xl`, from which the sidebar stands beside the list rather than in a sheet. */
const XL_UP = "(min-width: 1280px)";

const named = (ids: readonly string[]) =>
  ids.length === 1
    ? (ids[0] ?? "").replace("@", " ")
    : `${ids.length} releases`;

/** The next patch version of the service's newest release: what deploying main ships as. */
function nextVersion(releases: readonly Release[], release: Release): string {
  const newest = releases.find((each) => each.service === release.service);
  const [major = 0, minor = 0, patch = 0] = (newest ?? release).version
    .slice(1)
    .split(".")
    .map(Number);
  return `v${major}.${minor}.${patch + 1}`;
}

/** Drawn on the wide screens that have room for it; on the others the sidebar is a sheet's. */
function WhenWide({ children }: { children: ReactNode }) {
  return useMediaQuery(XL_UP) ? children : null;
}

/**
 * How wide an embedded console must be to keep its places in a sidebar: room for the list between
 * the sidebar and the details. The page that embeds it decides its width, not the screen.
 */
const SIDEBAR_FROM = 960;

/** Whether the element is at least `min` wide, measured before paint and on every resize. */
function useAtLeast(target: RefObject<HTMLElement | null>, min: number) {
  const [wide, setWide] = useState(false);
  useLayoutEffect(() => {
    const element = target.current;
    if (element === null || !Number.isFinite(min)) return;
    const measure = () => setWide(element.clientWidth >= min);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [target, min]);
  return wide;
}

/**
 * A release console: every release of every service, filtered from the sidebar, the search and
 * the list's bar, with the open one's plan, run, diff, recording, config, artifacts and notes
 * beside it. `embedded` draws it inside another page: its place stays in the component rather
 * than the address, and its headings start a level down. `tab` is the details tab a page that
 * embeds it shows: the console opens on it and switches to it whenever it changes, and the
 * visitor's own clicks on the tabs still switch them.
 */
export function Releases({
  embedded = false,
  tab: given,
}: {
  embedded?: boolean;
  tab?: Tab;
}) {
  const { place, hrefOf, go } = useReleasesPlace(embedded);
  const [releases, setReleases] = useState<readonly Release[]>(RELEASES);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [grouping, setGrouping] = useState<Grouping>("flat");
  // Off until asked: a capture, a test and a visitor reading the home page all see a still list.
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [tab, setTab] = useState<Tab>(given ?? "overview");
  // Adjusted while rendering rather than in an effect, so the new tab is drawn in the same pass.
  const [lastGiven, setLastGiven] = useState(given);
  if (lastGiven !== given) {
    setLastGiven(given);
    if (given !== undefined) setTab(given);
  }
  const [plans, setPlans] = useState<Record<string, Plan>>({});
  const [draft, setDraft] = useState<{ id: string; plan: Plan } | null>(null);
  const [envColors, setEnvColors] = useState(ENV_COLORS);
  const [order, setOrder] = useState<Env[]>([...PROMOTION_ORDER]);
  const [defaultEnv, setDefaultEnv] = useState<Env>("staging");
  const [watching, setWatching] = useState<readonly string[]>([]);
  const [pending, setPending] = useState<{ go: () => void } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [settings, setSettings] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [synced, setSynced] = useState(NOW);
  const titleId = useId();
  const root = useRef<HTMLDivElement>(null);
  // Only an embedded console measures itself; on its own page the screen decides (WhenWide).
  const ownWide = useAtLeast(
    root,
    embedded ? SIDEBAR_FROM : Number.POSITIVE_INFINITY,
  );

  const releasesRef = useRef(releases);
  releasesRef.current = releases;

  // Live: a release on its way out takes more traffic every few seconds, as a console polling its
  // deploys would show it.
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => {
      setReleases((all) =>
        all.map((each) =>
          each.status === "rolling"
            ? each.rollout >= 95
              ? { ...each, status: "live", rollout: 100 }
              : { ...each, rollout: each.rollout + 5 }
            : each,
        ),
      );
      setSynced((was) => was + 6000);
    }, 6000);
    return () => clearInterval(timer);
  }, [live]);

  const matching = useMemo(
    () =>
      releases.filter((release) =>
        matches(release, place.view, place.q, filters),
      ),
    [releases, place.view, place.q, filters],
  );
  const searchKey = JSON.stringify([place.view, place.q, filters]);
  const paged = usePagedAppend<number>(searchKey);
  const shown = PAGE + paged.pages.reduce((sum, n) => sum + n, 0);
  const rows = useMemo(() => matching.slice(0, shown), [matching, shown]);
  const focusRequested = useRef(false);
  const selection = useSelection(
    useMemo(() => rows.map((row) => row.id), [rows]),
  );
  const clearSelection = selection.clear;

  // A new place or search is a new list: what was picked in the last one is let go, and the
  // place's releases are fetched, which takes a moment.
  const firstView = useRef(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs per place, not per render.
  useEffect(() => {
    if (firstView.current) {
      firstView.current = false;
      return;
    }
    clearSelection();
    setLoading(true);
    const timer = setTimeout(() => setLoading(false), 450);
    return () => clearTimeout(timer);
  }, [place.view]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs per search, not per render.
  useEffect(() => clearSelection(), [place.q]);
  // On a phone the details show while the place names a release: an address that names one, read
  // once the page is hydrated, or Back to one.
  useEffect(() => setPhoneOpen(place.release !== undefined), [place.release]);

  const counts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const each of releases) {
      counts[each.author] = (counts[each.author] ?? 0) + 1;
    }
    return counts;
  }, [releases]);

  const release =
    releases.find((each) => each.id === (place.release ?? FIRST_OPEN)) ??
    releases[0];
  const saved = release
    ? (plans[release.id] ?? planOf(release, envColors[release.env]))
    : null;
  const plan =
    release && draft?.id === release.id ? draft.plan : (saved ?? null);
  const dirty =
    !!release &&
    draft?.id === release.id &&
    saved !== null &&
    !samePlan(draft.plan, saved);

  /** Runs `next` at once, or after the reader agrees to drop the plan's unsaved edits. */
  const guard = (next: () => void) => {
    if (dirty) setPending({ go: next });
    else next();
  };

  const { open } = useStableActions({
    /** Goes to a place, asking first when the open release's plan has unsaved edits. */
    open: (to: Place) => {
      const move = () => {
        if (release && to.release !== place.release) setDraft(null);
        setMenu(false);
        if (to.release !== undefined) setPhoneOpen(true);
        go(to);
      };
      // A move to where the reader already is (Clear filters, when only the filters held in
      // state narrowed the list) leaves the plan's edits where they are, so it asks nothing.
      if (hrefOf(to) === hrefOf(place)) move();
      else guard(move);
    },
  });
  const navigation = useMemo(
    (): Navigation => ({ place, hrefOf, open }),
    [place, hrefOf, open],
  );
  const openRelease = (id: string) =>
    navigation.open({ ...place, section: "releases", release: id });

  const filter = (patch: Partial<Filters>) => {
    selection.clear();
    setFilters((was) => ({ ...was, ...patch }));
  };

  const change = (
    ids: readonly string[],
    patch: (r: Release) => Release,
    message: string,
    /** Keep the rows picked, for a change that leaves them where they were (a tag). */
    keep = false,
  ) => {
    // What the touched releases were: Undo puts back these alone, so a change made since to
    // another release, or Live's progress, stands.
    const before = new Map(
      releasesRef.current
        .filter((each) => ids.includes(each.id))
        .map((each) => [each.id, each] as const),
    );
    setReleases((all) =>
      all.map((each) => (before.has(each.id) ? patch(each) : each)),
    );
    if (!keep) selection.clear();
    toast(message, {
      action: {
        label: "Undo",
        onClick: () =>
          setReleases((all) => all.map((each) => before.get(each.id) ?? each)),
      },
    });
  };

  const nextOf = useCallback(
    (each: Release) => nextEnv(each.env, order),
    [order],
  );

  /** Moves the traffic back to the releases before these: done at once, and Undo moves it again. */
  const rollBack = (ids: readonly string[]) =>
    change(
      ids,
      (r) => ({ ...r, status: "rolled-back", rollout: 0 }),
      `Rolled back ${named(ids)}`,
    );

  const promote = (ids: readonly string[]) => {
    const movable = ids.filter((id) => {
      const each = releasesRef.current.find((r) => r.id === id);
      return each !== undefined && nextOf(each) !== null;
    });
    if (movable.length === 0) return;
    const one = releasesRef.current.find((r) => r.id === movable[0]);
    const to = movable.length === 1 && one ? nextOf(one) : null;
    change(
      movable,
      (r) => ({ ...r, env: nextOf(r) ?? r.env, status: "queued", rollout: 0 }),
      to
        ? `Promoting ${named(movable)} to ${to}`
        : `Promoting ${named(movable)}`,
    );
  };

  const deploy = (env: Env, at?: string) => {
    if (!release) return;
    const version = nextVersion(releasesRef.current, release);
    const fresh: Release = {
      id: `${release.service}@${version}`,
      version,
      service: release.service,
      env,
      title: `Deploy main to ${env}`,
      status: "queued",
      rollout: 0,
      author: ME,
      at: at ?? new Date(synced).toISOString(),
      commit: release.commit,
      tags: [],
    };
    setReleases((all) => [fresh, ...all]);
    toast(
      at
        ? `Scheduled ${release.service} ${version} for ${env}`
        : `Deploying ${release.service} ${version} to ${env}`,
      {
        action: {
          label: "Undo",
          onClick: () =>
            setReleases((all) => all.filter((each) => each.id !== fresh.id)),
        },
      },
    );
  };

  const onList = useStableActions<Omit<ListActions, "nextOf">>({
    onOpen: openRelease,
    onPromote: promote,
    onRedeploy: (id) =>
      change(
        [id],
        (r) => ({ ...r, status: "queued", rollout: 0 }),
        `Deploying ${named([id])} again`,
      ),
    onRollback: (ids) => ids.length > 0 && rollBack(ids),
    onCopyLink: (ids) => {
      const links = ids.map((id) =>
        new URL(
          hrefOf({ ...place, section: "releases", release: id }),
          location.href,
        ).toString(),
      );
      void copyToClipboard(
        links.join("\n"),
        ids.length === 1 ? "Link copied" : `${ids.length} links copied`,
      );
    },
    onTag: (ids, tag: Tag, on) =>
      change(
        ids,
        (each) => ({
          ...each,
          tags: on
            ? [...new Set([...each.tags, tag])]
            : each.tags.filter((t) => t !== tag),
        }),
        on ? `Tagged ${named(ids)} ${tag}` : `Took ${tag} off ${named(ids)}`,
        true,
      ),
    onDeploy: (env) => deploy(env),
    onSchedule: () => setScheduling(true),
  });
  const listActions = useMemo(
    (): ListActions => ({ ...onList, nextOf }),
    [onList, nextOf],
  );
  const {
    onFilter,
    onServices,
    onShowAll,
    onLoadMore,
    onMenu,
    onSettings,
    onShortcuts,
  } = useStableActions({
    onMenu: () => setMenu(true),
    onSettings: () => setSettings(true),
    onShortcuts: () => setShortcuts(true),
    onFilter: filter,
    onServices: (services: Filters["services"]) => filter({ services }),
    onShowAll: () => {
      setFilters(DEFAULT_FILTERS);
      selection.clear();
    },
    onLoadMore: () => {
      focusRequested.current = true;
      paged.append(
        () =>
          new Promise<number>((resolve) =>
            setTimeout(() => resolve(PAGE), 600),
          ),
      );
    },
  });
  const clear = useMemo(
    () => ({
      to: { ...place, view: "all" as const, q: "" },
      onShow: onShowAll,
    }),
    [place, onShowAll],
  );
  const left = matching.length - rows.length;
  const more = useMemo(
    () => ({
      left,
      pending: paged.pending,
      error: paged.error,
      focusRequested,
      onLoadMore,
    }),
    [left, paged.pending, paged.error, onLoadMore],
  );

  const retry = () => {
    if (release?.status !== "failed") return;
    change(
      [release.id],
      (r) => ({ ...r, status: "rolling", rollout: 5 }),
      `Retrying ${named([release.id])}`,
    );
  };

  const detailActions: DetailActions | undefined =
    release && saved
      ? {
          onBack: () => setPhoneOpen(false),
          onRetry: retry,
          onRollback: () => rollBack([release.id]),
          onPromote: nextOf(release) ? () => promote([release.id]) : undefined,
          onDelete: () => setDeleting(release.id),
          onWatch: (on) => {
            setWatching((all) =>
              on ? [...all, release.id] : all.filter((id) => id !== release.id),
            );
            toast(
              on
                ? `Watching ${named([release.id])}`
                : `Stopped watching ${named([release.id])}`,
            );
          },
          onSave: () => {
            if (!plan || !dirty) return;
            setPlans((all) => ({ ...all, [release.id]: plan }));
            // The list's row shows the title and traffic the plan now says.
            setReleases((all) =>
              all.map((each) =>
                each.id === release.id
                  ? { ...each, title: plan.title, rollout: plan.rollout }
                  : each,
              ),
            );
            setEnvColors((all) => ({ ...all, [release.env]: plan.envColor }));
            setDraft(null);
            toast(`Saved the plan for ${named([release.id])}`);
          },
          onDiscard: () => setDraft(null),
          onPlan: (patch) =>
            setDraft((was) => ({
              id: release.id,
              plan: {
                ...(was?.id === release.id ? was.plan : saved),
                ...patch,
              },
            })),
        }
      : undefined;

  /** What a key acts on: the focused row, else the open release. */
  const focusedRow = () =>
    (document.activeElement as HTMLElement | null)?.closest<HTMLElement>(
      "[data-release]",
    )?.dataset.release;
  const focusRow = (id: string) =>
    root.current
      ?.querySelector<HTMLElement>(`[data-release="${CSS.escape(id)}"] a`)
      ?.focus();
  const onKeyDown = useReleaseKeys((action: KeyAction) => {
    const ids = rows.map((row) => row.id);
    const at = focusedRow() ?? release?.id;
    switch (action) {
      case "next":
      case "previous": {
        const i = at === undefined ? -1 : ids.indexOf(at);
        const step = action === "next" ? 1 : -1;
        const to =
          ids[i === -1 ? 0 : Math.max(0, Math.min(ids.length - 1, i + step))];
        if (to !== undefined) focusRow(to);
        return;
      }
      case "select":
        if (at !== undefined && ids.includes(at)) selection.toggle(at);
        return;
      case "open":
        if (at !== undefined) openRelease(at);
        return;
      case "live":
        return setLive((was) => !was);
      case "retry":
        return retry();
      case "settings":
        return setSettings(true);
      case "help":
        return setShortcuts(true);
    }
  });

  const rolling = releases.filter((each) => each.status === "rolling").length;
  const failing = releases.filter((each) => each.status === "failed").length;
  const inProduction = releases.find(
    (each) =>
      each.service === release?.service &&
      each.env === "production" &&
      each.status === "live",
  );
  const sidebar = (
    <Sidebar
      releases={releases}
      services={filters.services}
      onServices={onServices}
      envColors={envColors}
    />
  );
  const aside = (
    <Pane variant="sidebar" edge="end" asChild>
      <aside
        aria-label="Places"
        className="flex min-h-0 flex-col max-xl:hidden"
      >
        {sidebar}
      </aside>
    </Pane>
  );

  return (
    <HeadingLevel value={embedded ? 3 : 2}>
      <NavigationContext value={navigation}>
        <TimestampProvider now={NOW}>
          <ContentRenderers renderers={RENDERERS}>
            <AttachmentViewerProvider>
              <TooltipProvider>
                <PaneGroup
                  ref={root}
                  tabIndex={-1}
                  onKeyDown={onKeyDown}
                  className={clsx(
                    "grid h-full min-h-0 grid-cols-1 grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden outline-none",
                    embedded && ownWide
                      ? "md:grid-cols-[12rem_minmax(0,1fr)_32rem]"
                      : "md:grid-cols-[minmax(0,1fr)_30rem]",
                    !embedded && "xl:grid-cols-[12rem_minmax(0,1fr)_32rem]",
                  )}
                >
                  <TopBar
                    releases={releases}
                    incidents={openIncidents(INCIDENTS).length}
                    defaultEnv={defaultEnv}
                    onDefaultEnv={setDefaultEnv}
                    onMenu={onMenu}
                    onSettings={onSettings}
                    onShortcuts={onShortcuts}
                    sidebar={embedded ? ownWide : undefined}
                    className="col-span-full"
                  />
                  <ClientOnly fallback={aside}>
                    {embedded ? ownWide && aside : <WhenWide>{aside}</WhenWide>}
                  </ClientOnly>
                  {place.section === "releases" ? (
                    <>
                      <Pane asChild>
                        <section
                          aria-label="Releases"
                          className={clsx(
                            "@container flex min-h-0 min-w-0 flex-col",
                            phoneOpen && "max-md:hidden",
                          )}
                        >
                          <Pane
                            variant="toolbar"
                            edge="bottom"
                            className="flex items-center px-2 py-2 md:hidden"
                          >
                            <ReleaseSearch className="min-w-0 flex-1" />
                          </Pane>
                          <ReleaseBar
                            rows={rows}
                            selection={selection}
                            filters={filters}
                            onFilter={onFilter}
                            grouping={grouping}
                            onGrouping={setGrouping}
                            live={live}
                            onLive={setLive}
                            defaultEnv={defaultEnv}
                            actions={listActions}
                          />
                          <div className="flex min-h-0 flex-1 flex-col">
                            <ReleaseTable
                              rows={rows}
                              loading={loading}
                              grouping={grouping}
                              selection={selection}
                              openId={release?.id ?? null}
                              counts={counts}
                              actions={listActions}
                              clear={clear}
                              more={more}
                            />
                          </div>
                        </section>
                      </Pane>
                      <Pane asChild>
                        <section
                          aria-labelledby={titleId}
                          className={clsx(
                            "flex min-h-0 min-w-0 flex-col",
                            !phoneOpen && "max-md:hidden",
                          )}
                        >
                          {release && plan && saved && detailActions && (
                            <Details
                              release={release}
                              releases={releases}
                              titleId={titleId}
                              next={nextOf(release)}
                              watching={watching.includes(release.id)}
                              tab={tab}
                              onTab={setTab}
                              plan={plan}
                              saved={saved}
                              envColor={envColors[release.env]}
                              authorCount={counts[release.author] ?? 0}
                              actions={detailActions}
                            />
                          )}
                        </section>
                      </Pane>
                    </>
                  ) : (
                    <Pane asChild>
                      <section
                        aria-label={
                          place.section === "services"
                            ? "Services"
                            : "Incidents"
                        }
                        className="min-h-0 overflow-y-auto md:col-span-2 xl:col-span-2"
                      >
                        {place.section === "services" ? (
                          <ServicesSection releases={releases} />
                        ) : (
                          <IncidentsSection incidents={INCIDENTS} />
                        )}
                      </section>
                    </Pane>
                  )}
                  <Pane
                    variant="statusbar"
                    asChild
                    className="col-span-full flex items-center gap-3 px-3 py-1 tabular-nums"
                  >
                    <footer>
                      <span>
                        {live ? "Live updates on" : "Live updates off"}
                      </span>
                      <span className="max-sm:hidden">
                        {rolling} rolling · {failing} failed
                      </span>
                      {inProduction && (
                        <span className="flex items-center gap-1 max-md:hidden">
                          <Badge variant="dot" color={envColors.production}>
                            production
                          </Badge>
                          on {inProduction.service} {inProduction.version}
                        </span>
                      )}
                      <span className="ml-auto max-sm:hidden">
                        Synced <Timestamp value={synced} format="time" />
                      </span>
                    </footer>
                  </Pane>
                </PaneGroup>
                <Sheet open={menu} onOpenChange={setMenu}>
                  <SheetContent side="left" className="gap-0">
                    <SheetHeader>
                      <SheetTitle>Places</SheetTitle>
                      <SheetDescription className="sr-only">
                        Environments, saved views and services
                      </SheetDescription>
                    </SheetHeader>
                    <SheetBody className="flex min-h-0 flex-1 flex-col px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
                      <aside
                        aria-label="Places"
                        className="flex min-h-0 flex-1 flex-col"
                      >
                        {sidebar}
                      </aside>
                    </SheetBody>
                  </SheetContent>
                </Sheet>
                <SettingsSheet
                  open={settings}
                  onOpenChange={setSettings}
                  order={order}
                  onOrder={setOrder}
                  envColors={envColors}
                />
                <ShortcutsDialog open={shortcuts} onOpenChange={setShortcuts} />
                <ScheduleDialog
                  open={scheduling}
                  onOpenChange={setScheduling}
                  defaultEnv={defaultEnv}
                  now={synced}
                  onSchedule={(env, at) => {
                    setScheduling(false);
                    deploy(env, at);
                  }}
                />
                <ConfirmDialog
                  open={deleting !== null}
                  onOpenChange={(open) => {
                    if (!open) setDeleting(null);
                  }}
                  title={`Delete ${named(deleting ? [deleting] : [])}?`}
                  description="It leaves the list for good, with its log, its notes and its plan. The releases before and after it keep theirs."
                  confirmLabel="Delete"
                  destructive
                  onConfirm={() => {
                    const id = deleting;
                    setDeleting(null);
                    if (id === null) return;
                    setReleases((all) => all.filter((each) => each.id !== id));
                    selection.clear();
                    toast(`Deleted ${named([id])}`);
                  }}
                />
                <UnsavedChangesDialog
                  open={pending !== null}
                  onStay={() => setPending(null)}
                  onProceed={() => {
                    const next = pending;
                    setPending(null);
                    setDraft(null);
                    next?.go();
                  }}
                />
              </TooltipProvider>
            </AttachmentViewerProvider>
          </ContentRenderers>
        </TimestampProvider>
      </NavigationContext>
    </HeadingLevel>
  );
}
