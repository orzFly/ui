import "#base/toolbar.css";
import "#look/toolbar.css";
import { clsx } from "clsx";
import { Slot, Toolbar as ToolbarPrimitive } from "radix-ui";
import * as React from "react";
import { otherDocument } from "../../lib/other-window.ts";
import { partClass, slotOf } from "../../names/index.ts";
import { Kbd } from "../kbd.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../tooltip.tsx";
import {
  type LabelHost,
  LabelHostContext,
  outOfFlow,
  type ToolbarInternal,
  ToolbarInternalContext,
  ToolbarItemContext,
  type ToolbarStore,
  UnitLabelsContext,
  useComposedRef,
} from "./store.ts";

/**
 * A command's words, which hide to fit on a fine pointer, or under a finger
 * too in a toolbar whose `labelCollapse` is `always`, its icon staying and its
 * tooltip and name taking the words over. Outside a toolbar, or in the ⋯
 * menu, it is plain text.
 */
export function ToolbarLabel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const host = React.useContext(LabelHostContext);
  const labels = React.useContext(UnitLabelsContext);
  const ref = React.useRef<HTMLSpanElement>(null);
  const hidden = host?.hidden ?? false;
  const collapsible = host?.collapsible ?? false;
  const mode = host?.mode ?? "swap";
  const button = host?.button;
  const font = host?.font;
  React.useLayoutEffect(() => {
    if (!collapsible || !labels || !ref.current || !button) return;
    return labels.add({ el: ref.current, mode, button });
  }, [collapsible, labels, mode, button]);
  const setText = host?.setText;
  React.useLayoutEffect(() => {
    setText?.(ref.current?.textContent ?? "");
  });
  return (
    <span
      ref={ref}
      data-slot={slotOf("toolbar-label")}
      aria-hidden={hidden || undefined}
      {...outOfFlow(hidden, hidden ? font : undefined)}
      className={clsx(partClass("toolbar-label"), className)}
    >
      {children}
    </span>
  );
}

/**
 * How many a command leads to, after its words (Muted 3). On a pressed command it takes the
 * words' colour. While the words hide it stays beside the icon, the command's name and tooltip
 * saying the words and then the number; in the ⋯ menu it stands at the end of the row.
 */
export function ToolbarCount({
  className,
  children,
  ...props
}: React.ComponentProps<"span">) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const setCount = React.useContext(LabelHostContext)?.setCount;
  React.useLayoutEffect(() => {
    setCount?.(ref.current?.textContent?.trim() ?? "");
  });
  React.useLayoutEffect(() => () => setCount?.(""), [setCount]);
  // A space a flex item never draws at its start, which keeps the number apart from
  // the words in a text content.
  return (
    <span
      ref={ref}
      data-slot={slotOf("toolbar-count")}
      className={clsx(partClass("toolbar-count"), className)}
      {...props}
    >
      {" "}
      {children}
    </span>
  );
}

function walk(
  children: React.ReactNode,
  visit: (child: React.ReactNode) => boolean,
): boolean {
  let found = false;
  React.Children.forEach(children, (child) => {
    if (found) return;
    if (
      React.isValidElement<{ children?: React.ReactNode }>(child) &&
      child.type === React.Fragment
    ) {
      found = walk(child.props.children, visit);
      return;
    }
    if (visit(child)) found = true;
  });
  return found;
}

const isLabel = (child: React.ReactNode) =>
  React.isValidElement(child) && child.type === ToolbarLabel;

/** What a command shows: its child's children when it renders through `asChild`. */
export function contentOf(
  children: React.ReactNode,
  asChild: boolean | undefined,
): React.ReactNode {
  if (!asChild) return children;
  return React.isValidElement<{ children?: React.ReactNode }>(children)
    ? children.props.children
    : children;
}

/** Holds a `ToolbarLabel`. */
export const hasLabel = (content: React.ReactNode) => walk(content, isLabel);

const isCount = (child: React.ReactNode) =>
  React.isValidElement(child) && child.type === ToolbarCount;

