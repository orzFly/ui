import {
  SegmentedControl,
  SegmentedControlItem,
} from "@orz/ui/components/segmented-control";
import { DelayedSkeletonProvider } from "@orz/ui/components/skeleton";
import { Slider } from "@orz/ui/components/slider";
import { Toggle } from "@orz/ui/components/toggle";
import { useToolbar } from "@orz/ui/components/toolbar";
import { tallScrollerOf } from "@orz/ui/lib/edge-scroll";
import { documentOf } from "@orz/ui/lib/other-window";
import { cn } from "@orz/ui/lib/utils";
import { ChevronsLeftRightIcon, ImageIcon } from "lucide-react";
import {
  type ComponentType,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ContentOpen } from "../attachment/content-commands.tsx";
import { ContentFrame, ContentHeader } from "../attachment/content-frame.tsx";
import { ImageSkeleton } from "../image-skeleton.tsx";
import type { Dimensions } from "../types.ts";
import {
  COMPARE_MODES,
  type CompareMode,
  useCompareMode,
} from "./compare-mode.tsx";

/** One of the two pictures a comparison sets against each other. */
export type CompareSide = {
  /** The side's tag, such as "v2" or "Before". */
  label: string;
  /** An `<img>`, or a block holding an SVG; the comparison sets its width. */
  content: ReactNode;
  /** Natural size in px; null while it is not known. */
  size: Dimensions | null;
  /**
   * The picture is still on its way, `size` being known without it: a skeleton stands in the box
   * its size gives it. Without a `size` there is no box to hold, and this says nothing.
   */
  loading?: boolean;
  /**
   * This side cannot be drawn: a deleted file, an image that 404s. With a `size`, its box keeps
   * the room the picture would have taken.
   */
  failed?: boolean;
};

/** The side tags a comparison falls back to where nothing names them. */
export const DEFAULT_COMPARE_LABELS = { before: "Before", after: "After" };

/** What a comparison is called where nothing names it: in its header, and in the viewer's title. */
export const UNTITLED_COMPARISON = "Comparison";

const NAMES: Record<CompareMode, { long: string; short: string }> = {
  "2up": { long: "Side by side", short: "2-up" },
  swipe: { long: "Swipe", short: "Swipe" },
  onion: { long: "Onion skin", short: "Onion" },
  diff: { long: "Difference", short: "Diff" },
};

/** The viewer's checkerboard, so a transparent pixel reads the same here as there. */
const CHECKER =
  "bg-[repeating-conic-gradient(#d4d4d4_0_25%,#fff_0_50%)] bg-size-[16px_16px] dark:bg-[repeating-conic-gradient(#3a3a3a_0_25%,#2a2a2a_0_50%)]";

/** The width is the comparison's; whatever is inside fills it. */
const FILL =
  "[&>:is(img,svg)]:block [&>:is(img,svg)]:h-auto [&>:is(img,svg)]:w-full [&>:is(img,svg)]:max-w-none";

const TICK: Record<"before" | "after", string> = {
  before: "bg-(--diff-deletion)",
  after: "bg-(--diff-addition)",
};

/** The side's colour along the top of its picture. */
export const STRIP: Record<"before" | "after", string> = {
  before: "before:bg-(--diff-deletion)",
  after: "before:bg-(--diff-addition)",
};

/**
 * The width, in rem, below which a comparison's two sides sit one above the
 * other: on the page, `SideBySide`'s container query; in the viewer, a pair
 * with a drawn side. The query keeps its own literal, since Tailwind reads
 * only literal class names, and a test holds it to this.
 */
export const STACKED_BELOW_REM = 30;

