"use client";

import { ChevronRightIcon, EllipsisIcon } from "lucide-react";
import { Slot } from "radix-ui";
import * as React from "react";

import { isElement } from "../lib/other-window.ts";
import { cn } from "../lib/utils.ts";
import {
  type BreadcrumbSize,
  LINK,
  MENU_TRIGGER,
  NAME,
  PAGE,
  SEPARATOR,
  TEXT,
  TURN_ICON,
} from "./breadcrumb/look.ts";
import type { BreadcrumbView } from "./breadcrumb/solve.ts";
import { BreadcrumbStore, WORDS } from "./breadcrumb/store.ts";
import { Button } from "./button.tsx";
import { ChoiceMark, MARK_ROOM, MarkPlace } from "./dropdown-menu/mark.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "./dropdown-menu.tsx";
import { OverflowMenu } from "./overflow/menu.tsx";
import { useOverflowPart } from "./overflow/part.ts";
import { useOverflowRoot } from "./overflow/root.ts";
import type { PartMeta } from "./overflow/store.ts";
import { OUT_OF_FLOW, slotProps, useComposedRef } from "./overflow/util.ts";
import { ownWords } from "./tab-nav/words.tsx";
import { CommandTooltip, Roving } from "./toolbar/command.tsx";
import { iconSize } from "./toolbar/look.ts";
import { ToolbarInternalContext } from "./toolbar/store.ts";

interface BreadcrumbState {
  store: BreadcrumbStore;
  size: BreadcrumbSize;
  overflowLabel: string;
}

const BreadcrumbContext = React.createContext<BreadcrumbState | null>(null);

/** Where a level's parts are drawn, and how. */
interface LevelState {
  /** On the bar, or as its row in the … menu. */
  surface: "bar" | "overflow";
  view: BreadcrumbView;
  /** Its name may be cut short: it is, or nothing has been measured yet. */
  squeeze: boolean;
  size: BreadcrumbSize;
}

const LevelContext = React.createContext<LevelState | null>(null);

function useLevel(): LevelState {
  const level = React.useContext(LevelContext);
  const root = React.useContext(BreadcrumbContext);
  const internal = React.useContext(ToolbarInternalContext);
  return (
    level ?? {
      surface: "bar",
      view: "bar",
      squeeze: false,
      size: root?.size ?? internal?.size ?? "default",
    }
  );
}

const noSubscribe = () => () => {};

/**
 * The way from the top of a hierarchy down to the page on screen, a level
 * at a time, each level a link with a menu of the pages under it after it.
 * Name it with `aria-label`, as any `nav`.
 *
 * What does not fit goes into a … from the second level on, then the first;
 * the last level stays, cutting its name short down to two letters and an
 * ellipsis. How many fit follows the widths the pointer draws them at. In a
 * row of other parts it takes the room its levels need before
 * anything that grows beside it, and gives it up down to the … and the last
 * level before anything beside it shrinks. In a `Toolbar` its links and
 * separators join the bar's arrow keys.
 */
