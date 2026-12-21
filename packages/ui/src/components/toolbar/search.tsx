import { ArrowLeftIcon, SearchIcon, XIcon } from "lucide-react";
import * as React from "react";
import { documentOf, isElement, isNode } from "../../lib/other-window.ts";
import { cn } from "../../lib/utils.ts";
import { BUTTON_IN_FIELD, Button } from "../button.tsx";
import { Input } from "../input.tsx";
import { CommandTooltip, Roving } from "./command.tsx";
import { iconSize } from "./look.ts";
import {
  OUT_OF_FLOW,
  outerHeight,
  outerWidth,
  ToolbarItemContext,
  type ToolbarPriority,
  useToolbarUnit,
} from "./store.ts";

const noSubscribe = () => () => {};

const FIELD = 'input, textarea, [contenteditable="true"]';

/**
 * The clear button in an `xs` field: as tall as the field's inside, which an
 * `icon-xs` button, as tall as the field, would overflow. On touch the field
 * is a field's own height, and the button an `xs` one inside it, as in any
 * field (`BUTTON_IN_FIELD`): written again under touch here, where this
 * size, in the button's classes, would win over it.
 */
const IN_XS_FIELD =
  "size-[calc(var(--spacing-control-xs)-2px)] touch:size-control-xs";

/**
 * What the field's own buttons take beside them under a finger: Button's
 * hit room, its margins there, which a `minWidth` and a `maxWidth` written
 * for a mouse leave out. A button laid over the field, as the clear button
 * is, takes none.
 */
function hitRoom(field: HTMLElement | null): number {
  if (!field) return 0;
  let room = 0;
  for (const button of field.querySelectorAll("button")) {
    const style = getComputedStyle(button);
    if (style.position === "absolute" || style.display === "none") continue;
    room +=
      (Number.parseFloat(style.marginLeft) || 0) +
      (Number.parseFloat(style.marginRight) || 0);
  }
  return Math.ceil(room);
}

// By tag, not `instanceof`: a field in another window is of that window's realm.
function selectText(field: HTMLElement | null | undefined) {
  if (
    isElement(field) &&
    (field.tagName === "INPUT" || field.tagName === "TEXTAREA")
  )
    (field as HTMLInputElement).select();
}

/** What a `ToolbarSearch`'s `ref` reaches. */
export interface ToolbarSearchHandle {
  /**
   * Focuses the field and selects its text, opening it first when it has given way to its icon:
   * a view's Ctrl+F, when its search stands in a bar it does not own.
   */
  focus(): void;
}

export interface ToolbarSearchProps {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Enter in the field. */
  onSubmit?: (value: string) => void;
  placeholder?: string;
  /** The field's name, and its icon's. */
  label?: string;
  /**
   * The narrowest the field gets before it gives way to the icon, with a
   * mouse. Under a finger, buttons in the field add their hit room to it and
   * to `maxWidth`.
   */
  minWidth?: number;
  /** The widest the field gets. */
  maxWidth?: number;
  /** `never` keeps the field however narrow the bar gets. */
  collapse?: "icon" | "never";
  /** A button in the field that empties it. */
  clearable?: boolean;
  priority?: ToolbarPriority;
  className?: string;
  /**
   * A field of the caller's own (a `QueryBox`) in place of the plain one.
   * Pass `value` too, so the search knows whether it is empty. It takes the
   * bar's size itself, which `useToolbar()` reads.
   */
  children?: React.ReactNode;
  ref?: React.Ref<ToolbarSearchHandle>;
}

/**
 * A search field in a toolbar, at the bar's `size` (on touch, a field's own
 * height, for its larger text). Short of room it narrows to `minWidth`, then,
 * while empty, gives way to its icon; pressing the icon opens the field
 * again at `minWidth`, moving other parts into the ⋯ menu, and only when
 * nothing else could make room does it take the whole bar, with a button
 * back. A field with a query never turns into its icon. The field is one
 * element throughout, so the caret and an IME composition survive every
 * change, and it is a Tab stop of its own: the arrow keys move its caret.
 */