export type MediaCompareProps = {
  before: CompareSide;
  after: CompareSide;
  /** Where two sizes line up in the overlay modes: a screenshot's corner, a diagram's top centre. Default `"start"`. */
  align?: "start" | "center";
  /** What shows through transparency: the viewer's checkerboard, or the page. Default `"checker"`. */
  backdrop?: "checker" | "page";
  /** The marker's icon in the header: what the two are. Default an image's. */
  icon?: ComponentType<{ className?: string }>;
  /**
   * The comparison's name, after the marker: a file name, or the two joined by an arrow, set in
   * monospace. Default "Comparison", as the viewer calls an untitled pair.
   */
  title?: ReactNode;
  /**
   * Whether `title` is set in monospace, as a file name is. `false` for an author's own words.
   * Default `true`.
   */
  mono?: boolean;
  /**
   * The comparison's own commands, after the modes and before ⤢ (a source toggle): toolbar parts
   * themselves, wrapped in nothing, so they go into the header's ⋯ when short of room.
   */
  actions?: ReactNode;
  /** Drawn in place of the comparison, with no mode pressed: a source view, an error. */
  replacement?: ReactNode;
  /** The modes offered, all four by default. With one there is no mode control. */
  modes?: readonly CompareMode[];
  /** The mode, controlled. Default: the nearest `CompareModeProvider`'s, else the comparison's own. */
  mode?: CompareMode;
  /** Where an uncontrolled comparison outside a provider starts. Default `"2up"`. */
  defaultMode?: CompareMode;
  onModeChange?(mode: CompareMode): void;
  /** The side shown alone, controlled; null shows both as the mode draws them. Default: the comparison's own, starting at null. */
  solo?: Which | null;
  /** Called when a label's toggle, or a mode, changes the side shown alone. */
  onSoloChange?(solo: Which | null): void;
  /**
   * Opens both in a viewer, from ⤢ in the header and from each side's picture, which is then a
   * button and its content has to be phrasing content to sit in one; `solo` is the side shown
   * alone, for the viewer to open on it alone, or null.
   */
  onOpen?(solo: Which | null): void;
  className?: string;
};

type Which = "before" | "after";

/**
 * Two versions of a picture, compared side by side, by swipe, by onion skin
 * or by difference. It knows nothing of what the two are: an image and a
 * rendered diagram both come in as `content` with a natural size.
 *
 * Every mode draws both sides at one scale (the wider fills the space, and
 * neither is enlarged past its own size), so a picture that grew still looks
 * bigger, and in the overlay modes a pixel sits on the pixel it replaced.
 * The overlay modes wait until both sides have a size, and a side that
 * failed leaves side by side the only one. A side whose size is known before
 * its picture arrives (`loading`) holds its box from the start, and every
 * mode can be chosen meanwhile; an overlay shows a skeleton until both
 * pictures are there, as one alone would read as a change.
 *
 * Each side's label, once both could overlay, is a toggle: pressed, the
 * comparison shows that side alone in the room the two shared, in any mode;
 * pressed again, or a mode chosen, it shows both as the mode draws them.
 */