function Breadcrumb({
  "aria-label": label = "Breadcrumb",
  size,
  flush = false,
  overflowLabel = "More levels",
  className,
  children,
  ref,
  ...props
}: React.ComponentProps<"nav"> & {
  /** In a `Toolbar` the bar's size, elsewhere `default`, unless given. */
  size?: BreadcrumbSize;
  /**
   * The first level's words line up with the text above and below it, its
   * room reaching past the start edge.
   */
  flush?: boolean;
  /** The … button's name. */
  overflowLabel?: string;
}) {
  const internal = React.useContext(ToolbarInternalContext);
  const resolved = size ?? internal?.size ?? "default";
  const [store] = React.useState(() => new BreadcrumbStore());
  useOverflowRoot(store);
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
  const at = React.useSyncExternalStore(
    store.subscribe,
    () => store.result.at,
    () => null,
  );
  const boxRef = React.useCallback(
    (el: HTMLElement | null) => {
      store.box = el;
    },
    [store],
  );
  const rowRef = React.useCallback(
    (el: HTMLOListElement | null) => {
      if (store.row && store.row !== el) store.unobserve(store.row);
      store.row = el;
      if (el) store.observe(el);
    },
    [store],
  );
  const composed = useComposedRef(ref, boxRef);
  const state = React.useMemo<BreadcrumbState>(
    () => ({ store, size: resolved, overflowLabel }),
    [store, resolved, overflowLabel],
  );
  return (
    <BreadcrumbContext.Provider value={state}>
      <DropdownMenu
        open={open}
        onOpenChange={(next) => store.setOverflowOpen(next)}
      >
        <nav
          ref={composed}
          aria-label={label}
          data-slot="breadcrumb"
          className={cn(
            measured
              ? // As wide as its levels, down to its least; a parent sized
                // by its content reads the full width.
                "w-(--breadcrumb-full) max-w-[min(var(--breadcrumb-full),100%)] min-w-[min(var(--breadcrumb-least),100%)]"
              : // Not measured yet (a prerendered page): one line, each
                // level's name cut short as the room runs out.
                "min-w-0",
            // Its room in a flex row: none to start from, so a shortfall
            // falls on the parts beside it first, down to its least, and
            // first claim on what is spare. In a column the same would be
            // its height.
            measured && !column && "grow-1000 basis-0",
            className,
          )}
          {...props}
        >
          <ol
            ref={rowRef}
            data-slot="breadcrumb-list"
            className={cn(
              // Nothing transitions in the frame a new layout is drawn in
              // (`OverflowStore`'s `markRelayout`).
              "relative flex min-w-0 items-center data-relayout:**:transition-none",
              flush && "-ms-1.5",
            )}
          >
            {children}
            {/* Held out of sight while nothing is folded, so its width is
                always there to measure. */}
            {at === null && <BreadcrumbOverflow shown={false} />}
          </ol>
        </nav>
        <OverflowMenu
          store={store}
          align="start"
          data-slot="breadcrumb-overflow-content"
          className="w-auto min-w-44"
        />
      </DropdownMenu>
    </BreadcrumbContext.Provider>
  );
}

/** The …, standing where the folded levels stood, its menu listing them. */
function BreadcrumbOverflow({ shown }: { shown: boolean }) {
  const { store, size, overflowLabel } = React.useContext(
    BreadcrumbContext,
  ) as BreadcrumbState;
  return (
    <li
      data-slot="breadcrumb-overflow"
      data-overflow-internal=""
      {...(shown ? {} : { inert: true, "aria-hidden": true })}
      className={cn("flex shrink-0 items-center", !shown && OUT_OF_FLOW)}
    >
      <Roving>
        <DropdownMenuTrigger asChild>
          {/* Always mounted, as a tooltip that came and went would remount the
              button and drop its focus. */}
          <CommandTooltip enabled text={overflowLabel}>
            <Button
              ref={store.triggerRef}
              variant="ghost"
              size={iconSize(size)}
              aria-label={overflowLabel}
              data-slot="breadcrumb-overflow-trigger"
            >
              <EllipsisIcon />
            </Button>
          </CommandTooltip>
        </DropdownMenuTrigger>
      </Roving>
    </li>
  );
}

/**
 * One level: a `li` holding one of `BreadcrumbLink`, `BreadcrumbText` and
 * `BreadcrumbPage`, then a `BreadcrumbMenu` or a `BreadcrumbSeparator` if
 * any. In a `Breadcrumb`, it goes into the … with its separator when it
 * does not fit; the last level folded leaves its separator after the ….
 */
function BreadcrumbItem({
  className,
  children,
  ref,
  ...props
}: React.ComponentProps<"li">) {
  const root = React.useContext(BreadcrumbContext);
  const store = root?.store ?? null;
  const size = root?.size ?? "default";
  const part = useOverflowPart<PartMeta>({
    store,
    enabled: store !== null,
    kind: "level",
    meta: {
      overflowable: true,
      renderOverflow: () => (
        <LevelContext.Provider
          value={{ surface: "overflow", view: "bar", squeeze: false, size }}
        >
          {children}
        </LevelContext.Provider>
      ),
    },
  });
  const measured = React.useSyncExternalStore(
    store ? store.subscribe : noSubscribe,
    () => store?.measured ?? false,
    () => false,
  );
  const at = React.useSyncExternalStore(
    store ? store.subscribe : noSubscribe,
    () => store?.result.at ?? null,
    () => null,
  );
  const view = part.view as BreadcrumbView;
  const folded = view === "overflow";
  const squeeze = view === "cut" || (part.registered && !measured);
  const level = React.useMemo<LevelState>(
    () => ({ surface: "bar", view, squeeze, size }),
    [view, squeeze, size],
  );
  const composed = useComposedRef(ref, part.ref);
  return (
    <>
      {part.registered && at === part.id && <BreadcrumbOverflow shown />}
      <li
        ref={composed}
        data-slot="breadcrumb-item"
        {...slotProps(folded)}
        aria-hidden={folded || undefined}
        className={cn(
          "group/crumb flex items-center",
          squeeze ? "min-w-0" : "shrink-0",
          folded && OUT_OF_FLOW,
          className,
        )}
        {...props}
      >
        <LevelContext.Provider value={level}>{children}</LevelContext.Provider>
      </li>
    </>
  );
}

