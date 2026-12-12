import { XIcon } from "lucide-react";
import { Slot } from "radix-ui";
import * as React from "react";
import { releaseHold } from "../hooks/scroll-insets.ts";
import { VIEWPORT_CHROME_EVENT } from "../hooks/viewport-chrome.ts";
import { noteOpener, returnFocusFrom } from "../lib/focus-return.ts";
import { isPlainClick } from "../lib/link.ts";
import { inToastRegion } from "../lib/toast-region.ts";
import { cn, mergeRefs } from "../lib/utils.ts";
import { Button } from "./button.tsx";
import { CommandTooltip } from "./toolbar/command.tsx";

/** Shut; open; shut but still fading out, held where it stood. */
type Phase = "closed" | "open" | "closing";

/** A box that can be held still: its frame (`display: contents` until held), a spacer before the box and one after. */
type Parts = {
  frame: HTMLElement;
  before: HTMLElement;
  box: HTMLElement;
  after: HTMLElement;
};

type PartRefs = {
  [K in keyof Parts]: React.RefObject<HTMLDivElement | null>;
};

function useParts(): PartRefs {
  const [refs] = React.useState<PartRefs>(() => ({
    frame: React.createRef(),
    before: React.createRef(),
    box: React.createRef(),
    after: React.createRef(),
  }));
  return refs;
}

function partsOf(refs: PartRefs): Parts | null {
  const [frame, before, box, after] = [
    refs.frame.current,
    refs.before.current,
    refs.box.current,
    refs.after.current,
  ];
  if (!frame || !before || !box || !after) return null;
  return { frame, before, box, after };
}

const pixels = (value: string) => Number.parseFloat(value) || 0;

/**
 * Holds `box` where it stands, whatever the window does next: its frame
 * becomes a fixed box as tall as the window that clips it, scrolled to `y`,
 * with a spacer before the box as tall as the box's top on the page and one
 * after it as long as the rest of the document, so the frame can scroll as
 * far as the window could.
 *
 * Both choices were measured in Chromium, Firefox and WebKit (UI-502), with
 * a sticky bar inside the box. Fixed in place alone, without a frame that
 * scrolls, Firefox stopped sticking the bar and it scrolled away with the
 * box. A scrolling frame with padding in place of the spacer moved the bar
 * down by the padding in all three, as they measure a sticky part from the
 * scroller's content edge; a spacer is content, and all three hold the bar
 * where it was.
 */
function hold({ frame, before, box, after }: Parts, y: number, z: number) {
  // A page loaded open has the server's stand-in for this on
  // (`data-hold="pending"`), which takes the box out of the flow: measured
  // there, it would be the window's width at the window's top.
  frame.style.display = "contents";
  const rect = box.getBoundingClientRect();
  const style = getComputedStyle(box);
  const scrolled = window.scrollY;
  const end = document.documentElement.scrollHeight;
  const left = pixels(style.marginLeft);
  box.style.minHeight = `${rect.height}px`;
  before.hidden = false;
  before.style.height = `${rect.top + scrolled - pixels(style.marginTop)}px`;
  after.hidden = false;
  after.style.height = `${Math.max(0, end - (rect.bottom + scrolled + pixels(style.marginBottom)))}px`;
  Object.assign(frame.style, {
    display: "block",
    position: "fixed",
    top: "0px",
    bottom: "0px",
    left: `${rect.left - left}px`,
    right: "auto",
    width: `${rect.width + left + pixels(style.marginRight)}px`,
    overflow: "hidden",
    zIndex: String(z),
  });
  frame.scrollTop = y;
}

/** Puts back what `hold` held: the box in the document's flow again. */
function release({ frame, before, box, after }: Parts) {
  frame.removeAttribute("style");
  box.style.removeProperty("min-height");
  before.hidden = true;
  before.style.removeProperty("height");
  after.hidden = true;
  after.style.removeProperty("height");
}

/**
 * Sets by hand what `ModalPageBehind` renders while the page is open. Under
 * StrictMode the opening runs again after its cleanup with no render between,
 * and the closing runs before React updates a `ModalPageBehind` placed after
 * the content, while the opener in it has to take the focus back at once.
 */