export function MediaCompare({
  before,
  after,
  align = "start",
  backdrop = "checker",
  icon: Icon = ImageIcon,
  title,
  mono = true,
  actions,
  replacement,
  modes = COMPARE_MODES,
  mode: controlled,
  defaultMode,
  onModeChange,
  solo: controlledSolo,
  onSoloChange,
  onOpen,
  className,
}: MediaCompareProps) {
  const [chosen, setMode] = useCompareMode({
    mode: controlled,
    defaultMode,
    onModeChange,
  });
  const [ownSolo, setOwnSolo] = useState<Which | null>(null);
  const solo = controlledSolo === undefined ? ownSolo : controlledSolo;
  const overlayable =
    before.size !== null &&
    after.size !== null &&
    !before.failed &&
    !after.failed;
  // Falling back leaves the chosen mode alone: a comparison that cannot
  // overlay must not switch every other one sharing its mode back with it.
  const mode = overlayable && modes.includes(chosen) ? chosen : "2up";
  // As with the mode, a side that cannot be shown alone leaves the solo
  // alone, so a replacement drawn in between gives it back afterwards.
  const soloable = overlayable && replacement === undefined;
  const shown = soloable ? solo : null;
  const choosable = modes.length > 1;
  const head =
    choosable ||
    title !== undefined ||
    actions !== undefined ||
    onOpen !== undefined;

  const frame = useRef<HTMLDivElement>(null);
  // The side the reader was looking at, where it stood on screen and whether
  // a label held the keyboard's focus, until the change has been drawn.
  const held = useRef<{
    which: Which;
    to: Which | null;
    top: number | null;
    focused: boolean;
  } | null>(null);
  const changeSolo = (next: Which | null) => {
    const which = next ?? shown;
    const root = frame.current;
    held.current =
      which === null || root === null
        ? null
        : {
            which,
            to: next,
            top: pictureOf(root, which)?.getBoundingClientRect().top ?? null,
            focused:
              documentOf(root)
                .activeElement?.closest("[data-slot=compare-label]")
                ?.closest("[data-slot=media-compare]") === root,
          };
    if (controlledSolo === undefined) setOwnSolo(next);
    onSoloChange?.(next);
  };
  // Before the paint: the comparison grew or shrank round the side the
  // reader was looking at, which the scroller brings back to where it was;
  // and a label that moved from a pane's top to below the stage was mounted
  // afresh, which would leave the focus on the body.
  useLayoutEffect(() => {
    const was = held.current;
    held.current = null;
    const root = frame.current;
    if (was === null || was.to !== shown || root === null) return;
    const box = pictureOf(root, was.which);
    if (box !== null && was.top !== null) {
      const top = box.getBoundingClientRect().top - was.top;
      if (Math.abs(top) >= 1) scrollerOf(box)?.scrollBy({ top });
    }
    if (was.focused) {
      root
        .querySelector<HTMLElement>(
          `[data-slot=compare-label][data-side=${was.which}]`,
        )
        ?.focus({ preventScroll: true });
    }
  }, [shown]);
  const open = onOpen === undefined ? undefined : () => onOpen(shown);
  const onSolo = soloable ? changeSolo : undefined;

  return (
    <ContentFrame
      ref={frame}
      data-slot="media-compare"
      data-backdrop={backdrop}
      className={cn("@container select-none", className)}
    >
      {head && (
        <ContentHeader
          icon={<Icon />}
          name={title ?? UNTITLED_COMPARISON}
          mono={title !== undefined && mono}
        >
          {choosable && (
            <CompareModes
              mode={replacement === undefined ? mode : null}
              onModeChange={(next) => {
                if (solo !== null) changeSolo(null);
                setMode(next);
              }}
              overlayable={overlayable}
              modes={modes}
            />
          )}
          {actions}
          {open !== undefined && <ContentOpen onOpen={open} />}
        </ContentHeader>
      )}
      {/* One wait, whichever mode draws it. */}
      <DelayedSkeletonProvider>
        {replacement ??
          // Both overlays stand in one place, so going alone from swipe or
          // onion skin and back keeps the split and the fade.
          (shown !== null && before.size !== null && after.size !== null ? (
            <Overlay
              mode={mode}
              solo={shown}
              onSolo={onSolo}
              onOpen={open}
              before={{ ...before, size: before.size }}
              after={{ ...after, size: after.size }}
              align={align}
              backdrop={backdrop}
            />
          ) : mode === "2up" || before.size === null || after.size === null ? (
            <SideBySide
              before={before}
              after={after}
              align={align}
              backdrop={backdrop}
              onSolo={onSolo}
              onOpen={onOpen === undefined ? undefined : () => onOpen(null)}
            />
          ) : (
            <Overlay
              mode={mode}
              solo={null}
              onSolo={onSolo}
              before={{ ...before, size: before.size }}
              after={{ ...after, size: after.size }}
              align={align}
              backdrop={backdrop}
            />
          ))}
      </DelayedSkeletonProvider>
    </ContentFrame>
  );
}

/** The box a side's picture is drawn in: its pane's, or the stage both share. */
function pictureOf(root: HTMLElement, which: Which): Element | null {
  return (
    root.querySelector(
      `[data-slot=compare-sides] > [data-side=${which}] > [data-slot=compare-box]`,
    ) ?? root.querySelector("[data-slot=compare-stage]")
  );
}