/** A level's own words in a box of their own, which a squeezed level cuts short. */
function words(
  children: React.ReactNode,
  asChild: boolean,
  squeeze: boolean,
): React.ReactNode {
  if (
    asChild &&
    React.isValidElement<{ children?: React.ReactNode }>(children)
  ) {
    return React.cloneElement(
      children,
      undefined,
      ownWords(children.props.children, squeeze, WORDS),
    );
  }
  return ownWords(children, squeeze, WORDS);
}

/** What a name drawn on the bar takes in each view of its level. */
function nameState(level: LevelState) {
  const hidden = level.view === "separator";
  return {
    attrs: { ...slotProps(hidden), "aria-hidden": hidden || undefined },
    className: cn(
      level.squeeze && "min-w-0 shrink touch:min-w-touch",
      hidden && OUT_OF_FLOW,
    ),
  };
}

/**
 * The link to a level's page. `asChild` renders a router's link in its
 * place. In the … menu it is a row, the same link with its props and
 * content; its `className`, `style` and `id` stay with the bar.
 */
function BreadcrumbLink({
  asChild = false,
  className,
  style,
  id,
  children,
  ref,
  ...props
}: React.ComponentProps<"a"> & { asChild?: boolean }) {
  const level = useLevel();
  if (level.surface === "overflow") {
    return (
      <DropdownMenuItem asChild>
        {asChild ? (
          <Slot.Root {...props}>{children}</Slot.Root>
        ) : (
          <a {...props}>{children}</a>
        )}
      </DropdownMenuItem>
    );
  }
  const name = nameState(level);
  const content = words(children, asChild, level.squeeze);
  return (
    <Roving link>
      <Button
        asChild
        variant="ghost"
        size={level.size}
        data-slot="breadcrumb-link"
        {...name.attrs}
        className={cn(LINK, name.className, className)}
      >
        {asChild ? (
          <Slot.Root ref={ref} id={id} style={style} {...props}>
            {content}
          </Slot.Root>
        ) : (
          <a ref={ref} id={id} style={style} {...props}>
            {content}
          </a>
        )}
      </Button>
    </Roving>
  );
}

/** A level with no page of its own, as a folder or a heading; its menu still opens. */
function BreadcrumbText({
  className,
  children,
  ...props
}: React.ComponentProps<"span">) {
  const level = useLevel();
  if (level.surface === "overflow") {
    return <DropdownMenuLabel>{children}</DropdownMenuLabel>;
  }
  const name = nameState(level);
  return (
    <span
      data-slot="breadcrumb-text"
      {...name.attrs}
      className={cn(NAME(level.size), TEXT, name.className, className)}
      {...props}
    >
      {words(children, false, level.squeeze)}
    </span>
  );
}

/**
 * The page on screen, `aria-current="page"`. `asChild` puts it on the
 * caller's element, the page's `h1` where its name is the page's title.
 */
function BreadcrumbPage({
  asChild = false,
  className,
  children,
  ...props
}: React.ComponentProps<"span"> & { asChild?: boolean }) {
  const level = useLevel();
  if (level.surface === "overflow") {
    const own =
      asChild && React.isValidElement<{ children?: React.ReactNode }>(children)
        ? children.props.children
        : children;
    return <DropdownMenuLabel>{own}</DropdownMenuLabel>;
  }
  const name = nameState(level);
  const Comp = asChild ? Slot.Root : "span";
  return (
    <Comp
      data-slot="breadcrumb-page"
      aria-current="page"
      {...name.attrs}
      className={cn(NAME(level.size), PAGE, name.className, className)}
      {...props}
    >
      {words(children, asChild, level.squeeze)}
    </Comp>
  );
}

