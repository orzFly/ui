"use client";

import { ChevronDownIcon } from "lucide-react";
import {
  type Separator as SeparatorPrimitive,
  ToggleGroup as ToggleGroupPrimitive,
  Toolbar as ToolbarPrimitive,
} from "radix-ui";
import * as React from "react";

import { cn } from "../lib/utils.ts";
import { Button } from "./button.tsx";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "./dropdown-menu.tsx";
import { useOverflowRoot } from "./overflow/root.ts";
import { fontTextWidth, outerWidth } from "./overflow/util.ts";
import { Pane, type PaneEdge, type PaneResponsive } from "./pane.tsx";
import { Separator, type SeparatorPurpose } from "./separator.tsx";
import {
  CommandTooltip,
  contentOf,
  hasCount,
  hasLabel,
  hasMore,
  hasWords,
  mayCollapse,
  Roving,
  RovingItem,
  ToolbarCount,
  ToolbarLabel,
  useLabelHost,
} from "./toolbar/command.tsx";
import {
  FLAT,
  iconSize,
  menuIntent,
  TOGGLE,
  type ToolbarSize,
  textSize,
  textType,
} from "./toolbar/look.ts";
import {
  OverflowFace,
  OverflowLabel,
  OverflowLabelsContext,
  OverflowMenu,
  OverflowName,
  OverflowTrigger,
  OverflowValue,
  overflowClass,
  ToolbarOverflow,
} from "./toolbar/overflow.tsx";
import { ToolbarSearch, type ToolbarSearchHandle } from "./toolbar/search.tsx";
import {
  dev,
  LabelHostContext,
  OUT_OF_FLOW,
  slotProps,
  type ToolbarCloseOverflowOptions,
  ToolbarContext,
  type ToolbarContextValue,
  type ToolbarInternal,
  ToolbarInternalContext,
  ToolbarItemContext,
  type ToolbarItemContextValue,
  type ToolbarPriority,
  ToolbarStore,
  UnitLabelsContext,
  useComposedRef,
  useToolbar,
  useToolbarItem,
  useToolbarUnit,
} from "./toolbar/store.ts";
import { TooltipProvider } from "./tooltip.tsx";

const noSubscribe = () => () => {};

/**
 * A row of commands that fits the width it is given: what does not fit goes
 * into a ⋯ menu, and comes back as the room does. Before anything moves,
 * a spacer gives up its room and a search narrows; on a fine pointer the
 * words of commands with an icon hide, their tooltips taking them over;
 * a segmented control becomes a dropdown of its value, and an empty search
 * its icon. Then the parts go into the menu, the lowest `priority` first,
 * those set away from their defaults last, and the cluster before the last
 * `ToolbarSpacer` before the one after it.
 *
 * How many parts fit at a width follows the sizes the style and the pointer
 * draw them at; the caller sets their order, their groups and their
 * priorities, never a breakpoint. Its height does not follow: it is as tall
 * as its tallest part in any of its forms. One Tab stop holds its commands,
 * the one last focused, and the arrow keys move between them; a search's
 * field is a Tab stop of its own, which Tab meets where it stands.
 */