/** Holds a `ToolbarCount`, which stays when the label hides. */
export const hasCount = (content: React.ReactNode) => walk(content, isCount);

/**
 * Holds something besides its label, an icon, which stays when the label
 * hides. A count is not enough: a number alone would not say what it counts.
 */
export const hasMore = (content: React.ReactNode) =>
  walk(
    content,
    (child) =>
      !isLabel(child) &&
      !isCount(child) &&
      child !== null &&
      child !== undefined &&
      typeof child !== "boolean",
  );

/** Shows words: a `ToolbarLabel` or bare text. */
export const hasWords = (content: React.ReactNode) =>
  walk(
    content,
    (child) =>
      isLabel(child) || typeof child === "string" || typeof child === "number",
  );

/**
 * Whether a command's label may hide: its own `labelCollapse` first, then
 * the toolbar's `never`, then never for a primary or destructive command,
 * whose words say what it does before it is done.
 */
export function mayCollapse(
  own: "auto" | "never" | undefined,
  toolbar: "auto" | "never" | "always",
  variant: string | null | undefined,
): boolean {
  if (own) return own === "auto";
  if (toolbar === "never") return false;
  return variant !== "default" && variant !== "destructive";
}

/**
 * A button that holds a `ToolbarLabel`: whether it hides, and the words it
 * shows. `font` is the type the words show in, for a button that swaps to an
 * icon size as they hide (`textType`).
 */
export function useLabelHost(
  mode: "swap" | "stay",
  collapsible: boolean,
  hidden: boolean,
  font?: React.CSSProperties,
) {
  const button = React.useRef<HTMLElement | null>(null);
  const [text, setText] = React.useState("");
  const [count, setCount] = React.useState("");
  const host = React.useMemo<LabelHost>(
    () => ({
      mode,
      collapsible,
      hidden: collapsible && hidden,
      font,
      button,
      setText,
      setCount,
    }),
    [mode, collapsible, hidden, font],
  );
  return { host, text, count, button };
}

/**
 * A command's tooltip, its name, around the one element that triggers it,
 * mounted whether or not it may open: wrapping a button only while its label
 * is hidden would remount it as the bar narrows, and a button holding the
 * focus would lose it. In a toolbar it shares the bar's tooltip provider;
 * elsewhere it brings its own.
 */
export function CommandTooltip({
  enabled,
  text,
  shortcut,
  container,
  children,
  ...props
}: React.ComponentProps<typeof TooltipTrigger> & {
  /** Whether it may open: off while the command shows its name in words. */
  enabled: boolean;
  /** The command's name, as its `aria-label` or its words say it. */
  text: React.ReactNode;
  /** The key that runs it, drawn after the name. */
  shortcut?: string;
  /** Where the tooltip is portalled; an element in full screen needs its own. */
  container?: React.ComponentProps<typeof TooltipContent>["container"];
}) {
  const internal = React.useContext(ToolbarInternalContext);
  const [open, setOpen] = React.useState(false);
  // Held shut, the tooltip still hears a hover or a focus open it, but not
  // the pointer or the focus leave: an open taken while the words showed, or
  // kept as they came back, would show it the moment they hide again,
  // wherever the pointer is by then.
  if (!enabled && open) setOpen(false);
  // Outside a toolbar, which provides them, only a command given a tooltip
  // has one, under a provider of its own.
  if (!internal && !enabled)
    return <Slot.Root {...props}>{children}</Slot.Root>;
  const tooltip = (
    <Tooltip
      open={enabled && open}
      onOpenChange={(next) => setOpen(enabled && next)}
      // A container given here is where the tooltip stands, as the context's
      // is for one given none.
      disableHoverableContent={otherDocument(container) !== null || undefined}
    >
      <TooltipTrigger
        asChild
        {...props}
        // Radix reports a change of `open` only against the last render's: a
        // focus that comes and goes in one go, as one a dialog's trap sends
        // straight back does, asked it open and its close went unheard, the
        // tooltip left over the dialog and after it (UI-467). Closed here too.
        onBlur={(event) => {
          props.onBlur?.(event);
          setOpen(false);
        }}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent container={container}>
        {text}
        {shortcut && <Kbd>{shortcut}</Kbd>}
      </TooltipContent>
    </Tooltip>
  );
  return internal ? tooltip : <TooltipProvider>{tooltip}</TooltipProvider>;
}

