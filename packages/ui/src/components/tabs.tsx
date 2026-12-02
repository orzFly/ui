"use client";

import { EllipsisIcon } from "lucide-react";
import { Tabs as TabsPrimitive } from "radix-ui";
import * as React from "react";

import { cn } from "../lib/utils.ts";
import {
  DropdownMenu,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "./dropdown-menu.tsx";
import { Frame } from "./frame.tsx";
import { FrameBarContext } from "./frame-bar-context.ts";
import { OverflowMenu } from "./overflow/menu.tsx";
import { useOverflowPart } from "./overflow/part.ts";
import { useOverflowRoot } from "./overflow/root.ts";
import { OUT_OF_FLOW, slotProps, useComposedRef } from "./overflow/util.ts";
import { type TabNavMeta, TabNavStore } from "./tab-nav/store.ts";
import { ownText, ownWords } from "./tab-nav/words.tsx";
import { CommandTooltip } from "./toolbar/command.tsx";
import { useToolbarUnit } from "./toolbar/store.ts";

type TabsVariant = "default" | "framed" | "pane";

// A strip and a panel read their own set's variant: a set nested in a framed
// or a pane's panel is neither.
const TabsVariantContext = React.createContext<TabsVariant>("default");

// A tab reads its own strip's variant: a default strip's tabs nested in a
// panel under a line are still a default strip's.
const TabsListVariantContext = React.createContext<"default" | "line">(
  "default",
);

/**
 * The set's value and its setter, which the ⋯ menu picks a folded tab with,
 * and whether its tabs run down rather than across.
 */
const TabsValueContext = React.createContext<{
  value: string | undefined;
  change: (value: string) => void;
  vertical: boolean;
}>({ value: undefined, change: () => {}, vertical: false });

/** A strip's row of tabs, for its tabs to fold into its ⋯; `null` for one that never folds. */
const TabsStripContext = React.createContext<TabsStore | null>(null);

/** The slot of a tab's own words, which the current tab cuts short. */
const WORDS = "tabs-trigger-text";

/**
 * A strip's tabs on the row TabNav folds its links on, measured against the
 * strip around them, which also holds the ⋯.
 */
class TabsStore extends TabNavStore {
  strip: HTMLElement | null = null;

  constructor() {
    super({ words: WORDS, full: "--tabs-full", least: "--tabs-least" });
  }

  protected override box(): HTMLElement | null {
    return this.strip;
  }

  /** The current tab: any other one the focus reaches is chosen by it. */
  protected override rescueTarget(back: readonly string[]): string | null {
    for (const record of this.records.values())
      if (record.meta.current && record.el?.isConnected) return record.id;
    return super.rescueTarget(back);
  }
}

/**
 * Tabs and their panels. `variant="framed"` draws the set as one `Frame`: the strip on a
 * `FrameBar`, its lid, which may carry the module's marker, its name and its own controls beside
 * the tabs, and the panels below it: a live example and its source, a sample's states.
 *
 * `variant="pane"` is a set that switches what a whole pane shows, set in the pane's column under
 * its header: the set fills the rest of the column, its strip a line across the pane's full row,
 * its rule meeting the pane's sides, and the current panel fills what is left and scrolls on its
 * own, flush with those sides. What a panel holds pads itself as the pane's content does.
 */
function Tabs({
  className,
  variant = "default",
  value: controlled,
  defaultValue,
  onValueChange,
  orientation,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root> & {
  variant?: TabsVariant;
}) {
  // Held here, not left to Radix, so the ⋯ menu can read the value and set it.
  const [own, setOwn] = React.useState(defaultValue);
  const value = controlled ?? own;
  const change = React.useCallback(
    (next: string) => {
      setOwn(next);
      onValueChange?.(next);
    },
    [onValueChange],
  );
  const shared = React.useMemo(
    () => ({ value, change, vertical: orientation === "vertical" }),
    [value, change, orientation],
  );
  const root = {
    value: value ?? "",
    onValueChange: change,
    orientation,
    ...props,
  };
  return (
    <TabsVariantContext.Provider value={variant}>
      <TabsValueContext.Provider value={shared}>
        {variant === "framed" ? (
          <Frame
            asChild
            className={cn("group/tabs flex flex-col gap-0", className)}
          >
            <TabsPrimitive.Root
              data-slot="tabs"
              data-variant={variant}
              {...root}
            />
          </Frame>
        ) : (
          <TabsPrimitive.Root
            data-slot="tabs"
            data-variant={variant}
            className={cn(
              "group/tabs flex flex-col",
              variant === "pane" ? "min-h-0 flex-1 gap-0" : "gap-2",
              className,
            )}
            {...root}
          />
        )}
      </TabsValueContext.Provider>
    </TabsVariantContext.Provider>
  );
}

/**
 * The tabs' strip. On a `FrameBar`, the lid of `Tabs variant="framed"`, the bar is a raised grey
 * band and the tabs stand in it at its full height, the current one cut out of it into the panel
 * below. Anywhere else there is no panel to cut it into, and the strip is a line: no band, the
 * current tab underlined on the strip's rule. `variant="line"` asks for the line on a bar too,
 * for tabs whose panel does not lie directly under them, as in a toolbar over a pane with its
 * own surface. In `Tabs variant="pane"` the line is the pane's whole row, its rule running from
 * side to side, and the first tab's words stand a card's padding in from the pane's edge.
 *
 * Tabs that do not fit go into a ⋯ at the strip's end, from the last one back, as a TabNav's
 * links do. The current one stays, cutting its words short down to two letters and an ellipsis,
 * and goes last, when not even that fits; the ⋯ then wears the current mark. A tab picked from
 * the ⋯ is current, and so back on the strip. On a `FrameBar` or in a `Toolbar` the strip gives
 * up its tabs before the bar moves anything else into its own ⋯. `className` and `style` are the
 * strip's, the rest the tab list's.
 */
function TabsList({
  className,
  style,
  variant: asked = "default",
  overflowLabel = "More tabs",
  overflowCurrentLabel = defaultCurrentLabel,
  children,
  ref,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> & {
  variant?: "default" | "line";
  /** The ⋯ button's name. */
  overflowLabel?: string;
  /** Its name while the current tab is folded into it. */
  overflowCurrentLabel?: (current: string) => string;
}) {
  // A band whose current tab is cut out into nothing reads as a tab with no
  // panel: off a frame's lid the strip is a line.
  const onLid = React.useContext(FrameBarContext);
  const variant = onLid ? asked : "line";
  const set = React.useContext(TabsVariantContext);
  const tabs = React.useContext(TabsValueContext);
  const [store] = React.useState(() => new TabsStore());
  useOverflowRoot(store);
  const folds = !tabs.vertical;
  const measured = React.useSyncExternalStore(
    store.subscribe,
    () => store.measured,
    () => false,
  );
  const column = React.useSyncExternalStore(
    store.subscribe,
    () => store.result.column,
    () => false,
  );
  const open = React.useSyncExternalStore(
    store.subscribe,
    () => store.overflowOpen,
    () => false,
  );
  const least = React.useSyncExternalStore(
    store.subscribe,
    () => store.boxLeast,
    () => 0,
  );
  // On a toolbar's bar the strip is one of its parts: one that grows into
  // the room the others leave, never below the current tab and the ⋯.
  const unit = useToolbarUnit({
    enabled: folds,
    meta: { priority: "pin", overflowable: false, flex: true },
    measure: (_view, _el, own) => ({
      width: least || own,
      minWidth: least || own,
    }),
  });
  const toolbar = unit.internal?.store;
  const onBar = unit.registered;
  // A pane's strip stands in the set itself, across the pane; one a caller
  // sets on a bar is the bar's part, as any strip there is.
  const pane = set === "pane" && !onLid && !onBar;
  React.useLayoutEffect(() => {
    if (onBar && least > 0) toolbar?.schedule();
  }, [onBar, least, toolbar]);
  const floor = React.useSyncExternalStore(
    toolbar?.subscribe ?? noSubscribe,
    () => toolbar?.result.floors[unit.id],
    () => undefined,
  );
  const stripRef = React.useCallback(
    (el: HTMLElement | null) => {
      if (store.strip && store.strip !== el) store.unobserve(store.strip);
      store.strip = el;
      if (el) store.observe(el);
    },
    [store],
  );
  const rowRef = React.useCallback(
    (el: HTMLElement | null) => {
      if (store.row && store.row !== el) store.unobserve(store.row);
      store.row = el;
      if (el) store.observe(el);
    },
    [store],
  );
  const strip = useComposedRef(stripRef, unit.ref);
  const row = useComposedRef(ref, rowRef);
  return (
    <TabsListVariantContext.Provider value={variant}>
      <TabsStripContext.Provider value={folds ? store : null}>
        <DropdownMenu
          open={open}
          onOpenChange={(next) => store.setOverflowOpen(next)}
        >
          <div
            ref={strip}
            data-slot="tabs-strip"
            data-variant={variant}
            className={cn(
              // Under raymond either strip is the face, its rule the lit edge.
              "group/tabs-list relative flex items-stretch text-muted-foreground raymond:border-(--3d-highlight) raymond:bg-(--3d-face) raymond:px-0.5 raymond:pt-0.5 raymond:text-foreground",
              // The bar is the band. The strip gives back the bar's padding
              // above and below, so its tabs run from the bar's top to its
              // rule, and the current one over the rule into the panel.
              // Under raymond the panel's top edge is the rule.
              variant === "default"
                ? "in-data-frame-bar:-my-0.5 in-data-frame-bar:self-stretch in-data-frame-bar:rounded-none in-data-frame-bar:border-0 in-data-frame-bar:bg-transparent in-data-frame-bar:shadow-none raymond:in-data-frame-bar:-mb-0.5 raymond:in-data-frame-bar:z-1"
                : cn(
                    "self-stretch border-b in-data-frame-bar:border-b-0",
                    // A line lays its rule on the rule of the bar it stands
                    // in; a pane's is the only rule there, its panel under it.
                    pane ? "shrink-0" : "-mb-px",
                  ),
              pane
                ? // The pane's row, which its tabs fold against; before it is
                  // measured, cut off at the pane's edge. As a card's head it
                  // stands off the card's top edge as a header's words do.
                  cn(
                    "w-full min-w-0 in-data-[slot=card]:pt-1",
                    (!folds || !measured) && "overflow-x-clip",
                  )
                : !folds || !measured
                  ? // Not measured yet (a prerendered page): one line, as
                    // wide as its tabs, cut off at its edge. The clip is
                    // sideways only: the current tab reaches over the rule.
                    "w-fit max-w-full min-w-0 overflow-x-clip"
                  : onBar
                    ? // Its least is the bar's floor for it.
                      "min-w-0 grow-1000 basis-0 max-w-(--tabs-full)"
                    : // As wide as its tabs, down to its least; a parent
                      // sized by its content reads the full width.
                      "w-(--tabs-full) max-w-[min(var(--tabs-full),100%)] min-w-[min(var(--tabs-least),100%)]",
              // Its room in a flex row: none to start from, so a shortfall
              // falls on the parts beside it first, down to its least, and
              // first claim on what is spare.
              folds &&
                measured &&
                !onBar &&
                !column &&
                !pane &&
                "grow-1000 basis-0",
              className,
            )}
            style={
              onBar && floor !== undefined
                ? { minWidth: floor, ...style }
                : style
            }
          >
            <TabsPrimitive.List
              ref={row}
              data-slot="tabs-list"
              data-variant={variant}
              // Nothing transitions in the frame a new layout is drawn in
              // (`OverflowStore`'s `markRelayout`).
              className="relative flex min-w-0 items-stretch data-relayout:**:transition-none"
              {...props}
            >
              {children}
            </TabsPrimitive.List>
            {folds && (
              <TabsOverflowTrigger
                store={store}
                line={variant === "line"}
                label={overflowLabel}
                currentLabel={overflowCurrentLabel}
              />
            )}
          </div>
          {folds && (
            <OverflowMenu
              store={store}
              align="start"
              data-slot="tabs-overflow-content"
              className="w-auto min-w-44"
              surface={(items) => (
                <DropdownMenuRadioGroup
                  value={tabs.value ?? ""}
                  onValueChange={tabs.change}
                >
                  {items}
                </DropdownMenuRadioGroup>
              )}
            />
          )}
        </DropdownMenu>
      </TabsStripContext.Provider>
    </TabsListVariantContext.Provider>
  );
}

function defaultCurrentLabel(current: string) {
  return `More tabs (current: ${current})`;
}

const noSubscribe = () => () => {};

// On touch drawn as with a pointer, with a hit area the touch spacing tall,
// and at least that wide, so a tab holding only an icon shares no tap with
// the next. The current one is `data-current`, which the ⋯ wears too while
// the current tab is folded into it.
const TAB =
  "relative -mb-px inline-flex min-h-control shrink-0 items-center justify-center gap-1.5 rounded-item px-3 text-ui font-medium whitespace-nowrap transition-colors outline-none hover:text-foreground focus-visible:focus-ring disabled:pointer-events-none disabled:opacity-50 data-current:text-foreground touch:hit-area touch:min-w-touch";

// A line's current tab has nothing to join, so it is underlined.
const LINE_TAB = "data-current:tab-line-cue";

// The tabs are words on the band, the frame's bar. The current one is cut out
// of it: the frame's ground, which is its card, edged in the frame's
// hairline, and reaching over the bar's rule so it joins the panel. Each tab
// keeps the edges' width when it is not current, so none moves. They are as
// tall as the bar, the touch spacing on touch, which the pixel each reaches
// over its rule fits them into.
const BAND_TAB =
  "border-x border-transparent data-current:z-1 data-current:border-border data-current:font-semibold in-data-frame-bar:data-current:bg-background in-data-frame-bar:min-h-row in-data-frame-bar:touch:min-h-touch";

// Under raymond each tab, of either strip, is raised from the strip with
// rounded top corners, and the current one stands two pixels larger every way
// but down, over its neighbours' edges: raymond has no underlined tab.
const RAYMOND_TAB =
  "raymond:mt-0.5 raymond:[--tab-line-cue:var(--tab-cue)] raymond:rounded-t-[3px] raymond:border-0 raymond:[--focus-offset:-3px] raymond:shadow-[inset_1px_1px_var(--3d-highlight),inset_-1px_0_var(--3d-dark-shadow),inset_-2px_0_var(--3d-shadow)] raymond:data-current:z-1 raymond:data-current:-mx-0.5 raymond:data-current:mt-0 raymond:data-current:bg-(--3d-face) raymond:data-current:px-[calc(var(--spacing)*3+2px)] raymond:data-current:shadow-[inset_1px_1px_var(--3d-highlight),inset_-1px_0_var(--3d-dark-shadow),inset_-2px_0_var(--3d-shadow)]";

/**
 * One tab. In a strip that runs short of room it goes into the strip's ⋯ as a choice of the
 * same name, a disabled one disabled there; the current one cuts its words short first.
 */
function TabsTrigger({
  className,
  value,
  disabled,
  asChild,
  children,
  ref,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  const line = React.useContext(TabsListVariantContext) === "line";
  const store = React.useContext(TabsStripContext);
  const current = React.useContext(TabsValueContext).value === value;
  const part = useOverflowPart<TabNavMeta>({
    store,
    enabled: store !== null,
    kind: "link",
    meta: {
      overflowable: true,
      current,
      name: props["aria-label"] ?? ownText(children),
      renderOverflow: () => (
        <DropdownMenuRadioItem value={value} disabled={disabled}>
          {children}
        </DropdownMenuRadioItem>
      ),
    },
  });
  const overflowed = part.view === "overflow";
  const cut = part.view === "cut";
  const composed = useComposedRef(ref, part.ref);
  return (
    <TabsPrimitive.Trigger
      ref={composed}
      value={value}
      disabled={disabled}
      asChild={asChild}
      data-slot="tabs-trigger"
      data-current={current ? "" : undefined}
      {...slotProps(overflowed)}
      aria-hidden={overflowed || undefined}
      className={cn(
        TAB,
        line ? LINE_TAB : BAND_TAB,
        RAYMOND_TAB,
        cut && "min-w-0 shrink",
        overflowed && OUT_OF_FLOW,
        className,
      )}
      {...props}
    >
      {/* Its own words a box of their own, which the current tab cuts short
          rather than fold while it still fits. */}
      {part.registered && !asChild ? ownWords(children, cut, WORDS) : children}
    </TabsPrimitive.Trigger>
  );
}

/**
 * The ⋯: a tab at the strip's end, outside the tab list, which holds tabs
 * alone. While nothing is folded it stays out of sight, so its width is
 * always there to measure.
 */
function TabsOverflowTrigger({
  store,
  line,
  label,
  currentLabel,
}: {
  store: TabsStore;
  line: boolean;
  label: string;
  currentLabel: (current: string) => string;
}) {
  const more = React.useSyncExternalStore(
    store.subscribe,
    () => store.result.more,
    () => false,
  );
  const currentFolded = React.useSyncExternalStore(
    store.subscribe,
    () => store.result.currentFolded,
    () => false,
  );
  const currentName = React.useSyncExternalStore(
    store.subscribe,
    () => store.result.currentName,
    () => null,
  );
  const name =
    currentFolded && currentName !== null ? currentLabel(currentName) : label;
  return (
    <DropdownMenuTrigger asChild>
      {/* Always mounted, as a tooltip that came and went would remount the
          button and drop its focus. */}
      <CommandTooltip enabled text={name}>
        <button
          ref={store.triggerRef}
          type="button"
          data-slot="tabs-overflow-trigger"
          data-overflow-internal=""
          data-current={currentFolded ? "" : undefined}
          aria-label={name}
          {...(more ? {} : { inert: true, "aria-hidden": true })}
          className={cn(
            TAB,
            line ? LINE_TAB : BAND_TAB,
            RAYMOND_TAB,
            "aria-expanded:text-foreground [&_svg]:size-4",
            !more && OUT_OF_FLOW,
          )}
        >
          <EllipsisIcon aria-hidden />
        </button>
      </CommandTooltip>
    </DropdownMenuTrigger>
  );
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  const variant = React.useContext(TabsVariantContext);
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn(
        "flex-1 outline-none",
        variant === "pane"
          ? // The rest of the pane, which it scrolls on its own. Flush with
            // the pane's sides, which clip, so its ring is drawn inside.
            "min-h-0 overflow-y-auto focus-visible:focus-ring-inset"
          : "rounded-item focus-visible:focus-ring",
        // Under raymond a framed set's panel is raised, its top edge the
        // strip's rule.
        variant === "framed" && "rounded-none raymond:shadow-raised",
        className,
      )}
      {...props}
    />
  );
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