function Toolbar({
  edge,
  fit = false,
  size = "default",
  pane = true,
  labelCollapse = "auto",
  overflowLabel = "More actions",
  overflowActiveLabel = defaultActiveLabel,
  overflowAlign = "end",
  loop = true,
  dir,
  className,
  children,
  ref,
  onFocus,
  onBlur,
  ...props
}: Omit<React.ComponentProps<"div">, "dir"> & {
  /** The side that meets the pane beside it, where the default style rules it off. */
  edge?: PaneResponsive<PaneEdge>;
  /** As wide as its parts, up to the width it is given, rather than the whole width. */
  fit?: boolean;
  /**
   * The size of the controls in it that are given none. `xs` is for a strip
   * of small commands, such as a block's header; a search, which has no
   * `xs`, takes `sm` there.
   */
  size?: ToolbarSize;
  /**
   * `false` draws no toolbar of its own: no `Pane purpose="toolbar"` (no
   * band, grip or rules under a style, no touch height), its look all the
   * caller's `className`, and `edge` unused. For a strip that draws itself,
   * such as a frame's bar or a dialog's title bar.
   */
  pane?: boolean;
  /**
   * `never` keeps every command's words, moving commands into the menu instead. `always` hides
   * them under a finger too, before a command goes into the menu: for a bar whose commands
   * their icons name well enough with no tooltip, beside words that need the room more.
   */
  labelCollapse?: "auto" | "never" | "always";
  /** The ⋯ button's name. */
  overflowLabel?: string;
  /** Its name while parts in the menu are set away from their defaults. */
  overflowActiveLabel?: (count: number) => string;
  /** Which side of the ⋯ its menu lines up with. */
  overflowAlign?: "start" | "end";
  /** The arrow keys wrap from the last command to the first. */
  loop?: boolean;
  dir?: "ltr" | "rtl";
}) {
  const [store] = React.useState(() => new ToolbarStore());
  const result = React.useSyncExternalStore(
    store.subscribe,
    store.getResult,
    store.getResult,
  );
  const coarse = React.useSyncExternalStore(
    store.subscribe,
    () => store.coarse,
    () => false,
  );
  const open = React.useSyncExternalStore(
    store.subscribe,
    () => store.overflowOpen,
    () => false,
  );
  const { hydrated } = useOverflowRoot(store);
  React.useEffect(() => {
    if (!result.scrollable || !dev()) return;
    console.warn(
      "Toolbar: what is pinned to it does not fit even alone, so it scrolls. Give a pinned part a form in the ⋯ menu, or a lower priority.",
    );
  }, [result.scrollable]);
  React.useLayoutEffect(() => {
    // Read from the document, not the context, which reaches into a surface
    // a part opens, where a toolbar of its own is fine.
    if (
      !dev() ||
      !store.pane?.parentElement?.closest("[data-slot=toolbar-row]")
    )
      return;
    console.warn(
      "Toolbar: it stands in another toolbar's row, so it draws a second bar, a second Tab stop and a second ⋯. Give its parts to the outer toolbar directly (a SelectionBar's `idle` or `children`).",
      store.pane,
    );
  }, [store]);
  // A part gone into the ⋯ menu, or a search taking the bar, may take the
  // stop from the command that had it.
  React.useLayoutEffect(() => store.scheduleStop());
  React.useLayoutEffect(
    () => store.setLabelsUnderFinger(labelCollapse === "always"),
    [store, labelCollapse],
  );

  const internal = React.useMemo<ToolbarInternal>(
    () => ({ store, size, labelCollapse }),
    [store, size, labelCollapse],
  );
  const anyLabelsHidden = Object.values(result.views).includes("label");
  const hasOverflow = result.overflow.length > 0;
  const value = React.useMemo<ToolbarContextValue>(
    () => ({
      inToolbar: true,
      size,
      coarsePointer: coarse,
      anyLabelsHidden,
      searchTakeover: result.takeover,
      hasOverflow,
      overflowTriggerRef: store.triggerRef,
      closeOverflow: store.closeOverflow,
    }),
    [size, coarse, anyLabelsHidden, result.takeover, hasOverflow, store],
  );
  const labels = React.useMemo(
    () => ({ overflowLabel, overflowActiveLabel }),
    [overflowLabel, overflowActiveLabel],
  );

  const rowRef = React.useCallback(
    (el: HTMLDivElement | null) => {
      store.row = el;
      if (!el) return;
      store.observe(el);
      return () => {
        store.unobserve(el);
        store.row = null;
      };
    },
    [store],
  );
  const paneRef = React.useCallback(
    (el: HTMLDivElement | null) => {
      store.pane = el;
    },
    [store],
  );
  const rootRef = useComposedRef(ref, paneRef);
  const shellRef = React.useCallback(
    (el: HTMLDivElement | null) => {
      store.shell = el;
      if (!el) return;
      store.observe(el);
      return () => {
        store.unobserve(el);
        store.shell = null;
      };
    },
    [store],
  );

  const root = (
    <ToolbarPrimitive.Root
      ref={rootRef}
      loop={loop}
      dir={dir}
      // Not a Tab stop: standing before all its parts, it would hand the
      // focus on past a search's field to the commands. They hold their
      // stop themselves (`ToolbarStore.stop`).
      tabIndex={-1}
      data-slot="toolbar"
      data-size={size}
      data-search-takeover={result.takeover ? "" : undefined}
      className={cn(
        "flex min-w-0 items-center gap-0.5 p-1",
        // The parts held in place for the ⋯ menu are out of sight and out
        // of the flow, and may still reach past the bar.
        result.scrollable ? "overflow-x-auto" : "overflow-x-clip",
        fit && "w-fit max-w-full",
        // Before the bar is measured, a second line starts one gap past an
        // `xs` control; on touch, where every control is a field's height,
        // one gap past that.
        size === "xs" &&
          "[--toolbar-row-cap:var(--spacing-control-xs)] touch:[--toolbar-row-cap:var(--spacing-field-touch)]",
        className,
      )}
      onFocus={(event) => {
        onFocus?.(event);
        store.focusIn(event);
      }}
      onBlur={(event) => {
        onBlur?.(event);
        store.focusOut(event);
      }}
      {...props}
    >
      <div
        ref={rowRef}
        data-slot="toolbar-row"
        className={cn(
          // Nothing transitions in the frame a new layout is drawn in
          // (`ToolbarStore`'s `markRelayout`).
          "relative flex min-w-0 flex-1 items-center gap-[inherit] data-relayout:**:transition-none",
          // Before the bar is measured (a prerendered page), what does not
          // fit wraps onto a line of its own, cut off, rather than show
          // half a button. A bar that holds something taller than its
          // controls (SelectionBar's box) sets `--toolbar-row-cap` to it.
          hydrated
            ? "flex-nowrap"
            : "max-h-[var(--toolbar-row-cap,var(--spacing-control))] flex-wrap overflow-hidden touch:max-h-[var(--toolbar-row-cap,var(--spacing-field-touch))]",
          result.takeover &&
            "[&>*:not([data-slot=toolbar-search],[data-toolbar-internal])]:hidden",
        )}
      >
        {children}
        {result.trigger?.at === "end" && <OverflowTrigger />}
        <Rulers />
      </div>
    </ToolbarPrimitive.Root>
  );
  const bar = pane ? (
    <Pane purpose="toolbar" edge={edge} asChild>
      {root}
    </Pane>
  ) : (
    root
  );

  return (
    <ToolbarInternalContext.Provider value={internal}>
      <ToolbarContext.Provider value={value}>
        <OverflowLabelsContext.Provider value={labels}>
          <TooltipProvider>
            <DropdownMenu
              open={open}
              onOpenChange={(next) => store.setOverflowOpen(next)}
            >
              {fit ? (
                <div
                  ref={shellRef}
                  data-slot="toolbar-shell"
                  className="flex w-full min-w-0"
                >
                  {bar}
                </div>
              ) : (
                bar
              )}
              <OverflowMenu align={overflowAlign} />
            </DropdownMenu>
          </TooltipProvider>
        </OverflowLabelsContext.Provider>
      </ToolbarContext.Provider>
    </ToolbarInternalContext.Provider>
  );
}

function defaultActiveLabel(count: number) {
  return `More actions (${count} active)`;
}

type RulerField = "iconRuler" | "textRuler" | "countRuler" | "wideCountRuler";

/**
 * An icon button and a text button of the bar's size, drawn as its commands
 * are, and the ⋯ with a count of one digit and of `9+`, all out of sight:
 * what hiding a label gives back, and the ⋯'s widths, read from the style
 * and pointer in force.
 */
