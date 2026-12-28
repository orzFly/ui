"use client";

import "#base/tabs.css";
import "#look/tabs.css";
import { clsx } from "clsx";
import { EllipsisIcon } from "lucide-react";
import { Slot, Tabs as TabsPrimitive } from "radix-ui";
import * as React from "react";

import type { PartState } from "../contract.ts";
import type { Direction } from "../lib/direction.ts";
import { useGivenDirection } from "../lib/standing-direction.ts";
import { cls, partClass, slotOf } from "../names/index.ts";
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
import { outOfFlow, slotProps, useComposedRef } from "./overflow/util.ts";
import { type TabNavMeta, TabNavStore } from "./tab-nav/store.ts";
import { ownText, ownWords } from "./tab-nav/words.tsx";
import { CommandTooltip } from "./toolbar/command.tsx";
import { useToolbarUnit } from "./toolbar/store.ts";
import { PressedGroup } from "./tooltip/pressed-focus.tsx";

type TabsVariant = PartState<"tabs">["variant"];

// A strip reads its own set's variant: a set nested in a framed or a pane's
// panel is neither.
const TabsVariantContext = React.createContext<TabsVariant>("default");

/**
 * The set's value and its setter, which the ⋯ menu picks a folded tab with,
 * whether its tabs run down rather than across, and the direction it was given.
 */
const TabsValueContext = React.createContext<{
  value: string | undefined;
  change: (value: string) => void;
  vertical: boolean;
  given: Direction | undefined;
}>({
  value: undefined,
  change: () => {},
  vertical: false,
  given: undefined,
});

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
    super({
      words: cls("orz-tabs-trigger-text"),
      full: "--orz-tabs-full",
      least: "--orz-tabs-least",
    });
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
 * its header: the set fills the rest of the column, its strip across the pane's full row, and the
 * current panel fills what is left and scrolls on its own, flush with the pane's sides. What a
 * panel holds pads itself as the pane's content does.
 */
function Tabs({
  className,
  variant = "default",
  value: controlled,
  defaultValue,
  onValueChange,
  orientation,
  dir,
  asChild,
  children,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root> & {
  variant?: TabsVariant;
}) {
  const given = useGivenDirection(dir);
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
    () => ({ value, change, vertical: orientation === "vertical", given }),
    [value, change, orientation, given],
  );
  const root = {
    value: value ?? "",
    onValueChange: change,
    orientation,
    dir: given,
    ...props,
  };
  const Element = asChild ? Slot.Root : "div";
  // Its own `dir`, in place of Radix's (`useGivenDirection`).
  const element = <Element dir={given}>{children}</Element>;
  return (
    <TabsVariantContext.Provider value={variant}>
      <TabsValueContext.Provider value={shared}>
        {variant === "framed" ? (
          <Frame
            asChild
            className={clsx(partClass("tabs", { variant }), className)}
          >
            <TabsPrimitive.Root data-slot={slotOf("tabs")} {...root} asChild>
              {element}
            </TabsPrimitive.Root>
          </Frame>
        ) : (
          <TabsPrimitive.Root
            data-slot={slotOf("tabs")}
            className={clsx(partClass("tabs", { variant }), className)}
            {...root}
            asChild
          >
            {element}
          </TabsPrimitive.Root>
        )}
      </TabsValueContext.Provider>
    </TabsVariantContext.Provider>
  );
}