// Radix leaves this prop off DropdownMenu.Content's type, yet hands it to the
// menu's focus scope as it does Menu.Content's: it is the one place to put
// the focus on a row before Radix puts it on the first.
const FOCUS_CURRENT = {
  onOpenAutoFocus: (event: Event) => {
    const content = event.currentTarget;
    if (!isElement(content)) return;
    const current = content.querySelector<HTMLElement>(
      '[role="menuitem"][aria-current]',
    );
    if (!current) return;
    event.preventDefault();
    current.focus({ preventScroll: true });
  },
};

/**
 * A level's separator and its menu of the pages under the level: › drawn as
 * a narrow button after its name, which turns to ⌄ under the pointer, on
 * focus and while its menu is open. `label` names it, as its tooltip and as
 * the title of the sheet it opens on a phone. Its rows are
 * `BreadcrumbMenuLink`s and `BreadcrumbMenuSub`s, or any other
 * `DropdownMenu` rows; the menu opens on the one marked current.
 */
function BreadcrumbMenu({
  label,
  align = "start",
  contentClassName,
  children,
}: {
  /** Its name, as "Pages in Guides". */
  label: string;
  align?: "start" | "center" | "end";
  contentClassName?: string;
  children: React.ReactNode;
}) {
  const level = useLevel();
  if (level.surface === "overflow") return null;
  return (
    <DropdownMenu>
      <Roving>
        <DropdownMenuTrigger asChild>
          <CommandTooltip enabled text={label}>
            <Button
              variant="ghost"
              size={iconSize(level.size)}
              aria-label={label}
              data-slot="breadcrumb-menu-trigger"
              className={MENU_TRIGGER(level.size)}
            >
              <ChevronRightIcon
                data-slot="breadcrumb-menu-icon"
                className={TURN_ICON}
              />
            </Button>
          </CommandTooltip>
        </DropdownMenuTrigger>
      </Roving>
      <DropdownMenuContent
        align={align}
        data-slot="breadcrumb-menu-content"
        className={cn("w-auto min-w-44", contentClassName)}
        {...FOCUS_CURRENT}
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The mark of the row the path goes through. */
function CurrentMark() {
  return (
    <MarkPlace slot="breadcrumb-menu-mark">
      <ChoiceMark />
    </MarkPlace>
  );
}

/**
 * A page in a level's menu. `current` marks the one the path goes through,
 * `aria-current="page"`, with a check; every row keeps the check's room, so
 * the names line up. `asChild` renders a router's link in its place.
 */
function BreadcrumbMenuLink({
  current = false,
  asChild = false,
  className,
  children,
  ...props
}: React.ComponentProps<"a"> & { current?: boolean; asChild?: boolean }) {
  const ariaCurrent = current ? "page" : undefined;
  const mark = current ? <CurrentMark /> : null;
  const row =
    asChild &&
    React.isValidElement<{ children?: React.ReactNode }>(children) ? (
      <Slot.Root {...props} aria-current={ariaCurrent}>
        {React.cloneElement(children, undefined, mark, children.props.children)}
      </Slot.Root>
    ) : (
      <a {...props} aria-current={ariaCurrent}>
        {mark}
        {children}
      </a>
    );
  return (
    <DropdownMenuItem asChild className={cn(MARK_ROOM, className)}>
      {row}
    </DropdownMenuItem>
  );
}

/**
 * A folder in a level's menu, opening into a submenu of its rows. `current`
 * marks the one the path goes through, `aria-current="true"`, with a check.
 */
function BreadcrumbMenuSub({
  label,
  current = false,
  contentClassName,
  children,
}: {
  label: React.ReactNode;
  current?: boolean;
  contentClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger
        aria-current={current ? "true" : undefined}
        className={cn("relative", MARK_ROOM)}
      >
        {current && <CurrentMark />}
        {label}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className={cn("min-w-44", contentClassName)}>
        {children}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

/** The › after a level with no menu. */
function BreadcrumbSeparator({
  className,
  children,
  ...props
}: React.ComponentProps<"span">) {
  const level = useLevel();
  if (level.surface === "overflow") return null;
  return (
    <span
      aria-hidden
      data-slot="breadcrumb-separator"
      className={cn(SEPARATOR(level.size), className)}
      {...props}
    >
      {children ?? <ChevronRightIcon />}
    </span>
  );
}

export {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbMenu,
  BreadcrumbMenuLink,
  BreadcrumbMenuSub,
  BreadcrumbPage,
  BreadcrumbSeparator,
  type BreadcrumbSize,
  BreadcrumbText,
};