function Rulers() {
  const internal = React.useContext(ToolbarInternalContext);
  const store = internal?.store;
  const refs = React.useMemo(() => {
    const ruler = (field: RulerField) => (el: HTMLButtonElement | null) => {
      if (!store) return;
      store[field] = el;
      if (!el) return;
      store.observe(el);
      return () => store.unobserve(el);
    };
    return {
      icon: ruler("iconRuler"),
      text: ruler("textRuler"),
      count: ruler("countRuler"),
      wideCount: ruler("wideCountRuler"),
    };
  }, [store]);
  if (!internal) return null;
  const counted = (ref: (el: HTMLButtonElement | null) => void, n: number) => (
    <Button
      ref={ref}
      variant="ghost"
      size={iconSize(internal.size)}
      tabIndex={-1}
      className={overflowClass(n)}
    >
      <OverflowFace count={n} />
    </Button>
  );
  return (
    <div
      data-toolbar-internal=""
      aria-hidden
      inert
      className={cn(OUT_OF_FLOW, "flex")}
    >
      <Button
        ref={refs.icon}
        variant="ghost"
        size={iconSize(internal.size)}
        tabIndex={-1}
        className={FLAT}
      >
        <svg aria-hidden />
      </Button>
      <Button
        ref={refs.text}
        variant="ghost"
        size={textSize(internal.size)}
        tabIndex={-1}
        className={FLAT}
      >
        <svg aria-hidden />
        <span />
      </Button>
      {counted(refs.count, 8)}
      {counted(refs.wideCount, 10)}
    </div>
  );
}

type Selection = "none" | "single" | "multiple";

interface GroupState {
  selection: Selection;
  values: readonly string[];
  toggle: (value: string) => void;
}

const GroupContext = React.createContext<GroupState | null>(null);

type GroupValueProps =
  | {
      selection?: "none";
      value?: never;
      defaultValue?: never;
      onValueChange?: never;
    }
  | {
      selection: "single";
      value?: string;
      defaultValue?: string;
      onValueChange?: (value: string) => void;
    }
  | {
      selection: "multiple";
      value?: string[];
      defaultValue?: string[];
      onValueChange?: (value: string[]) => void;
    };

type ToolbarGroupProps = Omit<
  React.ComponentProps<"div">,
  "defaultValue" | "onChange"
> & {
  /** The group's name, for a screen reader, and its heading in the ⋯ menu when only one may be chosen. */
  label?: string;
  priority?: ToolbarPriority;
  /**
   * Set away from its default: it leaves the bar last within its
   * `priority`, and is counted on the ⋯ while it is in there. Defaults to
   * having a selection, under `selection="multiple"`.
   */
  active?: boolean;
} & GroupValueProps;

/**
 * Commands that stay together: on the bar or in the ⋯ menu, never split.
 * With a `selection` its `ToolbarButton`s, each given a `value`, are
 * toggles: `single`, one of them on at a time (an alignment), as menu radio
 * items once in the menu; `multiple`, each on or off (bold, italic), as
 * check items.
 */
function ToolbarGroup(props: ToolbarGroupProps) {
  const item = React.useContext(ToolbarItemContext);
  if (item?.surface === "overflow") return <GroupMenu {...props} />;
  return <GroupBar {...props} />;
}

const groupActive = (props: ToolbarGroupProps, values: readonly string[]) =>
  props.active ?? (props.selection === "multiple" && values.length > 0);

function useGroupState(props: ToolbarGroupProps): GroupState & {
  set: (next: string | string[]) => void;
} {
  const selection = props.selection ?? "none";
  const [own, setOwn] = React.useState<string | string[] | undefined>(
    props.defaultValue,
  );
  const current = props.value !== undefined ? props.value : own;
  const values = Array.isArray(current)
    ? current
    : current === undefined || current === ""
      ? []
      : [current];
  const controlled = props.value !== undefined;
  const onValueChange = props.onValueChange as
    | ((value: string | string[]) => void)
    | undefined;
  const set = (next: string | string[]) => {
    if (!controlled) setOwn(next);
    onValueChange?.(next);
  };
  return {
    selection,
    values,
    set,
    toggle: (value: string) => {
      if (selection === "multiple") {
        set(
          values.includes(value)
            ? values.filter((each) => each !== value)
            : [...values, value],
        );
      } else set(value);
    },
  };
}

function GroupBar(props: ToolbarGroupProps) {
  const {
    label,
    priority,
    active: _active,
    selection = "none",
    value: _value,
    defaultValue: _defaultValue,
    onValueChange: _onValueChange,
    className,
    children,
    ref,
    // The toolbar's own direction reaches the toggles through Radix.
    dir: _dir,
    ...rest
  } = props;
  const state = useGroupState(props);
  const { set, values } = state;
  const unit = useToolbarUnit({
    meta: {
      priority,
      active: groupActive(props, values),
      overflowable: true,
      group: true,
      // Controlled by this one, so the bar and the menu show one state.
      renderOverflow: () => (
        <ToolbarGroup
          {...({
            ...props,
            value: selection === "multiple" ? values : (values[0] ?? ""),
            onValueChange: set,
          } as unknown as ToolbarGroupProps)}
        />
      ),
    },
  });
  const overflowed = unit.view === "overflow";
  const composed = useComposedRef(ref, unit.ref);
  const group: GroupState = { selection, values, toggle: state.toggle };
  const shared = {
    ...rest,
    ...slotProps(overflowed),
    ref: composed,
    "aria-label": rest["aria-label"] ?? label,
    "data-slot": "toolbar-group",
    className: cn(
      "flex shrink-0 items-center gap-[inherit]",
      overflowed && OUT_OF_FLOW,
      className,
    ),
  };
  let body: React.ReactNode;
  if (selection === "none") {
    body = (
      // biome-ignore lint/a11y/useSemanticElements: a fieldset would hold its commands at their min-content width and disable them as a form's
      <div role="group" {...shared}>
        {children}
      </div>
    );
  } else {
    const Root = unit.internal
      ? ToolbarPrimitive.ToggleGroup
      : ToggleGroupPrimitive.Root;
    body =
      selection === "single" ? (
        <Root
          type="single"
          value={values[0] ?? ""}
          // A single choice is never none: pressing the chosen one keeps it.
          onValueChange={(next: string) => {
            if (next) set(next);
          }}
          {...shared}
        >
          {children}
        </Root>
      ) : (
        <Root
          type="multiple"
          // Radix makes it a toolbar. In one, the arrow keys are the bar's,
          // so it is a group of the bar's commands, as one of plain commands
          // is; alone, it moves its own focus and stays a toolbar.
          role={unit.internal ? "group" : "toolbar"}
          value={[...values]}
          onValueChange={(next: string[]) => set(next)}
          {...shared}
        >
          {children}
        </Root>
      );
  }
  return (
    <GroupContext.Provider value={group}>
      <ToolbarItemContext.Provider value={unit.item}>
        <UnitLabelsContext.Provider value={unit.labels}>
          {body}
        </UnitLabelsContext.Provider>
      </ToolbarItemContext.Provider>
    </GroupContext.Provider>
  );
}