/**
 * The tabs' strip: the current tab a block, the others bare words, wherever it stands. On a
 * `FrameBar`, the lid of `Tabs variant="framed"`, they are small blocks in the frame's groove. In
 * `Tabs variant="pane"` the strip is the pane's whole row, and the first tab stands a card's
 * padding in from the pane's edge. `variant` says whether the strip is a lid's own (`default`) or a
 * line of its own there too (`line`), which a skin may draw apart; the default look draws them
 * alike.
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
  asChild,
  onMouseDown,
  onFocus,
  children,
  ref,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> & {
  variant?: PartState<"tabs-list">["variant"];
  /** The ⋯ button's name. */
  overflowLabel?: string;
  /** Its name while the current tab is folded into it. */
  overflowCurrentLabel?: (current: string) => string;
}) {
  // Off a frame's lid no panel lies right under the strip, and it is a line.
  const onLid = React.useContext(FrameBarContext);
  const variant = onLid ? asked : "line";
  const set = React.useContext(TabsVariantContext);
  const tabs = React.useContext(TabsValueContext);
  const [store] = React.useState(() => new TabsStore());
  const { solver } = useOverflowRoot(store);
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
    <TabsStripContext.Provider value={folds ? store : null}>
      <DropdownMenu
        open={open}
        onOpenChange={(next) => store.setOverflowOpen(next)}
      >
        <div
          ref={strip}
          data-slot={slotOf("tabs-strip")}
          // What the strip's width follows (css/tabs.base.css): whether its
          // store has measured it, which a set whose tabs run down never
          // does; whether it is one of a toolbar's parts; whether its parent
          // lays it out in a flex column; and whether it is a pane's row.
          data-measured={folds && measured ? "" : undefined}
          data-in-toolbar={onBar ? "" : undefined}
          data-column={column ? "" : undefined}
          data-pane={pane ? "" : undefined}
          className={clsx(partClass("tabs-strip"), className)}
          style={
            onBar && floor !== undefined ? { minWidth: floor, ...style } : style
          }
        >
          {/* The variant drawn, not the one asked for: the strip, its tabs
              and the ⋯ beside it read it here (css/tabs.css). */}
          <TabsPrimitive.List
            ref={row}
            data-slot={slotOf("tabs-list")}
            className={partClass("tabs-list", { variant })}
            {...props}
            asChild
          >
            <PressedGroup
              asChild={asChild}
              dir={(props.dir as Direction | undefined) ?? tabs.given}
              loop={props.loop}
              onAnyMouseDown={onMouseDown}
              onAnyFocus={onFocus}
            >
              {children}
            </PressedGroup>
          </TabsPrimitive.List>
          {folds && (
            <TabsOverflowTrigger
              store={store}
              label={overflowLabel}
              currentLabel={overflowCurrentLabel}
            />
          )}
        </div>
        {folds && (
          <OverflowMenu
            store={store}
            align="start"
            data-slot={slotOf("tabs-overflow-content")}
            className={cls("orz-tabs-overflow-content")}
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
        {solver}
      </DropdownMenu>
    </TabsStripContext.Provider>
  );
}

function defaultCurrentLabel(current: string) {
  return `More tabs (current: ${current})`;
}

const noSubscribe = () => () => {};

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
      data-slot={slotOf("tabs-trigger")}
      // The current one, which the ⋯ wears too while the current tab is
      // folded into it; and the current one cut short, which gives up its
      // width down to its words' (css/tabs.base.css).
      data-current={current ? "" : undefined}
      data-cut={cut ? "" : undefined}
      {...slotProps(overflowed)}
      aria-hidden={overflowed || undefined}
      className={clsx(partClass("tabs-trigger"), className)}
      {...props}
      {...outOfFlow(overflowed, props.style)}
    >
      {/* Its own words a box of their own, which the current tab cuts short
          rather than fold while it still fits. The box is this look's part,
          drawn by its class: ownWords imports no look. */}
      {part.registered && !asChild
        ? ownWords(children, cut, WORDS, partClass("tabs-trigger-text"))
        : children}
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
  label,
  currentLabel,
}: {
  store: TabsStore;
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
          data-slot={slotOf("tabs-overflow-trigger")}
          data-overflow-internal=""
          data-current={currentFolded ? "" : undefined}
          aria-label={name}
          {...(more ? {} : { inert: true, "aria-hidden": true })}
          {...outOfFlow(!more)}
          className={partClass("tabs-overflow-trigger")}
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
  return (
    <TabsPrimitive.Content
      data-slot={slotOf("tabs-content")}
      className={clsx(partClass("tabs-content"), className)}
      {...props}
    />
  );
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
