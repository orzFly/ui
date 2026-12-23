import "#base/nav-list.css";
import "#look/nav-list.css";
import { clsx } from "clsx";
import { ChevronDownIcon } from "lucide-react";
import { Slot } from "radix-ui";
import * as React from "react";

import type { PartState } from "../contract.ts";
import { isPlainPress } from "../lib/link.ts";
import { partClass, slotOf } from "../names/index.ts";

/**
 * How a column of places is drawn. `rows` tiles full rows, the current one in the state fill
 * and cue: an app's folders, a site's pages. `rail` hangs quiet lines off a rule down their
 * leading edge, the current one laying the state cue over the rule: the sections of the page in
 * view, beside the page. A rail's rows take the size of the text around them.
 */
type NavListVariant = PartState<"nav-list">["variant"];

// The nearest NavList's variant, for a nested place's indent step; the look reads the list's own
// class (nav-list.css).
const NavListContext = React.createContext<NavListVariant>("rows");

interface GroupContextValue {
  contentId: string;
  state: "auto" | "open" | "closed";
  expanded: boolean;
  setOpen: (open: boolean) => void;
  setContent: (content: HTMLElement | null) => void;
}

const GroupContext = React.createContext<GroupContextValue | null>(null);

interface GroupRowContextValue {
  placeId: string | undefined;
  setPlaceId: (id: string) => void;
  onPlaceClick: (event: React.MouseEvent<HTMLElement>) => void;
}

const GroupRowContext = React.createContext<GroupRowContextValue | null>(null);

/**
 * A column of places to go: an app's folders, a settings screen's sections, a document's parts.
 * Rows tile with no gap; the current one takes the primary's tint and the state
 * cue, its words in the primary, or with `variant="rail"` the cue and the words alone, over the
 * rule. Put it in a `nav` named with `aria-label`, and head
 * each group with a `NavListHeading`.
 */
function NavList({
  variant = "rows",
  className,
  ...props
}: React.ComponentProps<"ul"> & { variant?: NavListVariant }) {
  return (
    <NavListContext.Provider value={variant}>
      <ul
        data-slot={slotOf("nav-list")}
        className={clsx(partClass("nav-list", { variant }), className)}
        {...props}
      />
    </NavListContext.Provider>
  );
}

function NavListItem({ className, ...props }: React.ComponentProps<"li">) {
  return (
    <li data-slot={slotOf("nav-list-item")} className={className} {...props} />
  );
}

/**
 * One step of indent per level of nesting, past the row's own padding. The fallback is for an app
 * whose Tailwind has not written the step on the page, or that has no Tailwind.
 */
const indent = (
  depth: number,
  style: React.CSSProperties | undefined,
  step = 4,
) =>
  depth > 0
    ? {
        paddingLeft: `calc(var(--spacing, 0.25rem) * ${3 + depth * step})`,
        ...style,
      }
    : style;

/**
 * One place. `current` marks the place on screen and sets `aria-current`, `"page"` unless given
 * another token (`"location"` for a part of the document in view). `asChild` renders a router's
 * link, or a `button` for a place that is app state rather than a URL. `depth` indents a nested
 * place one step per level. Lead with an icon and end with a `NavListCount` as needed.
 */
function NavListLink({
  className,
  current,
  depth = 0,
  asChild = false,
  style,
  ...props
}: React.ComponentProps<"a"> & {
  current?: boolean | "page" | "location" | "true";
  depth?: number;
  asChild?: boolean;
}) {
  const Comp = asChild ? Slot.Root : "a";
  const variant = React.useContext(NavListContext);
  const row = React.useContext(GroupRowContext);
  const ownId = React.useId();
  const id = props.id ?? ownId;
  const setPlaceId = row?.setPlaceId;
  React.useLayoutEffect(() => {
    setPlaceId?.(id);
  }, [setPlaceId, id]);
  const onClick = props.onClick;
  return (
    <Comp
      data-slot={slotOf("nav-list-link")}
      data-current={current ? "" : undefined}
      aria-current={current === true ? "page" : current || undefined}
      style={indent(depth, style, variant === "rail" ? 3 : 4)}
      className={clsx(partClass("nav-list-link"), className)}
      {...props}
      id={row ? id : props.id}
      onClick={
        row
          ? (event: React.MouseEvent<HTMLAnchorElement>) => {
              onClick?.(event);
              row.onPlaceClick(event);
            }
          : onClick
      }
    />
  );
}

/** A place's count, unread or waiting, at the row's end. */
function NavListCount({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot={slotOf("nav-list-count")}
      className={clsx(partClass("nav-list-count"), className)}
      {...props}
    />
  );
}

/**
 * A group's heading, above the `NavList` it names. `asChild` renders the heading element the
 * page's outline needs (`h2`, `h3`); a link inside it, to the group's own page, underlines
 * on hover. `depth` indents it with the places it heads.
 */