/** The nearest scroller holding more than it shows, else the document's. */
function scrollerOf(el: Element): Element | null {
  return tallScrollerOf(el) ?? el.ownerDocument.scrollingElement;
}

/**
 * What a sticky element sticks to: its nearest ancestor that is a scroll container, a box that
 * hides its overflow included (a cut body's), though it never scrolls; null for the document.
 * Seen through that one, a row it holds whole is never taken for stuck where it cannot stick.
 */
function stickyRootOf(el: Element): Element | null {
  const body = el.ownerDocument.body;
  for (let up = el.parentElement; up && up !== body; up = up.parentElement) {
    const { overflow, overflowX, overflowY } = getComputedStyle(up);
    if (
      /hidden|auto|scroll|overlay/.test(`${overflow} ${overflowX} ${overflowY}`)
    )
      return up;
  }
  return null;
}

/**
 * The modes as one segmented control. The overlay three are off until both
 * sides have a size to line up; `mode` null presses none. On a toolbar, which
 * makes a dropdown of it short of room, each says its name in full; off one,
 * a narrow container shortens them.
 */
export function CompareModes({
  mode,
  onModeChange,
  overlayable,
  modes = COMPARE_MODES,
  className,
}: {
  mode: CompareMode | null;
  onModeChange(mode: CompareMode): void;
  overlayable: boolean;
  modes?: readonly CompareMode[];
  className?: string;
}) {
  const inBar = useToolbar() !== null;
  return (
    <SegmentedControl
      aria-label="Comparison"
      value={mode ?? ""}
      onValueChange={(value) => onModeChange(value as CompareMode)}
      className={cn("shrink-0", className)}
    >
      {COMPARE_MODES.filter((value) => modes.includes(value)).map((value) => (
        <SegmentedControlItem
          key={value}
          value={value}
          aria-label={NAMES[value].long}
          title={inBar ? undefined : NAMES[value].long}
          disabled={value !== "2up" && !overlayable}
          className="whitespace-nowrap"
        >
          {inBar ? (
            NAMES[value].long
          ) : (
            <>
              <span
                data-slot="compare-mode-name"
                className="@max-[26rem]:hidden"
              >
                {NAMES[value].long}
              </span>
              <span
                data-slot="compare-mode-short"
                aria-hidden
                className="hidden @max-[26rem]:inline"
              >
                {NAMES[value].short}
              </span>
            </>
          )}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}

function SideBySide({
  before,
  after,
  align,
  backdrop,
  onSolo,
  onOpen,
}: {
  before: CompareSide;
  after: CompareSide;
  align: "start" | "center";
  backdrop: "checker" | "page";
  /** Given, each label is a toggle showing its side alone. */
  onSolo?: (solo: Which | null) => void;
  onOpen?: () => void;
}) {
  // A side that failed never reports a size, so the other is the widest there
  // is; waiting on it would squeeze a wide picture into half the stage.
  const widest =
    before.size !== null && after.size !== null
      ? Math.max(before.size.width, after.size.width)
      : before.size !== null && after.failed
        ? before.size.width
        : after.size !== null && before.failed
          ? after.size.width
          : null;
  const pane = (side: CompareSide, which: "before" | "after") => {
    const sized = side.size !== null;
    const loading = sized && side.loading === true;
    // The box keeps the picture's shape itself while there is no picture to
    // give it one: WebKit draws a broken one with an alt as a square.
    const held = sized && (loading || side.failed === true);
    // Unsized until both are known: a box guessed at now would jump when
    // the other side's size arrives.
    const style: CSSProperties = {
      ...(widest !== null && side.size !== null
        ? {
            width: `${(side.size.width / widest) * 100}%`,
            maxWidth: `${side.size.width}px`,
            ...(align === "center" ? { marginInline: "auto" } : {}),
          }
        : {}),
      ...(held && side.size !== null
        ? { aspectRatio: `${side.size.width} / ${side.size.height}` }
        : {}),
    };
    // A sized box is framed and filled with the backdrop, a strip of the
    // side's colour along its top.
    const box = cn(
      "relative block max-w-full",
      FILL,
      sized &&
        "overflow-clip rounded-item outline-1 outline-border -outline-offset-1 before:absolute before:inset-x-0 before:top-0 before:z-1 before:h-0.5 before:content-['']",
      sized && STRIP[which],
      // Nothing shows through a picture that is not there.
      sized && !held && (backdrop === "checker" ? CHECKER : "bg-background"),
      held && "isolate min-h-0",
      side.failed && held && "[&>:is(img,svg)]:h-full",
    );
    const content = (
      <>
        {loading && <ImageSkeleton className="-z-1" />}
        {side.content}
      </>
    );
    return (
      <div
        data-slot="compare-cell"
        data-side={which}
        className="grid min-w-0 gap-1.5"
      >
        {/* A key at its own width: the grid would stretch it across. */}
        <CompareLabel
          which={which}
          side={side}
          other={which === "before" ? after : before}
          onSoloChange={
            onSolo === undefined
              ? undefined
              : (pressed) => onSolo(pressed ? which : null)
          }
          className={onSolo === undefined ? undefined : "justify-self-start"}
        />
        {onOpen !== undefined && !side.failed ? (
          <button
            type="button"
            aria-label="Open in the viewer"
            data-slot="compare-box"
            data-sized={sized ? "" : undefined}
            onClick={onOpen}
            // No outline-none beside the ring: at rest the outline is a
            // sized box's hairline, which it would take away.
            className={cn(
              box,
              "w-full cursor-zoom-in text-start focus-visible:focus-ring",
            )}
            style={style}
          >
            {content}
          </button>
        ) : (
          <div
            data-slot="compare-box"
            data-sized={sized ? "" : undefined}
            className={box}
            style={style}
          >
            {content}
          </div>
        )}
      </div>
    );
  };
  return (
    <div data-slot="compare-body" className="p-3">
      <div
        data-slot="compare-sides"
        className="grid grid-cols-2 items-start gap-3 @max-[30rem]:grid-cols-1"
      >
        {pane(before, "before")}
        {pane(after, "after")}
      </div>
    </div>
  );
}

type SizedSide = CompareSide & { size: Dimensions };

function Overlay({
  mode,
  solo,
  onSolo,
  onOpen,
  before,
  after,
  align,
  backdrop,
}: {
  /** The chosen mode; side by side only while a side is shown alone. */
  mode: CompareMode;
  /**
   * The side shown alone: both stay in the stage, the other unseen, so the
   * two trade places at one scale with nothing left to load.
   */
  solo: Which | null;
  /** Given, each label is a toggle showing its side alone. */
  onSolo?: (solo: Which | null) => void;
  /** Opens the viewer from the stage while a side is shown alone. */
  onOpen?: () => void;
  before: SizedSide;
  after: SizedSide;
  align: "start" | "center";
  backdrop: "checker" | "page";
}) {
  const [cut, setCut] = useState(50);
  const [fade, setFade] = useState(50);
  const [row, setRow] = useState<HTMLDivElement | null>(null);
  const [stuck, setStuck] = useState(false);
  const alone = solo !== null;
  // The row under a side shown alone sticks to its scroller's bottom edge by
  // a pixel more than it has, so it is stuck while not wholly in view and
  // yet in view at all.
  useEffect(() => {
    if (row === null || !alone || typeof IntersectionObserver === "undefined")
      return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry !== undefined)
          setStuck(entry.intersectionRatio > 0 && entry.intersectionRatio < 1);
      },
      { root: stickyRootOf(row), threshold: [0, 1] },
    );
    observer.observe(row);
    return () => {
      observer.disconnect();
      setStuck(false);
    };
  }, [row, alone]);
  // What the mode draws over the two: nothing while one is shown alone.
  const drawn = alone ? null : mode;
  const hidden = (which: Which) => alone && solo !== which;
  // One picture without the other would read as a change, so an overlay
  // shows neither until both are there.
  const waiting =
    solo === null
      ? before.loading === true || after.loading === true
      : (solo === "before" ? before : after).loading === true;
  const width = Math.max(before.size.width, after.size.width);
  const height = Math.max(before.size.height, after.size.height);
  const place = (side: SizedSide): CSSProperties => ({
    width: `${(side.size.width / width) * 100}%`,
    left:
      align === "center"
        ? `${((width - side.size.width) / 2 / width) * 100}%`
        : 0,
  });
  const stageWidth = `min(100%, ${width}px)`;
  const diff = drawn === "diff";
  // Same-coloured opaque grounds under both sides in difference, so a pixel
  // transparent in both counts as unchanged.
  const box = cn(
    "absolute top-0",
    FILL,
    diff && (backdrop === "checker" ? "bg-white" : "bg-background"),
  );
  // Both layers are cut, on the full-stage layer rather than on the picture:
  // cutting only the new one lets the old show through its transparent
  // pixels, and two pictures of different sizes cut by their own boxes would
  // be cut in two different places.
  const layer = "pointer-events-none absolute inset-0";
  const label = (which: Which) => (
    <CompareLabel
      which={which}
      side={which === "before" ? before : after}
      other={which === "before" ? after : before}
      soloed={solo === which}
      onSoloChange={
        onSolo === undefined
          ? undefined
          : (pressed) => onSolo(pressed ? which : null)
      }
    />
  );

  return (
    <div data-slot="compare-body" className="p-3">
      <div data-slot="compare-cell">
        <div
          data-slot="compare-stage"
          data-mode={mode}
          className={cn(
            "relative mx-auto touch-pan-y overflow-clip rounded-item outline-1 outline-border -outline-offset-1",
            // The shown side's colour along the top, as a pane's.
            alone &&
              "before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:z-2 before:h-0.5 before:content-['']",
            solo !== null && STRIP[solo],
            // `isolation` keeps the blend off the page.
            !waiting &&
              (diff
                ? "isolate bg-black"
                : backdrop === "checker"
                  ? CHECKER
                  : "bg-background"),
          )}
          style={
            {
              width: stageWidth,
              aspectRatio: `${width} / ${height}`,
              "--cut": `${cut}%`,
            } as CSSProperties
          }
        >
          <div
            data-slot="compare-layer"
            data-side="before"
            aria-hidden={hidden("before") || undefined}
            inert={hidden("before")}
            className={cn(
              layer,
              drawn === "swipe" &&
                "[clip-path:inset(0_calc(100%-var(--cut))_0_0)]",
              (waiting || hidden("before")) && "opacity-0",
            )}
          >
            <div
              data-slot="compare-picture"
              className={box}
              style={place(before)}
            >
              {before.content}
            </div>
          </div>
          <div
            data-slot="compare-layer"
            data-side="after"
            aria-hidden={hidden("after") || undefined}
            inert={hidden("after")}
            className={cn(
              layer,
              drawn === "swipe" && "[clip-path:inset(0_0_0_var(--cut))]",
              diff && "mix-blend-difference",
              (waiting || hidden("after")) && "opacity-0",
            )}
            style={
              drawn === "onion" && !waiting
                ? { opacity: fade / 100 }
                : undefined
            }
          >
            <div
              data-slot="compare-picture"
              className={box}
              style={place(after)}
            >
              {after.content}
            </div>
          </div>
          {waiting && <ImageSkeleton />}
          {alone && onOpen !== undefined && (
            <button
              type="button"
              aria-label="Open in the viewer"
              data-slot="compare-box"
              onClick={onOpen}
              className="absolute inset-0 z-3 cursor-zoom-in outline-none focus-visible:focus-ring focus-visible:-outline-offset-2"
            />
          )}
          {drawn === "swipe" && (
            <>
              <SwipeHandle />
              {/* The whole stage is the slider. Its thumb is a hair wide so
                that where the pointer lands is where the cut goes: a native
                thumb's half-width would put the two up to 8px apart near
                either edge. */}
              <input
                data-slot="compare-swipe"
                type="range"
                min={0}
                max={100}
                step="any"
                value={cut}
                aria-label={`Swipe between ${before.label} (left) and ${after.label} (right)`}
                onChange={(e) => setCut(Number(e.currentTarget.value))}
                className="absolute inset-0 z-3 m-0 size-full cursor-ew-resize appearance-none bg-transparent opacity-0 [&::-moz-range-thumb]:w-px [&::-moz-range-thumb]:border-0 [&::-webkit-slider-thumb]:h-full [&::-webkit-slider-thumb]:w-px [&::-webkit-slider-thumb]:appearance-none"
              />
            </>
          )}
        </div>
      </div>
      {/* On touch as tall as the slider's hit area, which the frame
          clips below, in every mode, so a change of mode moves nothing.
          With a side shown alone it sticks to the scroller's bottom while
          the stage is in view, on the comparison's ground, so its toggles
          are at hand all down a tall picture; stuck, a rule in the border's
          colour sets it over the picture. */}
      <div
        ref={setRow}
        data-slot="compare-foot"
        data-mode={mode}
        data-stuck={alone && stuck ? "" : undefined}
        className={cn(
          "mx-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-2.5 text-muted-foreground text-ui-sm touch:min-h-touch",
          drawn === "onion" ? "justify-center" : "justify-between",
          alone &&
            "sticky bottom-[-1px] z-4 bg-background pb-2.5 data-stuck:before:absolute data-stuck:before:inset-x-0 data-stuck:before:-top-px data-stuck:before:h-px data-stuck:before:bg-border data-stuck:before:content-['']",
        )}
        style={{ maxWidth: stageWidth }}
      >
        {label("before")}
        {drawn === "onion" && (
          <Slider
            min={0}
            max={100}
            value={[fade]}
            onValueChange={([value]) => setFade(value ?? fade)}
            aria-label={`Opacity of ${after.label}`}
            className="w-[min(16rem,50%)]"
          />
        )}
        {diff && (
          <span
            data-slot="compare-hint"
            className="@max-[26rem]:order-3 @max-[26rem]:basis-full @max-[26rem]:text-center"
          >
            Unchanged pixels are black.
          </span>
        )}
        {label("after")}
      </div>
    </div>
  );
}

/**
 * Swipe's split: a line down the stage at `--cut` with a grip on it, ringed
 * while the slider that moves it has the keyboard's focus. `grip` takes the
 * grip's pointer events, for a canvas where only the grip moves the split.
 */
export function SwipeHandle({
  grip,
  className,
}: {
  grip?: {
    cutting: boolean;
    onPointerDown(e: PointerEvent<HTMLElement>): void;
    onPointerMove(e: PointerEvent<HTMLElement>): void;
    onPointerUp(e: PointerEvent<HTMLElement>): void;
    onPointerCancel(): void;
  };
  className?: string;
}) {
  return (
    <div
      data-slot="compare-swipe-handle"
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-y-0 left-(--cut) z-2 -ml-px w-0.5 bg-foreground shadow-[0_0_0_1px_color-mix(in_oklab,var(--background)_70%,transparent)]",
        className,
      )}
    >
      {/* Ringed while the slider has the keyboard's focus, which nothing else shows: the page's
          is unseen and the viewer's visually hidden. Read by the slot of what holds both, the
          page's stage or the viewer's canvas, never `group-has-…/stage:`, whose
          `.part:is(… *)` restyled everything under any element whose focus changed. */}
      <span
        data-slot="compare-swipe-grip"
        data-cutting={grip?.cutting ? "" : undefined}
        onPointerDown={grip?.onPointerDown}
        onPointerMove={grip?.onPointerMove}
        onPointerUp={grip?.onPointerUp}
        onPointerCancel={grip?.onPointerCancel}
        className={cn(
          "absolute top-1/2 left-1/2 grid -translate-1/2 place-items-center rounded-full bg-foreground text-background shadow-menu [:where([data-slot=compare-stage],[data-slot=compare-canvas]):has(input:focus-visible)_&]:focus-ring [&_svg]:size-4",
          grip === undefined
            ? "size-7"
            : // A 52px target round a 32px grip.
              "pointer-events-auto size-8 cursor-ew-resize touch-none after:absolute after:-inset-2.5 after:rounded-full after:content-['']",
        )}
      >
        <ChevronsLeftRightIcon />
      </span>
    </div>
  );
}