/**
 * Set around a trigger a part has already put in its toolbar's arrow-key
 * order (a `FilterMenu`'s), so a `ToolbarButton` given as that trigger does
 * not put it in twice: listed twice, the arrows would stop on it.
 */
export const RovingTaken = React.createContext(false);

type RovingProps = React.ComponentProps<typeof Slot.Root> & {
  link?: boolean;
  /** Its value as a toggle of a `ToolbarGroup` with a `selection`. */
  toggle?: string;
  /** Skipped by the arrow keys, as the button it wraps is. */
  disabled?: boolean;
};

/**
 * A command's place in its toolbar's arrow-key order: one Tab stop for the
 * bar's commands, the arrows moving between them. Outside a toolbar, or in
 * its ⋯ menu, which has arrows of its own and is no stop of the bar's,
 * nothing.
 */
export function Roving({ link, toggle, ...props }: RovingProps) {
  const internal = React.useContext(ToolbarInternalContext);
  const item = React.useContext(ToolbarItemContext);
  const taken = React.useContext(RovingTaken);
  if (!internal || taken || item?.surface === "overflow")
    return <Slot.Root {...props} />;
  return <RovingItem link={link} toggle={toggle} {...props} />;
}

/**
 * `Roving` whether or not a part around it has taken the arrow-key order
 * over (`RovingTaken`): that part's own trigger. Only inside a toolbar.
 */
export function RovingItem({
  link,
  toggle,
  ref,
  onMouseDown,
  ...props
}: RovingProps) {
  const { store } = React.useContext(ToolbarInternalContext) as ToolbarInternal;
  const stop = useRovingStop(store);
  const composed = useComposedRef(ref, stop.ref);
  const own = {
    ...props,
    ref: composed,
    tabIndex: stop.tabIndex,
    // As Radix's own items do: where a press focuses no button, the one
    // pressed is still the one Tab comes back to.
    onMouseDown: (event: React.MouseEvent<HTMLElement>) => {
      onMouseDown?.(event);
      store.pointAt(event.currentTarget);
    },
  };
  if (toggle !== undefined) {
    return (
      <ToolbarPrimitive.ToggleItem
        asChild
        value={toggle}
        {...(own as Omit<
          React.ComponentProps<typeof ToolbarPrimitive.ToggleItem>,
          "value"
        >)}
      />
    );
  }
  // A link takes no `type`, which the button's part would write onto it.
  if (link) {
    return (
      <ToolbarPrimitive.Link
        asChild
        {...(own as React.ComponentProps<typeof ToolbarPrimitive.Link>)}
      />
    );
  }
  return (
    <ToolbarPrimitive.Button
      asChild
      {...(own as React.ComponentProps<typeof ToolbarPrimitive.Button>)}
    />
  );
}

/**
 * Whether this command is the one its toolbar's Tab reaches (`stop`), as
 * its `tabIndex`. Radix keeps that stop on the bar's own element, before
 * everything in it, and hands the focus on from there: past a search's
 * field that stands before the commands, and back to them from the field.
 */
function useRovingStop(store: ToolbarStore) {
  const own = React.useRef<HTMLElement | null>(null);
  const isStop = React.useSyncExternalStore(
    store.subscribeStop,
    () => own.current !== null && store.stop === own.current,
    () => false,
  );
  const ref = React.useCallback(
    (el: HTMLElement | null) => {
      own.current = el;
      if (!el) return;
      const remove = store.addRover(el);
      return () => {
        own.current = null;
        remove();
      };
    },
    [store],
  );
  // Disabled, or enabled again, it may give the stop up or take it.
  React.useLayoutEffect(() => store.scheduleStop());
  return { ref, tabIndex: isStop ? 0 : -1 };
}