function NavListHeading({
  className,
  depth = 0,
  asChild = false,
  style,
  ...props
}: React.ComponentProps<"div"> & { depth?: number; asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "div";
  return (
    <Comp
      data-slot={slotOf("nav-list-heading")}
      style={indent(depth, style)}
      className={clsx(partClass("nav-list-heading"), className)}
      {...props}
    />
  );
}

function useGroup(part: string) {
  const group = React.useContext(GroupContext);
  if (!group) throw new Error(`${part} renders inside a NavListGroup`);
  return group;
}

/**
 * A group of places the reader can close: its head, a `NavListGroupRow` or a `NavListHeading`
 * holding a `NavListGroupToggle`, then a `NavListGroupContent`. Until the reader opens or closes
 * it, it is open exactly while it holds the current place; `defaultOpen` starts it open or
 * closed instead, and `open` with `onOpenChange` controls it. `asChild` makes the caller's
 * element the group, such as the `NavListItem` it sits in. A group holds no other group.
 */
function NavListGroup({
  open,
  defaultOpen,
  onOpenChange,
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  asChild?: boolean;
}) {
  const Comp = asChild ? Slot.Root : "div";
  const contentId = React.useId();
  const [chosen, setChosen] = React.useState(defaultOpen);
  const [holdsCurrent, setHoldsCurrent] = React.useState(false);
  const [content, setContent] = React.useState<HTMLElement | null>(null);

  // Only aria-expanded waits for this. Until the reader chooses, what shows
  // is the stylesheet's, from :has([aria-current]), so the first frame
  // rendered on the server is already open over the current place.
  React.useLayoutEffect(() => {
    if (!content) return;
    const check = () =>
      setHoldsCurrent(content.querySelector("[aria-current]") !== null);
    check();
    const observer = new MutationObserver(check);
    observer.observe(content, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["aria-current"],
    });
    return () => observer.disconnect();
  }, [content]);

  const controlled = open !== undefined;
  const expanded = controlled ? open : (chosen ?? holdsCurrent);
  const chosenOpen = controlled ? open : chosen;
  const state =
    chosenOpen === undefined ? "auto" : chosenOpen ? "open" : "closed";
  const setOpen = (next: boolean) => {
    if (!controlled) setChosen(next);
    onOpenChange?.(next);
  };

  return (
    <GroupContext.Provider
      value={{ contentId, state, expanded, setOpen, setContent }}
    >
      <Comp
        {...props}
        data-slot={slotOf("nav-list-group")}
        data-state={state}
        className={clsx(partClass("nav-list-group"), className)}
      />
    </GroupContext.Provider>
  );
}

/**
 * A group's head when the group is a place: its `NavListLink`, then an icon-only
 * `NavListGroupToggle`. A plain click on the link opens the group, and never closes it.
 */
function NavListGroupRow({ className, ...props }: React.ComponentProps<"div">) {
  const group = useGroup("NavListGroupRow");
  const [placeId, setPlaceId] = React.useState<string>();
  const onPlaceClick = (event: React.MouseEvent<HTMLElement>) => {
    if (!group.expanded && isPlainPress(event)) group.setOpen(true);
  };
  return (
    <GroupRowContext.Provider value={{ placeId, setPlaceId, onPlaceClick }}>
      <div
        {...props}
        data-slot={slotOf("nav-list-group-row")}
        className={clsx(partClass("nav-list-group-row"), className)}
      />
    </GroupRowContext.Provider>
  );
}

/**
 * Opens and closes its `NavListGroup`. With children it is the whole text of the
 * `NavListHeading` it sits in; without, an icon button at the end of a `NavListGroupRow`, named
 * after the row's link unless given `aria-label`.
 */
function NavListGroupToggle({
  className,
  children,
  onClick,
  ...props
}: Omit<React.ComponentProps<"button">, "type">) {
  const group = useGroup("NavListGroupToggle");
  const row = React.useContext(GroupRowContext);
  const named =
    props["aria-label"] !== undefined || props["aria-labelledby"] !== undefined;
  const icon = children === undefined || children === null;
  // Drawn open by the stylesheet rather than by `expanded`, so a group the
  // reader has not touched is right in its first frame.
  const marker = (
    <ChevronDownIcon
      aria-hidden
      data-slot={slotOf("nav-list-group-chevron")}
      className={partClass("nav-list-group-chevron")}
    />
  );
  return (
    <button
      {...props}
      type="button"
      data-slot={slotOf("nav-list-group-toggle")}
      data-icon-only={icon ? "" : undefined}
      aria-expanded={group.expanded}
      aria-controls={group.contentId}
      aria-labelledby={named ? props["aria-labelledby"] : row?.placeId}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) group.setOpen(!group.expanded);
      }}
      className={clsx(partClass("nav-list-group-toggle"), className)}
    >
      {!icon && (
        <span
          data-slot={slotOf("nav-list-group-toggle-text")}
          className={partClass("nav-list-group-toggle-text")}
        >
          {children}
        </span>
      )}
      {icon ? (
        marker
      ) : (
        <span
          data-slot={slotOf("nav-list-group-toggle-box")}
          className={partClass("nav-list-group-toggle-box")}
        >
          {marker}
        </span>
      )}
    </button>
  );
}

/** A `NavListGroup`'s places, kept in the page while closed. */
function NavListGroupContent({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const group = useGroup("NavListGroupContent");
  return (
    <div
      {...props}
      ref={group.setContent}
      id={group.contentId}
      hidden={group.state === "closed"}
      data-slot={slotOf("nav-list-group-content")}
      className={clsx(partClass("nav-list-group-content"), className)}
    />
  );
}

export {
  NavList,
  NavListCount,
  NavListGroup,
  NavListGroupContent,
  NavListGroupRow,
  NavListGroupToggle,
  NavListHeading,
  NavListItem,
  NavListLink,
  type NavListVariant,
};