export function ToolbarSearch({
  value,
  defaultValue,
  onValueChange,
  onSubmit,
  placeholder,
  label = "Search",
  minWidth = 160,
  maxWidth = 280,
  collapse = "icon",
  clearable = true,
  priority,
  className,
  children,
  ref,
}: ToolbarSearchProps) {
  const [own, setOwn] = React.useState(defaultValue ?? "");
  const text = value ?? own;
  const empty = text === "";
  const [pinned, setPinned] = React.useState(false);
  const probe = React.useRef<HTMLElement | null>(null);
  const field = React.useRef<HTMLDivElement>(null);
  const icon = React.useRef<HTMLButtonElement>(null);
  /** The icon, kept once it has gone, so as to learn that it held the focus. */
  const lastIcon = React.useRef<HTMLButtonElement | null>(null);
  const focusField = React.useRef(false);
  /** The field's text is selected as it takes the focus. */
  const selectField = React.useRef(false);
  const focusIcon = React.useRef(false);
  /** The clear button had the focus, and goes when the field empties. */
  const clearFocused = React.useRef(false);
  /** The field's buttons' hit room as last read, which widens it under a finger. */
  const [room, setRoom] = React.useState(0);
  const unit = useToolbarUnit({
    meta: {
      priority: priority ?? "pin",
      overflowable: false,
      pinned,
      active: !empty,
    },
    measure: (_view, el) => ({
      width: minWidth + roomNow(),
      iconWidth:
        collapse === "icon" && empty && !pinned && probe.current
          ? outerWidth(probe.current)
          : undefined,
      // The field's, out of sight while the icon stands in for it.
      height: Math.max(
        outerHeight(el),
        field.current ? outerHeight(field.current) : 0,
      ),
    }),
  });
  const store = unit.internal?.store;
  const roomNow = () => (store?.coarse ? hitRoom(field.current) : 0);
  const size = unit.internal?.size ?? "default";
  const takeover = React.useSyncExternalStore(
    store?.subscribe ?? noSubscribe,
    () => store?.result.takeover ?? false,
    () => false,
  );
  const coarse = React.useSyncExternalStore(
    store?.subscribe ?? noSubscribe,
    () => store?.coarse ?? false,
    () => false,
  );
  const holding = takeover && pinned;
  const iconView = unit.view === "icon" && !pinned;

  const set = (next: string) => {
    if (value === undefined) setOwn(next);
    onValueChange?.(next);
  };

  React.useLayoutEffect(() => {
    // The field's own document: another window's, for a bar there.
    const owner = documentOf(field.current);
    if (empty && clearFocused.current) {
      clearFocused.current = false;
      if (owner.activeElement === owner.body) focusField.current = true;
    }
    if (focusField.current && !iconView) {
      focusField.current = false;
      const target = field.current?.querySelector<HTMLElement>(FIELD);
      target?.focus({ preventScroll: true });
      if (selectField.current) {
        selectField.current = false;
        selectText(target);
      }
    }
    if (focusIcon.current && iconView) {
      focusIcon.current = false;
      icon.current?.focus({ preventScroll: true });
    }
    // As the bar narrows or widens, the empty field and its icon take each
    // other's place, and the one coming takes the focus the other held: the
    // icon before the field, made inert, lets go of it.
    const active = owner.activeElement;
    if (iconView) {
      if (active && field.current?.contains(active)) {
        icon.current?.focus({ preventScroll: true });
      }
    } else if (active === null || active === owner.body) {
      const was = lastIcon.current;
      if (was && !was.isConnected && store?.lastFocused === was) {
        field.current
          ?.querySelector<HTMLElement>(FIELD)
          ?.focus({ preventScroll: true });
      }
    }
    if (icon.current) lastIcon.current = icon.current;
  });

  // Read after every render; subscribing to `coarse` renders one as the
  // pointer changes.
  React.useLayoutEffect(() => {
    const next = coarse ? roomNow() : 0;
    if (next !== room) setRoom(next);
  });

  const open = () => {
    focusField.current = true;
    setPinned(true);
  };

  React.useImperativeHandle(ref, () => ({
    focus() {
      if (iconView) {
        // The field opens, and the effect focuses it.
        selectField.current = true;
        open();
        return;
      }
      const target = field.current?.querySelector<HTMLElement>(FIELD);
      target?.focus({ preventScroll: true });
      selectText(target);
    },
  }));
  // An empty field goes back to its icon, which takes the focus; one with a
  // query stays, and keeps it.
  const close = () => {
    if (empty) focusIcon.current = true;
    else focusField.current = true;
    setPinned(false);
    store?.releaseTakeover();
  };

  const probeRef = React.useCallback(
    (el: HTMLElement | null) => {
      probe.current = el;
      if (!el || !store) return;
      store.observe(el);
      return () => store.unobserve(el);
    },
    [store],
  );

  const input = children ?? (
    <>
      {/* On the field's well, whose lit middle sits below the box's. */}
      <SearchIcon
        aria-hidden
        data-slot="toolbar-search-glass"
        className={cn(
          "pointer-events-none absolute start-2.5 top-sunken-centre size-4 -translate-y-1/2 text-muted-foreground",
          // As small as an `xs` command's icon; on touch, in a field's own
          // height, a field's own.
          size === "xs" && "start-2 size-3 touch:start-2.5 touch:size-4",
        )}
      />
      <Input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={text}
        onChange={(event) => set(event.target.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.keyCode === 229) return;
          if (event.key === "Enter") onSubmit?.(text);
          if (event.key === "Escape" && (pinned || holding)) {
            event.preventDefault();
            if (empty || holding) close();
          }
        }}
        // What is typed is in ink on a bar that rests its commands in quiet
        // ink (a dialog's title bar, a block's header). The browser's own
        // clear button, which would sit beside this one, Input hides.
        className={cn(
          "ps-8 text-foreground",
          // The bar's size, as its commands are; touch keeps a field's own,
          // written here as a size of the caller's wins over Input's under
          // any pointer.
          size === "sm" && "h-control-sm touch:h-field-touch",
          // A field's 16px below `md` would overfill an `xs` box, and only a
          // finger needs it: with a mouse, the field's text at every width.
          size === "xs" &&
            "h-control-xs ps-6 text-ui touch:h-field-touch touch:ps-8 touch:text-base",
          clearable && !empty && (size === "xs" ? "pe-6 touch:pe-8" : "pe-8"),
        )}
      />
      {clearable && !empty && (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          data-slot="toolbar-search-clear"
          aria-label="Clear"
          // The button fills the well's inside, so only its icon moves down
          // to the well's lit middle; moved whole, it would sit on the foot.
          className={cn(
            "absolute end-1 top-1/2 -translate-y-1/2 [&_svg]:translate-y-(--sunken-centre)",
            BUTTON_IN_FIELD,
            size === "xs" && IN_XS_FIELD,
          )}
          onFocus={() => {
            clearFocused.current = true;
          }}
          onBlur={() => {
            clearFocused.current = false;
          }}
          onClick={() => {
            set("");
            field.current
              ?.querySelector<HTMLElement>(FIELD)
              ?.focus({ preventScroll: true });
          }}
        >
          <XIcon />
        </Button>
      )}
    </>
  );

  return (
    <ToolbarItemContext.Provider value={unit.item}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: it hears the focus leave the field and its buttons, and acts on nothing itself */}
      <div
        ref={unit.ref}
        data-slot="toolbar-search"
        data-collapsed={iconView ? "" : undefined}
        className={cn("relative flex min-w-0 items-center gap-1", className)}
        style={
          iconView || !unit.registered
            ? undefined
            : holding
              ? { flex: "1 1 auto" }
              : {
                  flex: `0 1 ${maxWidth + room}px`,
                  minWidth: minWidth + room,
                  maxWidth: maxWidth + room,
                }
        }
        onBlur={(event) => {
          const to = event.relatedTarget;
          if (isNode(to) && event.currentTarget.contains(to)) return;
          // A menu or popover a part of the field opened stands outside it,
          // and takes the focus: the field keeps its room until it closes.
          if (event.currentTarget.querySelector('[aria-expanded="true"]'))
            return;
          // Left empty, it gives its room back; with a query it keeps it.
          if (pinned && empty) {
            setPinned(false);
            store?.releaseTakeover();
          }
        }}
      >
        {holding && (
          <Roving>
            <CommandTooltip enabled text="Back">
              <Button
                variant="ghost"
                size={iconSize(size)}
                aria-label="Back"
                onClick={close}
              >
                <ArrowLeftIcon />
              </Button>
            </CommandTooltip>
          </Roving>
        )}
        {iconView && (
          <Roving>
            <CommandTooltip enabled text={label}>
              <Button
                ref={icon}
                variant="ghost"
                size={iconSize(size)}
                aria-label={label}
                data-slot="toolbar-search-icon"
                onClick={open}
              >
                <SearchIcon />
              </Button>
            </CommandTooltip>
          </Roving>
        )}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: it keeps the field's caret keys from the toolbar, and acts on nothing itself */}
        <div
          ref={field}
          data-slot="toolbar-search-field"
          inert={iconView || undefined}
          className={cn(
            "relative flex min-w-0 flex-1 items-center",
            iconView && OUT_OF_FLOW,
          )}
          // The caret's keys, not the toolbar's.
          onKeyDown={(event) => {
            if (
              event.key === "ArrowLeft" ||
              event.key === "ArrowRight" ||
              event.key === "Home" ||
              event.key === "End"
            ) {
              event.stopPropagation();
            }
          }}
        >
          {input}
        </div>
        {unit.registered && collapse === "icon" && (
          <span
            aria-hidden
            inert
            data-slot="toolbar-search-probe"
            className={OUT_OF_FLOW}
          >
            <Button
              ref={probeRef}
              variant="ghost"
              size={iconSize(size)}
              tabIndex={-1}
            >
              <SearchIcon />
            </Button>
          </span>
        )}
      </div>
    </ToolbarItemContext.Provider>
  );
}