function GroupMenu(props: ToolbarGroupProps) {
  const { label, selection = "none", children } = props;
  const state = useGroupState(props);
  const group = { selection, values: state.values, toggle: state.toggle };
  if (selection === "single") {
    return (
      <GroupContext.Provider value={group}>
        {label && (
          <OverflowLabel active={groupActive(props, state.values)}>
            {label}
          </OverflowLabel>
        )}
        <DropdownMenuRadioGroup
          aria-label={label}
          value={state.values[0] ?? ""}
          onValueChange={(next) => state.set(next)}
        >
          {children}
        </DropdownMenuRadioGroup>
      </GroupContext.Provider>
    );
  }
  return (
    <GroupContext.Provider value={group}>
      <DropdownMenuGroup aria-label={label}>{children}</DropdownMenuGroup>
    </GroupContext.Provider>
  );
}

type ButtonVariant = React.ComponentProps<typeof Button>["variant"];

type ToolbarButtonProps = Omit<
  React.ComponentProps<typeof Button>,
  "variant"
> & {
  /** `ghost`, flat on the bar, unless given. */
  variant?: ButtonVariant;
  /** Its value as a toggle of a `ToolbarGroup` with a `selection`. */
  value?: string;
  /** Its key, as printed on the keyboard, in its tooltip and beside it in the ⋯ menu. */
  shortcut?: string;
  /** What its tooltip says, when not its words or its `aria-label`. */
  tooltip?: React.ReactNode;
  /**
   * Whether its `ToolbarLabel` may hide to fit. A primary or destructive
   * command keeps its words unless told otherwise.
   */
  labelCollapse?: "auto" | "never";
  priority?: ToolbarPriority;
  /**
   * Set away from its default: it leaves the bar last within its
   * `priority`, and is counted on the ⋯ while it is in there. Defaults to
   * `aria-pressed`.
   */
  active?: boolean;
};

/**
 * A command in a toolbar: a ghost button, an icon alone (named with
 * `aria-label`, which its tooltip shows) or an icon with its words in a
 * `ToolbarLabel`, which hide when the bar is short of room. In the ⋯ menu
 * it is a menu item, a check item while it has `aria-pressed`, and a link
 * still with `asChild`; its `onClick` then gets the menu item's event.
 *
 * A style redraws it in place, never re-laid out: raymond keeps it flat until
 * the pointer raises it by one pixel, and sinks it while held or open, as
 * Windows 2000's toolbars do. A command that stays on (a star) sets
 * `aria-pressed`, which the ghost button draws held down, and raymond
 * latched, sunk over a dithered face.
 *
 * One that opens a menu or a popover of its own cannot be followed into the
 * ⋯ menu: it stays on the bar. `ToolbarMenu` is a menu that can.
 */
function ToolbarButton(props: ToolbarButtonProps) {
  const internal = React.useContext(ToolbarInternalContext);
  const item = React.useContext(ToolbarItemContext);
  const named = withChildName(props);
  if (item?.surface === "overflow") return <ButtonMenuItem {...named} />;
  if (!internal) return <LoneToolbarButton {...named} />;
  return <BarToolbarButton {...named} />;
}

/**
 * With `asChild`, the name its child carries (`<a aria-label="Download">`) is
 * its own: its tooltip shows it, and its row in the ⋯ menu reads it.
 */
function withChildName(props: ToolbarButtonProps): ToolbarButtonProps {
  if (!props.asChild || props["aria-label"] !== undefined) return props;
  if (!React.isValidElement<{ "aria-label"?: string }>(props.children))
    return props;
  const name = props.children.props["aria-label"];
  return name === undefined ? props : { ...props, "aria-label": name };
}

const toIcon = (size: ToolbarButtonProps["size"]) => {
  switch (size) {
    case "xs":
      return "icon-xs" as const;
    case "sm":
      return "icon-sm" as const;
    case "lg":
      return "icon-lg" as const;
    case "default":
      return "icon" as const;
    default:
      return size;
  }
};

const pressed = (value: React.AriaAttributes["aria-pressed"]) =>
  value === true || value === "true";

/** Outside a toolbar, as it always was: an icon size unless given one. */
function LoneToolbarButton({
  variant = "ghost",
  size = "icon",
  value,
  shortcut,
  tooltip,
  labelCollapse: _labelCollapse,
  priority: _priority,
  active: _active,
  className,
  ...props
}: ToolbarButtonProps) {
  const group = React.useContext(GroupContext);
  const button = (
    <Button
      variant={variant}
      size={size}
      data-slot="toolbar-button"
      className={cn(
        variant === "ghost" && FLAT,
        group && group.selection !== "none" && value !== undefined && TOGGLE,
        className,
      )}
      value={group ? undefined : value}
      {...props}
    />
  );
  const toggle =
    group && group.selection !== "none" && value !== undefined ? (
      <ToggleGroupPrimitive.Item value={value} asChild>
        {button}
      </ToggleGroupPrimitive.Item>
    ) : (
      button
    );
  if (tooltip === undefined && shortcut === undefined) return toggle;
  return (
    <CommandTooltip
      enabled
      text={tooltip ?? props["aria-label"]}
      shortcut={shortcut}
    >
      {toggle}
    </CommandTooltip>
  );
}