function cover(frame: HTMLElement, covered: boolean) {
  frame.inert = covered;
  if (covered) frame.dataset.state = "covered";
  else delete frame.dataset.state;
}

/**
 * Has the page reach the window's foot: as tall as the window, less what
 * stands above it on the page and what comes after it. Measured with the
 * page stretched past the window first: in an app held at least the window's
 * height (`min-h-dvh`), what fills that height would count as coming after.
 */
function reachFoot(layer: HTMLElement) {
  layer.style.setProperty("--modal-page-min-height", "200dvh");
  const rect = layer.getBoundingClientRect();
  const scrolled = window.scrollY;
  const after =
    document.documentElement.scrollHeight - (rect.bottom + scrolled);
  const taken = Math.max(0, rect.top + scrolled + after);
  layer.style.setProperty(
    "--modal-page-min-height",
    `calc(100dvh - ${taken}px)`,
  );
}

/** Whether `handler` prevented a cancellable `type` event dispatched on `target`. */
function prevented(
  target: HTMLElement,
  type: string,
  handler: ((event: Event) => void) | undefined,
): boolean {
  if (handler === undefined) return false;
  const event = new Event(type, { cancelable: true });
  target.addEventListener(type, handler, { once: true });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

// A box that takes typing, where the first Escape is the field's. On any
// other input (a checkbox, a radio, a slider, a colour, a file picker, a
// button) Escape closes the page at once, as it does on a button.
const UNTYPED = new Set([
  "checkbox",
  "radio",
  "range",
  "color",
  "file",
  "button",
  "submit",
  "reset",
  "image",
]);

function takesTyping(el: Element): boolean {
  if (el.localName === "textarea") return true;
  if (el.localName === "input")
    return !UNTYPED.has((el as HTMLInputElement).type);
  return (
    el.closest("[contenteditable]:not([contenteditable='false'])") !== null
  );
}

type ModalPageContextValue = {
  phase: Phase;
  setOpen: (open: boolean) => void;
  /** From the closing fade to shut. */
  finish: () => void;
  behind: PartRefs;
  titleId: string;
  closeHref: string | undefined;
  /** Set as the whole ModalPage unmounts, rather than closes. */
  unmounting: React.RefObject<boolean>;
  /** Open from its first render, and not held yet: the server's stand-in is on. */
  pending: boolean;
  held: () => void;
};

const ModalPageContext = React.createContext<ModalPageContextValue | null>(
  null,
);

function useModalPage(): ModalPageContextValue | null {
  return React.useContext(ModalPageContext);
}

function useRequiredModalPage(part: string): ModalPageContextValue {
  const page = useModalPage();
  if (page === null) throw new Error(`${part} must be inside a ModalPage`);
  return page;
}

/**
 * A page shown modally over the app, which still scrolls with the window:
 * what is behind it (`ModalPageBehind`) is held still, dimmed and inert, the
 * page itself (`ModalPageContent`) laid out in the document under the
 * header, so `useScrollInsets`, `revealBlock`, `holdRevealed`,
 * `landAtBottom` and `StickyTitle` work in it as on any page. Renders no
 * element of its own.
 */
function ModalPage({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  closeHref,
  children,
}: {
  open?: boolean;
  defaultOpen?: boolean;
  /** Called as Escape, the scrim or a close control closes it, with `false`. */
  onOpenChange?: (open: boolean) => void;
  /**
   * Where closing goes. Given, the corner X and every `ModalPageCloseButton`
   * is a link there: a plain click closes through `onOpenChange`, and a
   * middle or modified click or the context menu are the browser's.
   */
  closeHref?: string;
  children?: React.ReactNode;
}) {
  const [own, setOwn] = React.useState(defaultOpen);
  const open = openProp ?? own;
  const [phase, setPhase] = React.useState<Phase>(open ? "open" : "closed");
  if (open && phase !== "open") setPhase("open");
  else if (!open && phase === "open") setPhase("closing");

  const latest = React.useRef({ controlled: false, onOpenChange });
  latest.current = { controlled: openProp !== undefined, onOpenChange };
  const setOpen = React.useCallback((next: boolean) => {
    if (!latest.current.controlled) setOwn(next);
    latest.current.onOpenChange?.(next);
  }, []);
  const finish = React.useCallback(
    () => setPhase((now) => (now === "closing" ? "closed" : now)),
    [],
  );

  // Open from the first render (a page loaded at an item's address), the
  // server's stand-in holds what is behind until the opening has measured
  // it. Only then: on a page opened later it would take what is behind out
  // of the flow as React commits, and the first layout read in any effect
  // would pull the window up the shorter document before the opening had
  // read where the reader was.
  const [pending, setPending] = React.useState(open);
  const held = React.useCallback(() => setPending(false), []);

  // Its layout effects clean up before any of its parts' as it unmounts.
  const unmounting = React.useRef(false);
  React.useLayoutEffect(() => {
    unmounting.current = false;
    return () => {
      unmounting.current = true;
    };
  }, []);

  const behind = useParts();
  const titleId = React.useId();
  const value = React.useMemo(
    () => ({
      phase,
      setOpen,
      finish,
      behind,
      titleId,
      closeHref,
      unmounting,
      pending,
      held,
    }),
    [phase, setOpen, finish, behind, titleId, closeHref, pending, held],
  );
  return (
    <ModalPageContext.Provider value={value}>
      {children}
    </ModalPageContext.Provider>
  );
}

/**
 * What goes behind the page while it is open: everything under the header
 * other than the page (a sidebar, the collection, a footer). `className` and
 * the other props go to the box inside, laid out as a `div` of the app's
 * own would be; around it is a frame of no box of its own, which holds the
 * box still, inert and under the scrim while the page is open
 * (`data-state="covered"`). The header, the `Toaster` and anything else that
 * stays usable go outside it.
 */
function ModalPageBehind({ ref, ...props }: React.ComponentProps<"div">) {
  const page = useRequiredModalPage("ModalPageBehind");
  const covered = page.phase === "open";
  const box = React.useMemo(
    () => mergeRefs(page.behind.box, ref),
    [page.behind.box, ref],
  );
  return (
    // On the server, and in the first frame of a page loaded open, nothing
    // has been measured: the frame stands fixed where it is, out of the
    // flow, its sides at the window's, and the page follows the header.
    <div
      ref={page.behind.frame}
      data-slot="modal-page-behind"
      data-state={covered ? "covered" : undefined}
      data-hold={covered && page.pending ? "pending" : undefined}
      inert={covered}
      className="contents data-[hold=pending]:fixed data-[hold=pending]:inset-x-0 data-[hold=pending]:top-auto data-[hold=pending]:z-0 data-[hold=pending]:block"
    >
      <div ref={page.behind.before} hidden />
      <div ref={box} {...props} />
      <div ref={page.behind.after} hidden />
    </div>
  );
}

type ContentHandlers = {
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
  onScrimClick?: (event: React.MouseEvent<HTMLDivElement>) => void;
};

/**
 * The page's column and the page in it, found from the spacer before the
 * column: React hands an element's ref over only once the layout effects
 * before it in the tree have run, and the opening runs before the page's.
 */
function pageAfter(
  before: HTMLElement,
): { layer: Parts; panel: HTMLElement } | null {
  const frame = before.parentElement;
  const box = before.nextElementSibling as HTMLElement | null;
  const after = box?.nextElementSibling as HTMLElement | null | undefined;
  const panel = box?.firstElementChild as HTMLElement | null | undefined;
  if (!frame || !box || !after || !panel) return null;
  return { layer: { frame, before, box, after }, panel };
}

/**
 * Opens and closes the page around the window: a layout effect, run before
 * any of the page's own and before the first frame, and its cleanup as it
 * closes. Placed before the page in the tree for that: a page that lands
 * its reader somewhere as it mounts (`revealBlock`, `landAtBottom`) scrolls
 * a window already handed to it, and the position read here is still the
 * collection's.
 */
function Opener({
  page,
  spacer,
  handlers,
}: {
  page: ModalPageContextValue;
  spacer: React.RefObject<HTMLDivElement | null>;
  handlers: React.RefObject<ContentHandlers>;
}) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once per opening; the page's parts are stable refs
  React.useLayoutEffect(() => {
    const behind = partsOf(page.behind);
    const found = spacer.current === null ? null : pageAfter(spacer.current);
    if (behind === null || found === null) return;
    const { layer, panel } = found;
    // Before anything moves the focus, or a layout read lets the browser
    // drop it from the page that has just gone inert.
    noteOpener(panel);
    // Opened again while it faded out.
    release(layer);
    // In flow for the window's position to be read, on a page loaded open.
    behind.frame.style.display = "contents";

    const root = document.documentElement;
    const y = window.scrollY;
    // The page may be shorter than the window: the room the scroll bar took
    // stays, or the header and what is behind would shift sideways by it.
    // Whether there was one is asked of the document without the page,
    // which this commit has already put in it.
    const gutter = root.style.getPropertyValue("scrollbar-gutter");
    const keepGutter =
      root.scrollHeight - layer.box.offsetHeight > root.clientHeight;
    if (keepGutter) root.style.setProperty("scrollbar-gutter", "stable");
    // The window is the page's from now: a hold the collection left would
    // put it back on its own target the next time the collection resized.
    releaseHold();
    hold(behind, y, 0);
    cover(behind.frame, true);
    page.held();
    window.scrollTo({ top: 0, behavior: "instant" });
    reachFoot(layer.box);
    if (
      !prevented(
        panel,
        "modalPage.openAutoFocus",
        handlers.current.onOpenAutoFocus,
      )
    )
      panel.focus({ preventScroll: true });
    window.dispatchEvent(new Event(VIEWPORT_CHROME_EVENT));

    // A new width moves everything behind, and so does a scroll bar coming
    // or going as the page grows past the window: held again from where it
    // is laid out now, with the window where the reader has it.
    let width = root.clientWidth;
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            if (root.clientWidth === width) return;
            width = root.clientWidth;
            const scrolled = window.scrollY;
            release(behind);
            hold(behind, y, 0);
            reachFoot(layer.box);
            if (window.scrollY !== scrolled)
              window.scrollTo({ top: scrolled, behavior: "instant" });
            window.dispatchEvent(new Event(VIEWPORT_CHROME_EVENT));
          });
    observer?.observe(root);

    const restoreGutter = () => {
      if (gutter === "") root.style.removeProperty("scrollbar-gutter");
      else root.style.setProperty("scrollbar-gutter", gutter);
    };
    return () => {
      observer?.disconnect();
      if (page.unmounting.current) {
        // Gone with the whole app or route: the next page's window.
        release(behind);
        if (keepGutter) restoreGutter();
        return;
      }
      // The page fades out held where it stands, while the window goes back
      // at once to where the reader left what is behind it, which is drawn
      // there as it was held.
      hold(layer, window.scrollY, 38);
      release(behind);
      cover(behind.frame, false);
      if (keepGutter) restoreGutter();
      releaseHold();
      window.scrollTo({ top: y, behavior: "instant" });
      if (
        !prevented(
          panel,
          "modalPage.closeAutoFocus",
          handlers.current.onCloseAutoFocus,
        )
      )
        returnFocusFrom(panel);
    };
  }, []);
  return null;
}