/**
 * A side's colour, its tag and its natural size. The size earns the room
 * because scaling hides it: two screenshots drawn at one width look the same
 * size whatever their pixels say. A dimension the two disagree on is marked.
 */
export function CompareLabel({
  which,
  side,
  other,
  soloed = false,
  onSoloChange,
  className,
}: {
  which: "before" | "after";
  side: CompareSide;
  other: CompareSide;
  /** Held down: this side is shown alone. */
  soloed?: boolean;
  /** Given, the label is a `Toggle` that shows its side alone; without it, the label is text, as before. */
  onSoloChange?(soloed: boolean): void;
  className?: string;
}) {
  // A drawing's natural size can be a fraction (a mermaid viewBox is), but the
  // label speaks in whole pixels, as an image's does; two sizes that round
  // alike read the same, so they are not marked either.
  const dimension = (key: keyof Dimensions) => {
    const value = side.size === null ? undefined : Math.round(side.size[key]);
    const differs =
      other.size !== null &&
      value !== undefined &&
      value !== Math.round(other.size[key]);
    return differs ? (
      <mark
        data-slot="compare-label-changed"
        data-changed=""
        className={cn(
          "rounded-[min(var(--radius-chip),3px)] px-0.5 text-inherit",
          which === "before"
            ? "bg-[color-mix(in_oklab,var(--diff-deletion)_18%,transparent)]"
            : "bg-[color-mix(in_oklab,var(--diff-addition)_22%,transparent)]",
        )}
      >
        {value}
      </mark>
    ) : (
      value
    );
  };
  const parts = (
    <>
      <CompareTick which={which} />
      {/* A version is always short; an author's own tag need not be. */}
      <span
        data-slot="compare-label-name"
        className="min-w-0 max-w-[18ch] truncate font-semibold"
        title={side.label}
      >
        {side.label}
      </span>
      {side.size !== null && (
        <span
          data-slot="compare-label-size"
          className={cn(
            "flex-none font-mono text-ui-xs leading-none tabular-nums",
            // On a key the key's own ink: the quiet grey holds 4.5:1 on the
            // page, not on a held key's darker face.
            onSoloChange === undefined && "text-muted-foreground",
          )}
        >
          {dimension("width")}×{dimension("height")}
        </span>
      )}
    </>
  );
  if (onSoloChange !== undefined) {
    return (
      <Toggle
        data-slot="compare-label"
        data-side={which}
        pressed={soloed}
        onPressedChange={onSoloChange}
        // In the foreground at rest too: a toggle sets its ink only while
        // held, and the grey of the row it stands in reads as disabled. Free
        // to shrink for a long name, but on touch no narrower than the touch
        // spacing the toggle keeps there, which min-w-0 would take from it.
        className={cn(
          "min-w-0 max-w-full gap-1.5 whitespace-nowrap text-foreground leading-none touch:min-w-touch",
          className,
        )}
      >
        <span data-slot="compare-label-action" className="sr-only">
          Show only{" "}
        </span>
        {parts}
      </Toggle>
    );
  }
  return (
    <span
      data-slot="compare-label"
      data-side={which}
      className={cn(
        "inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap text-foreground text-ui-sm leading-none",
        className,
      )}
    >
      {parts}
    </span>
  );
}

/** A side's colour: the older red, the newer green, as a diff's are. */
export function CompareTick({ which }: { which: "before" | "after" }) {
  return (
    <span
      data-slot="compare-tick"
      aria-hidden
      className={cn(
        "size-2 flex-none rounded-[min(var(--radius-chip),2px)]",
        TICK[which],
      )}
    />
  );
}