function BarToolbarButton(props: ToolbarButtonProps) {
  const {
    variant = "ghost",
    size,
    value,
    shortcut,
    tooltip,
    labelCollapse,
    priority,
    active,
    asChild,
    disabled,
    className,
    children,
    ref,
    ...rest
  } = props;
  const internal = React.useContext(ToolbarInternalContext) as ToolbarInternal;
  const group = React.useContext(GroupContext);
  const content = contentOf(children, asChild);
  const labelled = hasLabel(content);
  const words = hasWords(content);
  const popup = rest["aria-haspopup"];
  // A trigger of the caller's own menu or popover: drawn in the ⋯ menu, its
  // surface would have nothing on the bar to open from.
  const opensSurface =
    popup !== undefined && popup !== false && popup !== "false";
  const collapsible =
    labelled &&
    hasMore(content) &&
    mayCollapse(labelCollapse, internal.labelCollapse, variant);
  const unit = useToolbarUnit({
    meta: {
      priority: opensSurface ? "pin" : priority,
      active: active ?? pressed(rest["aria-pressed"]),
      overflowable: !opensSurface,
      renderOverflow: () => <ToolbarButton {...props} ref={undefined} />,
    },
  });
  React.useEffect(() => {
    if (!opensSurface || !unit.registered || !dev()) return;
    console.warn(
      "ToolbarButton: a button that opens its own menu or popover stays on the bar, as `ToolbarMenu`, `FilterMenu` or a `ToolbarItem` with `overflow` would not.",
    );
  }, [opensSurface, unit.registered]);
  const overflowed = unit.view === "overflow";
  // A count stays when the words hide, so the button keeps its text size
  // around the icon and the number rather than turning to an icon's.
  const counted = hasCount(content);
  const { host, text, count, button } = useLabelHost(
    counted ? "stay" : "swap",
    collapsible,
    unit.item.labelHidden,
    textType(size ?? textSize(internal.size)),
  );
  const hidden = host.hidden;
  const resolved =
    size !== undefined
      ? hidden && !counted
        ? toIcon(size)
        : size
      : words && (!hidden || counted)
        ? textSize(internal.size)
        : iconSize(internal.size);
  const toggle =
    group !== null && group.selection !== "none" && value !== undefined;
  const composed = useComposedRef(ref, unit.ref, button);
  // With its words hidden, the number left beside the icon is said after them.
  const spoken = hidden && count !== "" ? `${text} ${count}` : text;
  const name = rest["aria-label"] ?? (hidden ? spoken : undefined);
  const element = (
    <CommandTooltip
      enabled={
        tooltip !== undefined || shortcut !== undefined || hidden || !words
      }
      text={tooltip ?? (labelled ? spoken : rest["aria-label"])}
      shortcut={shortcut}
    >
      <Button
        {...rest}
        {...slotProps(overflowed)}
        ref={composed}
        variant={variant}
        size={resolved}
        asChild={asChild}
        data-slot="toolbar-button"
        aria-label={name}
        className={cn(
          variant === "ghost" && FLAT,
          toggle && TOGGLE,
          overflowed && OUT_OF_FLOW,
          className,
        )}
      >
        {children}
      </Button>
    </CommandTooltip>
  );
  const body = toggle ? (
    <RovingItem toggle={value} disabled={disabled}>
      {element}
    </RovingItem>
  ) : (
    <Roving link={asChild} {...(asChild ? {} : { disabled })}>
      {element}
    </Roving>
  );
  const hosted = (
    <ToolbarItemContext.Provider value={unit.item}>
      <LabelHostContext.Provider value={host}>{body}</LabelHostContext.Provider>
    </ToolbarItemContext.Provider>
  );
  return unit.registered ? (
    <UnitLabelsContext.Provider value={unit.labels}>
      {hosted}
    </UnitLabelsContext.Provider>
  ) : (
    hosted
  );
}

function ButtonMenuItem({
  variant,
  intent: given,
  value,
  shortcut,
  tooltip,
  asChild,
  disabled,
  children,
  onClick,
  "aria-label": ariaLabel,
  "aria-pressed": ariaPressed,
}: ToolbarButtonProps) {
  const group = React.useContext(GroupContext);
  const intent = menuIntent(variant, given);
  const content = contentOf(children, asChild);
  const inner = (
    <>
      {content}
      {!hasWords(content) && (
        <span>{typeof tooltip === "string" ? tooltip : ariaLabel}</span>
      )}
      {shortcut && <DropdownMenuShortcut>{shortcut}</DropdownMenuShortcut>}
    </>
  );
  // The menu item's event, not the button's: the button is out of sight.
  const select = onClick as unknown as React.MouseEventHandler<HTMLDivElement>;
  if (group && group.selection !== "none" && value !== undefined) {
    if (group.selection === "single") {
      return (
        <DropdownMenuRadioItem
          value={value}
          intent={intent}
          disabled={disabled}
        >
          {inner}
        </DropdownMenuRadioItem>
      );
    }
    return (
      <DropdownMenuCheckboxItem
        checked={group.values.includes(value)}
        onCheckedChange={() => group.toggle(value)}
        intent={intent}
        disabled={disabled}
      >
        {inner}
      </DropdownMenuCheckboxItem>
    );
  }
  if (ariaPressed !== undefined) {
    return (
      <DropdownMenuCheckboxItem
        checked={pressed(ariaPressed)}
        intent={intent}
        disabled={disabled}
        onClick={select}
      >
        {inner}
      </DropdownMenuCheckboxItem>
    );
  }
  if (asChild && React.isValidElement(children)) {
    return (
      <DropdownMenuItem asChild intent={intent} disabled={disabled}>
        {React.cloneElement(children, undefined, inner)}
      </DropdownMenuItem>
    );
  }
  return (
    <DropdownMenuItem intent={intent} disabled={disabled} onClick={select}>
      {inner}
    </DropdownMenuItem>
  );
}

/**
 * A menu of the toolbar's own: a button naming it, with an icon, its words
 * (which hide to fit, or never show with `iconOnly`) and its `value`, the
 * choice it holds. In the ⋯ menu it is a submenu.
 */