/**
 * The page shown over the app, and the scrim under it: rendered while it is
 * open and as it fades out, in the document's flow after
 * `ModalPageBehind`, in the same box (the one the header sticks in), never
 * inside it and never portalled. `className` and the other props go to the
 * page itself, the `role="dialog"` box, which is `max-w-5xl` unless
 * `className` says otherwise.
 *
 * Escape closes it unless something in it used the key first (a menu, an
 * editor, a field clearing itself); in a field that takes typing, the first
 * Escape takes the focus out to the page and the second closes it. A click
 * on the scrim closes it too.
 */
function ModalPageContent({
  className,
  children,
  showCloseButton = true,
  onOpenAutoFocus,
  onCloseAutoFocus,
  onEscapeKeyDown,
  onScrimClick,
  ref,
  ...props
}: React.ComponentProps<"div"> & {
  /** The X in the page's top right corner, which scrolls away with the top. */
  showCloseButton?: boolean;
  /** As it opens, the focus goes to the page; prevent it to place the focus yourself. */
  onOpenAutoFocus?: (event: Event) => void;
  /** As it closes, the focus goes back to what opened it; prevent it to place the focus yourself. */
  onCloseAutoFocus?: (event: Event) => void;
  /** An Escape about to close it; prevent it to stay open. */
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
  /** A click on the scrim about to close it; prevent it to stay open. */
  onScrimClick?: (event: React.MouseEvent<HTMLDivElement>) => void;
}) {
  const page = useRequiredModalPage("ModalPageContent");
  const { phase, setOpen, finish, titleId } = page;
  const own = useParts();
  const surface = React.useRef<HTMLDivElement>(null);
  const panelRef = React.useMemo(() => mergeRefs(surface, ref), [ref]);
  const handlers = React.useRef<ContentHandlers>({});
  handlers.current = {
    onOpenAutoFocus,
    onCloseAutoFocus,
    onEscapeKeyDown,
    onScrimClick,
  };

  React.useLayoutEffect(() => {
    if (phase !== "closing") return;
    // What was behind counts again, and the fading page no longer does.
    window.dispatchEvent(new Event(VIEWPORT_CHROME_EVENT));
    const layer = own.box.current;
    const name = layer === null ? "" : getComputedStyle(layer).animationName;
    if (name === "" || name === "none") finish();
  }, [phase, own, finish]);

  React.useEffect(() => {
    const panel = surface.current;
    if (phase !== "open" || panel === null) return;
    const owner = panel.ownerDocument;
    // Bubbling, so a field, an editor or a menu inside has the key first,
    // and says so by preventing it.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // Picking a character in an input method.
      if (event.isComposing || event.keyCode === 229) return;
      const [first] = event.composedPath();
      const target = first instanceof Element ? first : null;
      if (target !== null && takesTyping(target)) {
        // Out of the field first, the draft kept; the next one closes. A
        // field outside, the header's search, keeps the key.
        if (panel.contains(target)) panel.focus({ preventScroll: true });
        return;
      }
      if (inToastRegion(target)) {
        panel.focus({ preventScroll: true });
        return;
      }
      handlers.current.onEscapeKeyDown?.(event);
      if (!event.defaultPrevented) setOpen(false);
    };
    owner.addEventListener("keydown", onKeyDown);
    return () => owner.removeEventListener("keydown", onKeyDown);
  }, [phase, setOpen]);

  if (phase === "closed") return null;
  const state = phase === "open" ? "open" : "closed";
  return (
    <>
      {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: a pointer's way out; Escape is the keyboard's, and a dialog's scrim carries no role either */}
      <div
        data-slot="modal-page-scrim"
        data-state={state}
        className="fixed inset-0 z-38 bg-scrim duration-(--duration-overlay) supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:pointer-events-none data-closed:animate-out data-closed:fade-out-0 data-closed:fill-mode-forwards raymond:backdrop-blur-none"
        onClick={(event) => {
          // A right click, or a control-click, which opens the context menu
          // on macOS, leaves it open, as a dialog's scrim does.
          if (phase !== "open" || event.button !== 0 || event.ctrlKey) return;
          handlers.current.onScrimClick?.(event);
          if (!event.defaultPrevented) setOpen(false);
        }}
      />
      <div ref={own.frame} className="contents">
        <div ref={own.before} hidden />
        {phase === "open" && (
          <Opener page={page} spacer={own.before} handlers={handlers} />
        )}
        {/* The column the page stands in, the scrim showing either side of it
            and above it from `md` up: it passes the pointer through to the
            scrim. It reaches the window's foot, as the page does, so a short
            page ends there rather than halfway down. */}
        <div
          ref={own.box}
          data-slot="modal-page"
          data-state={state}
          inert={phase === "closing"}
          className="pointer-events-none relative z-38 flex min-h-[var(--modal-page-min-height,calc(100dvh-var(--viewport-top,0px)))] flex-col transition-none duration-(--duration-overlay) data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 data-closed:fill-mode-forwards md:px-8 md:pt-6 md:touch:px-touch"
          onAnimationEnd={(event) => {
            // Unmounted still held: let go of first, it would stand in the
            // flow, faded out, for the frame before React removes it.
            if (event.target === event.currentTarget && phase === "closing")
              finish();
          }}
        >
          {/* No aria-modal: the header stays in reach, and VoiceOver hides
              everything outside a modal dialog. What is behind is inert.
              Under raymond the raised edge is drawn over the page, on a
              layer of its own above the sticky title and the X: drawn on
              the page itself, it was covered by whatever paints its own
              ground inside, the sticky title and a composer at its foot. */}
          <div
            ref={panelRef}
            role="dialog"
            aria-labelledby={titleId}
            tabIndex={-1}
            data-slot="modal-page-content"
            className={cn(
              "pointer-events-auto relative mx-auto w-full max-w-5xl flex-1 bg-background text-foreground outline-none focus-visible:focus-ring-inset md:rounded-t-surface md:shadow-overlay md:ring-1 md:ring-border raymond:ring-0 raymond:md:shadow-none raymond:md:after:pointer-events-none raymond:md:after:absolute raymond:md:after:inset-0 raymond:md:after:z-32 raymond:md:after:shadow-overlay raymond:md:after:content-['']",
              className,
            )}
            {...props}
          >
            {showCloseButton && (
              // In the page's first row, the title's, at its right end, and
              // scrolling away with it; on touch far enough in for its hit
              // area to end at the page's edge, as a dialog's X.
              <ModalPageCloseButton className="absolute top-1.5 right-2 z-31 touch:top-hit-field touch:right-0" />
            )}
            {children}
          </div>
        </div>
        <div ref={own.after} hidden />
      </div>
    </>
  );
}

/**
 * The page's name, which the page is labelled by: an `h2`, or with `asChild`
 * the page's own heading. Outside a `ModalPage` it renders as it is, so one
 * page component serves both in a `ModalPage` and in a pane.
 */
function ModalPageTitle({
  asChild = false,
  ...props
}: React.ComponentProps<"h2"> & {
  /** Render the single child element (the page's own `h1`) as the title. */
  asChild?: boolean;
}) {
  const page = useModalPage();
  const Comp = asChild ? Slot.Root : "h2";
  if (page === null) return <Comp {...props} />;
  return <Comp id={page.titleId} data-slot="modal-page-title" {...props} />;
}

/**
 * Closes the page on a plain click: with `asChild`, any element, the app's
 * own button or a router's link. A plain click nothing has handled closes it
 * through `onOpenChange`, its default prevented, so a plain `a[href]` does
 * not load the page; a click a router's link has handled already is the
 * router's, and a modified or middle click is the browser's.
 */
function ModalPageClose({
  asChild = false,
  onClick,
  ...props
}: React.ComponentProps<"button"> & {
  /** Render the single child element (an `<a>`, a router's link) as the close control. */
  asChild?: boolean;
}) {
  const page = useModalPage();
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      data-slot="modal-page-close"
      type={asChild ? undefined : "button"}
      {...props}
      onClick={(event: React.MouseEvent<HTMLButtonElement>) => {
        onClick?.(event);
        if (page === null || !isPlainClick(event)) return;
        event.preventDefault();
        page.setOpen(false);
      }}
    />
  );
}

/**
 * The X: a bare icon button named Close, its name in its tooltip, drawn as
 * `StickyTitleTop` is under every style; a link to `closeHref` when the
 * `ModalPage` has one. For a `StickyTitle`'s actions, or a page's own title
 * row, once the corner X has scrolled away. Outside a `ModalPage` it renders
 * nothing.
 */
function ModalPageCloseButton(
  props: Omit<
    React.ComponentProps<typeof Button>,
    "children" | "variant" | "size" | "asChild"
  >,
) {
  const page = useModalPage();
  if (page === null) return null;
  const href = page.closeHref;
  return (
    <CommandTooltip enabled text="Close">
      <ModalPageClose asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Close"
          type={href === undefined ? "button" : undefined}
          asChild={href !== undefined}
          {...props}
        >
          {href === undefined ? (
            <XIcon />
          ) : (
            <a href={href}>
              <XIcon />
            </a>
          )}
        </Button>
      </ModalPageClose>
    </CommandTooltip>
  );
}

export {
  ModalPage,
  ModalPageBehind,
  ModalPageClose,
  ModalPageCloseButton,
  ModalPageContent,
  ModalPageTitle,
};