function ToolbarMenu(props: ToolbarMenuProps) {
  const item = React.useContext(ToolbarItemContext);
  if (item?.surface === "overflow") return <MenuSub {...props} />;
  return <BarToolbarMenu {...props} />;
}

interface ToolbarMenuProps {
  icon?: React.ReactNode;
  /** Its name: its words on the bar, its tooltip, its row in the ⋯ menu. */
  label: string;
  /** Show the icon alone, named and tooltipped by `label`. */
  iconOnly?: boolean;
  /** The choice it holds, shown after its words (`Open`, `Alice`). */
  value?: React.ReactNode;
  /**
   * Set away from its default: it leaves the bar last within its
   * `priority`, and is counted on the ⋯ while it is in there.
   */
  active?: boolean;
  variant?: "ghost" | "outline";
  labelCollapse?: "auto" | "never";
  priority?: ToolbarPriority;
  align?: "start" | "end";
  contentClassName?: string;
  disabled?: boolean;
  /** `DropdownMenu` items. */
  children: React.ReactNode;
}

function BarToolbarMenu(props: ToolbarMenuProps) {
  const {
    icon,
    label,
    iconOnly,
    value,
    active,
    variant,
    labelCollapse,
    priority,
    align = "start",
    contentClassName,
    disabled,
    children,
  } = props;
  const unit = useToolbarUnit({
    meta: {
      priority,
      active,
      overflowable: true,
      renderOverflow: () => <ToolbarMenu {...props} />,
    },
  });
  const overflowed = unit.view === "overflow";
  const menu = (
    <DropdownMenu>
      <Roving disabled={disabled}>
        <DropdownMenuTrigger asChild>
          <ToolbarMenuButton
            {...slotProps(overflowed)}
            ref={unit.ref}
            icon={icon}
            label={label}
            iconOnly={iconOnly}
            value={value}
            variant={variant}
            labelCollapse={labelCollapse}
            disabled={disabled}
            className={cn(overflowed && OUT_OF_FLOW)}
          />
        </DropdownMenuTrigger>
      </Roving>
      {/* Named by the label alone: a phone's sheet is titled by it. */}
      <DropdownMenuContent
        aria-label={label}
        align={align}
        className={contentClassName}
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
  const body = (
    <ToolbarItemContext.Provider value={unit.item}>
      {menu}
    </ToolbarItemContext.Provider>
  );
  return unit.registered ? (
    <UnitLabelsContext.Provider value={unit.labels}>
      {body}
    </UnitLabelsContext.Provider>
  ) : (
    body
  );
}

interface ToolbarMenuButtonProps
  extends Omit<
    React.ComponentProps<typeof Button>,
    "size" | "variant" | "value" | "children" | "asChild"
  > {
  icon?: React.ReactNode;
  /** Its name: its words, and its tooltip once they hide. */
  label: string;
  /** Show the icon alone, named and tooltipped by `label`. */
  iconOnly?: boolean;
  /**
   * The choice its menu holds, shown after its words (`Open`, `Alice`). A
   * `max-width` on the button cuts a long one short with an ellipsis.
   */
  value?: React.ReactNode;
  variant?: "ghost" | "outline";
  labelCollapse?: "auto" | "never";
}

/**
 * The button a `ToolbarMenu` opens from, for a menu of the toolbar's that
 * takes its trigger as a child, a `FilterMenu`: an icon, its words, its
 * `value` and a ▾. Short of room the words hide, as a command's do, and the
 * button keeps its size, the ▾ and the value with it. The part around it
 * holds its place on the bar and in the ⋯ menu; it holds none of its own.
 */
function ToolbarMenuButton({
  icon,
  label,
  iconOnly = false,
  value,
  variant = "ghost",
  labelCollapse,
  className,
  ref,
  ...props
}: ToolbarMenuButtonProps) {
  const internal = React.useContext(ToolbarInternalContext);
  const item = React.useContext(ToolbarItemContext);
  const size = internal?.size ?? "default";
  const collapsible =
    !iconOnly &&
    icon !== undefined &&
    mayCollapse(labelCollapse, internal?.labelCollapse ?? "auto", variant);
  const { host, button } = useLabelHost(
    "stay",
    collapsible,
    item?.labelHidden ?? false,
  );
  const hidden = host.hidden;
  const id = React.useId();
  const composed = useComposedRef(ref, button);
  const named = value !== undefined && !iconOnly;
  return (
    <LabelHostContext.Provider value={host}>
      <CommandTooltip enabled={iconOnly || hidden} text={label}>
        <Button
          {...props}
          ref={composed}
          variant={variant}
          size={iconOnly ? iconSize(size) : textSize(size)}
          data-slot="toolbar-menu"
          aria-label={
            props["aria-label"] ??
            (iconOnly || (hidden && !named) ? label : undefined)
          }
          // The words hidden to fit still name it, with the value after them.
          aria-labelledby={
            props["aria-labelledby"] ??
            (named ? `${id}-label ${id}-value` : undefined)
          }
          className={cn(variant === "ghost" && FLAT, className)}
        >
          {icon}
          {!iconOnly && (
            <ToolbarLabel
              className={
                value !== undefined ? "text-muted-foreground" : undefined
              }
            >
              <span id={`${id}-label`}>{label}</span>
            </ToolbarLabel>
          )}
          {named && (
            // Clipped across only; the padding, which the margin takes back,
            // keeps a glyph's overhang at either end out of the clip, where
            // raymond's small type draws the A of "Anyone" a pixel early.
            <span
              id={`${id}-value`}
              className="-mx-0.5 min-w-0 overflow-x-clip px-0.5 text-ellipsis"
            >
              {value}
            </span>
          )}
          {!iconOnly && <ChevronDownIcon className="text-muted-foreground" />}
        </Button>
      </CommandTooltip>
    </LabelHostContext.Provider>
  );
}

function MenuSub({
  icon,
  label,
  value,
  active,
  disabled,
  contentClassName,
  children,
}: ToolbarMenuProps) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger disabled={disabled}>
        {icon}
        <OverflowName marked={active === true && value === undefined}>
          {label}
        </OverflowName>
        {value !== undefined && (
          <OverflowValue active={active}>{value}</OverflowValue>
        )}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent aria-label={label} className={contentClassName}>
        {children}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

/**
 * The room between a toolbar's clusters, pushing what follows to its end.
 * It is the first to give up its room; with one, the cluster before the last
 * spacer goes into the ⋯ menu before the one after it, and the ⋯ stands at
 * the end of the first cluster that overflows.
 */
function ToolbarSpacer({
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "children">) {
  const unit = useToolbarUnit({
    kind: "spacer",
    meta: { overflowable: false },
  });
  const store = unit.internal?.store;
  const before = React.useSyncExternalStore(
    store?.subscribe ?? noSubscribe,
    () => {
      const trigger = store?.result.trigger;
      return trigger?.at === "before" ? trigger.id : null;
    },
    () => null,
  );
  return (
    <>
      {before === unit.id && <OverflowTrigger />}
      <div
        ref={unit.ref}
        aria-hidden
        data-slot="toolbar-spacer"
        className={cn("min-w-0 flex-1", className)}
        {...props}
      />
    </>
  );
}

/** A Separator's props, less the word a horizontal rule may carry: a toolbar's stands upright. */
type ToolbarSeparatorProps = React.ComponentProps<
  typeof SeparatorPrimitive.Root
> & { purpose?: SeparatorPurpose };

/**
 * A rule between groups of commands, etched under raymond as every
 * Separator is. In a toolbar one that would part nothing (at an end, beside
 * a spacer or the ⋯, after another) is not drawn, and the ⋯ menu parts what
 * it held at the same place.
 */
function ToolbarSeparator(props: ToolbarSeparatorProps) {
  const item = React.useContext(ToolbarItemContext);
  if (item?.surface === "overflow") return <DropdownMenuSeparator />;
  return <BarSeparator {...props} />;
}

function BarSeparator({ className, ref, ...props }: ToolbarSeparatorProps) {
  const unit = useToolbarUnit({
    kind: "separator",
    meta: { overflowable: false },
  });
  const composed = useComposedRef(ref, unit.ref);
  const separator = (
    <Separator
      orientation="vertical"
      data-slot="toolbar-separator"
      // A Separator stretches to its row; given a height of its own, as this
      // one is, a stretched item stands at the row's top instead.
      className={cn(
        "mx-1 h-5 data-vertical:self-center",
        unit.view === "hidden" && OUT_OF_FLOW,
        className,
      )}
      {...props}
      ref={composed}
    />
  );
  if (!unit.internal) return separator;
  return (
    <ToolbarPrimitive.Separator asChild>{separator}</ToolbarPrimitive.Separator>
  );
}

/**
 * Anything else on a toolbar, counted and moved as one part: give it
 * `overflow`, what it is in the ⋯ menu, or it stays on the bar. A `flex`
 * one takes the room left, down to `minWidth`, or down to its
 * `ToolbarItemText` cut to `keepChars`. Its `overflow` renders in the menu,
 * beyond any context its own children provide: what it needs it takes from
 * the closure it is written in.
 */
function ToolbarItem({
  priority,
  flex = false,
  minWidth,
  keepChars,
  active,
  overflow,
  className,
  style,
  children,
  ref,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  priority?: ToolbarPriority;
  flex?: boolean;
  minWidth?: number;
  /**
   * With `flex`: its `ToolbarItemText` keeps at least its first `keepChars`
   * characters (all of them when it has fewer), and the item never gets
   * narrower than that: a search beside it narrows and the commands go into
   * the ⋯ menu first. Only a bar too narrow for what is pinned to it cuts it
   * shorter. Measured at each layout, in the text's own font; the larger of
   * this and `minWidth` wins.
   */
  keepChars?: number;
  /**
   * Set away from its default: it leaves the bar last within its
   * `priority`, and is counted on the ⋯ while it is in there.
   */
  active?: boolean;
  overflow?:
    | React.ReactNode
    | ((context: {
        close: (options?: ToolbarCloseOverflowOptions) => void;
      }) => React.ReactNode);
  children?: React.ReactNode;
}) {
  const item = React.useContext(ToolbarItemContext);
  if (item?.surface === "overflow") {
    return (
      <>
        {typeof overflow === "function"
          ? overflow({ close: item.closeOverflow })
          : overflow}
      </>
    );
  }
  return (
    <BarItem
      {...{
        priority,
        flex,
        minWidth,
        keepChars,
        active,
        overflow,
        className,
        style,
        ref,
      }}
      {...props}
    >
      {children}
    </BarItem>
  );
}

/** The `keepChars` of a title's item: a block header's name, a dialog title bar's title. */
const TITLE_KEEP_CHARS = 20;

const px = (value: string) => Number.parseFloat(value) || 0;

/** How wide a Range over `el`'s contents is; 0 where nothing lays it out. */
function wordsWidth(el: HTMLElement): number {
  const range = document.createRange();
  range.selectNodeContents(el);
  return range.getBoundingClientRect?.().width ?? 0;
}

/**
 * How narrow a `flex` item gets: with its text cut to `chars` characters and
 * an ellipsis (`keep`), and with its text cut away, what is around it left
 * (`bare`). Worked out from its content, not its own width: a `flex` item
 * takes the room the row has left, which says nothing of what it holds.
 */
function keepWidth(
  el: HTMLElement,
  chars: number,
): { keep: number; bare: number } {
  const text = el.querySelector<HTMLElement>("[data-slot=toolbar-item-text]");
  if (!text) return { keep: 0, bare: 0 };
  const style = getComputedStyle(el);
  // Laid out by its content: its children grow into nothing, so each is as
  // wide as it holds, the text's own box already cut to what it shows.
  const children = [...el.children].filter((child) => {
    const own = getComputedStyle(child);
    return own.display !== "none" && own.position !== "absolute";
  });
  const content =
    px(style.paddingLeft) +
    px(style.paddingRight) +
    children.reduce((sum, child) => sum + outerWidth(child), 0) +
    px(style.columnGap) * Math.max(children.length - 1, 0);
  // Its words alone: a padding is room around them (a focused link's ring),
  // which `content` already counts and their cut leaves as it is.
  const own = getComputedStyle(text);
  const shown =
    text.getBoundingClientRect().width -
    px(own.paddingLeft) -
    px(own.paddingRight);
  // Cut short by its own box, or by a button or link in it that cuts its
  // own words short: either holds back what it does not show.
  let held = Math.max(0, text.scrollWidth - text.clientWidth);
  for (const inner of text.querySelectorAll("*")) {
    held = Math.max(held, inner.scrollWidth - inner.clientWidth);
  }
  // Scroll widths are whole pixels and a cut under one shows in neither, so
  // their sum with the box follows how far the row squeezes the text: one
  // width laid out apart narrowing and widening. A Range sees the words
  // whole, cut or not, to the layout's fraction. An engine whose Range sees
  // only what shows comes short of what is held back, and keeps the sum.
  const words = wordsWidth(text);
  const whole =
    words + 1 >= shown + held ? Math.max(shown, words) : shown + held;
  const letters = [...(text.textContent ?? "").trim()];
  const cut =
    letters.length <= chars
      ? whole
      : (fontTextWidth(text, `${letters.slice(0, chars).join("")}…`) ??
        (whole * (chars + 1)) / letters.length);
  return {
    keep: content - shown + Math.min(whole, cut),
    bare: content - shown,
  };
}

function BarItem({
  priority,
  flex,
  minWidth,
  keepChars,
  active,
  overflow,
  className,
  style,
  children,
  ref,
  ...props
}: React.ComponentProps<typeof ToolbarItem>) {
  const internal = React.useContext(ToolbarInternalContext);
  const store = internal?.store;
  const close = store?.closeOverflow;
  const unit = useToolbarUnit({
    meta: {
      priority: overflow === undefined ? "pin" : priority,
      active,
      overflowable: overflow !== undefined,
      flex,
      renderOverflow: () =>
        typeof overflow === "function"
          ? overflow({ close: close ?? (() => {}) })
          : overflow,
    },
    measure: flex
      ? (_view, el) => {
          const { keep, bare } =
            keepChars === undefined
              ? { keep: 0, bare: 0 }
              : keepWidth(el, keepChars);
          // Cut past its keepChars when the bar is that short, it still
          // holds what is around its text: a marker, its padding.
          return {
            width: Math.max(minWidth ?? 0, keep),
            minWidth: Math.max(minWidth ?? 0, bare),
          };
        }
      : undefined,
  });
  const overflowed = unit.view === "overflow";
  const composed = useComposedRef(ref, unit.ref);
  // Held to the width the bar counted it at: from a basis of nothing it is
  // handed only what the others leave, and a search beside it keeps its
  // widest while there is any room at all.
  const floor = React.useSyncExternalStore(
    store?.subscribe ?? noSubscribe,
    () => store?.result.floors[unit.id],
    () => undefined,
  );
  const least = flex ? (floor ?? minWidth) : undefined;
  return (
    <ToolbarItemContext.Provider value={unit.item}>
      <div
        {...props}
        {...slotProps(overflowed)}
        ref={composed}
        data-slot="toolbar-item"
        className={cn(
          "flex shrink-0 items-center",
          flex && "min-w-0 flex-1",
          overflowed && OUT_OF_FLOW,
          className,
        )}
        style={least !== undefined ? { minWidth: least, ...style } : style}
      >
        {children}
      </div>
    </ToolbarItemContext.Provider>
  );
}

/**
 * The text of a `ToolbarItem` that is cut short to fit, down to the item's
 * `keepChars`. The bar lays itself out again when its words or its font
 * change. Outside a `ToolbarItem`, only the span.
 */
function ToolbarItemText({
  className,
  ref,
  ...props
}: React.ComponentProps<"span">) {
  const store = React.useContext(ToolbarInternalContext)?.store;
  const own = React.useRef<HTMLSpanElement | null>(null);
  const composed = useComposedRef(ref, own);
  React.useLayoutEffect(() => {
    const el = own.current;
    if (!store || !el) return;
    store.observe(el);
    return () => store.unobserve(el);
  }, [store]);
  // Cut short, new words change no box the bar watches.
  const words = React.useRef<string | null>(null);
  React.useLayoutEffect(() => {
    const next = own.current?.textContent ?? "";
    if (next === words.current) return;
    words.current = next;
    store?.schedule();
  });
  return (
    <span
      {...props}
      ref={composed}
      data-slot="toolbar-item-text"
      className={cn("min-w-0 truncate", className)}
    />
  );
}

type ToolbarFocusableProps = {
  /** Its child is a link (`a[href]`), which takes no `type`. */
  link?: boolean;
  /** Skipped by the arrow keys, as the button it wraps is when disabled. */
  disabled?: boolean;
  children: React.ReactElement;
};

/**
 * Puts its one child, a button or a link (or a trigger given one through
 * `asChild`), in its toolbar's arrow-key order, sharing the one Tab stop of
 * the bar's commands. For a button or link a `ToolbarItem` draws itself.
 * Outside a toolbar, or in its ⋯ menu, it renders the child as it is.
 */
function ToolbarFocusable(props: ToolbarFocusableProps) {
  return <Roving {...props} />;
}

export {
  CommandTooltip,
  TITLE_KEEP_CHARS,
  Toolbar,
  ToolbarButton,
  type ToolbarCloseOverflowOptions,
  type ToolbarContextValue,
  ToolbarCount,
  ToolbarFocusable,
  ToolbarGroup,
  ToolbarItem,
  type ToolbarItemContextValue,
  ToolbarItemText,
  ToolbarLabel,
  ToolbarMenu,
  ToolbarMenuButton,
  ToolbarOverflow,
  type ToolbarPriority,
  ToolbarSearch,
  type ToolbarSearchHandle,
  ToolbarSeparator,
  ToolbarSpacer,
  useToolbar,
  useToolbarItem,
};
