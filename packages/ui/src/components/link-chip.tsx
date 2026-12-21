import { Slot } from "radix-ui";
import * as React from "react";

import { useClonedEdgeRoom } from "../hooks/use-cloned-edge-room.ts";
import { isPlainClick } from "../lib/link.ts";
import { cn, mergeRefs } from "../lib/utils.ts";

/**
 * `.markdown-body a` underlines every link, and a border saying "clickable"
 * on top of an underline says it twice; hover takes over what the underline
 * was for. The utilities layer is emitted after the components layer that
 * rule lives in, so `no-underline` wins without a specificity fight.
 */
export const RICH_CHIP_SKIN =
  "rounded-[min(var(--radius-chip),6px)] border bg-muted/40 px-[0.3em] py-px no-underline hover:border-ring hover:bg-muted focus-visible:focus-ring focus-visible:outline-offset-1";

/**
 * `inline-block`, not `inline-flex`: Chromium copies each flex item as a block
 * of its own, so a sentence with a chip in it pasted with a line break before
 * and after the label (UI-292). Everything inside is inline, and the chip
 * itself is what truncates.
 *
 * `overflow-x-clip` is what lets it. `text-overflow` wants the box to clip,
 * and `hidden` would make it a scroll container, whose baseline CSS puts at
 * its bottom margin edge; a box that only clips keeps its line's baseline, so
 * the label still sits on the paragraph's: measured at most 0.01px off the
 * surrounding text in Chromium, Firefox and WebKit, as the flex chip was
 * (T-460). Only the x axis, so a descender below the line is drawn rather
 * than cut.
 *
 * `leading-[1.2]` is how tall the chip is drawn. Against the body's 1.6 it
 * has room to spare, and vscode's 1.25 does not — that one overruns the line
 * by 0.11px.
 *
 * `-my-[2px]` is how tall the line has to think it is. The drawn box is
 * `1.2em` plus RICH_CHIP_SKIN's `border` and `py-px`, and a heading's line is
 * `1.25em`, so leading alone only fits wherever `4px` is under `0.05em` —
 * every heading under 80px was 2.59–3.13px taller than its chipless
 * neighbour (T-498). A line box measures an atomic inline by its margin box,
 * so giving those 4px back as margin is what the line reads, while the
 * border box still paints where the baseline puts it: unchanged at the
 * body's 22.39px, and the label's baseline with it. The 2px is the skin's
 * own border and padding per side, so neither may move without this
 * following.
 */
export const RICH_CHIP_STRUCTURE =
  "inline-block max-w-full overflow-x-clip text-ellipsis align-baseline -my-[2px] leading-[1.2] whitespace-nowrap";

/**
 * `align-top` and `mt-[0.1em]` centre the 1em icon on the chip's 1.2em line,
 * which is where the label's box is: an SVG has no baseline of its own, and
 * `align-middle` centres it half an x-height above the baseline instead, which
 * is not the line's middle. Its margin box stays inside the line, so the line
 * is no taller.
 *
 * `1em`, because a chip inside a heading is drawn at the heading's font size
 * and a glyph in `rem` stays at the body's — 14px beside 28px text (T-495).
 * The gap is a margin rather than a space, so a copied chip is its label.
 */
export const RICH_CHIP_ICON =
  "inline size-[1em] align-top mt-[0.1em] mr-[0.24em]";

/**
 * @deprecated The chip truncates its own label now that it is not a flex
 * box (see RICH_CHIP_STRUCTURE); a label needs no classes.
 */
export const RICH_CHIP_LABEL = "";

/**
 * A chip that wraps is an inline box with nothing but inline boxes in it, for
 * the reason RICH_CHIP_STRUCTURE gives: a block inside it is copied on a line
 * of its own.
 *
 * `whitespace-nowrap` here and `normal` on the label (RICH_CHIP_WRAP_LABEL)
 * keep the icon on the label's first word. CSS leaves a soft wrap opportunity
 * on either side of an atomic inline such as the icon, even against a no-break
 * space or a word joiner, and only the `white-space` of the nearest element
 * holding both sides can take it away; for the icon and the first word that
 * is the chip. The space before the chip is the paragraph's, so the whole chip
 * still moves to the next line.
 *
 * `box-decoration-clone` gives every line's piece its own frame, radius and
 * inline padding. Chromium breaks the line without room for the closing edge
 * it draws at each break, so the chip takes that room with useClonedEdgeRoom.
 *
 * Boxed, it drops RICH_CHIP_SKIN's `py-px`: an inline box paints its
 * background and border around the font's ascent and descent (about 1.36em in
 * the UI face fonts.css loads), not its line height, so the border alone draws
 * it as tall as a one-line chip, and the padding would have a piece overlap
 * the one on the line above. Nothing here makes the line taller: an inline
 * box's padding and border never do.
 *
 * No `overflow-wrap`: a word wider than the column breaks or overflows inside
 * the chip as it would outside it.
 */
export const RICH_CHIP_WRAP = "inline whitespace-nowrap box-decoration-clone";

/**
 * `-0.125em` sinks the 1em glyph until its middle sits about 0.375em above
 * the baseline, half a capital's height, near where RICH_CHIP_ICON puts it on
 * a one-line chip; it stays inside the line at body, heading and UI sizes
 * alike. The gap is a margin, as on RICH_CHIP_ICON.
 */
export const RICH_CHIP_WRAP_ICON =
  "inline size-[1em] align-[-0.125em] me-[0.24em]";

/**
 * Undoes RICH_CHIP_WRAP's `whitespace-nowrap` past the label's first word, so
 * the label breaks between words with the text around it.
 */
export const RICH_CHIP_WRAP_LABEL = "whitespace-normal";

/** @deprecated Use `isPlainClick` from `@orz/ui/lib/link`. */
export const isPlainLeftClick = isPlainClick;

export type LinkChipProps = React.ComponentProps<"a"> & {
  /** Drawn before the label, at the label's font size. */
  icon?: React.ComponentType<{ className?: string }>;
  /** A bordered chip; default false, underlined on hover. */
  boxed?: boolean;
  /**
   * The label breaks across lines with the text around it rather than being
   * cut to one line, for a chip inside running text; default false. Boxed,
   * each line's piece is framed, and the block the chip flows in takes the
   * inline-end padding those pieces' closing edges need, as an inline style,
   * while the chip is mounted.
   */
  wrap?: boolean;
  /**
   * Render the single child element (a router's link, say) as the chip; its
   * own children become the label.
   */
  asChild?: boolean;
};

/**
 * An inline link that sits on the line of the text around it, with an
 * optional icon and a label cut to one line, or, with `wrap`, broken across
 * lines with the text around it.
 */
export function LinkChip({
  icon: Icon,
  boxed = false,
  wrap = false,
  asChild = false,
  className,
  children,
  ref,
  ...props
}: LinkChipProps) {
  const room = useClonedEdgeRoom(wrap);
  const chipRef = React.useMemo(() => mergeRefs(ref, room), [ref, room]);
  const content = (label: React.ReactNode) => (
    <>
      {Icon && (
        <Icon
          data-slot="link-chip-icon"
          className={wrap ? RICH_CHIP_WRAP_ICON : RICH_CHIP_ICON}
        />
      )}
      <span
        data-slot="link-chip-label"
        className={wrap ? RICH_CHIP_WRAP_LABEL : undefined}
      >
        {label}
      </span>
    </>
  );
  const chipProps = {
    "data-slot": "link-chip",
    className: cn(
      wrap ? RICH_CHIP_WRAP : RICH_CHIP_STRUCTURE,
      boxed ? RICH_CHIP_SKIN : "hover:underline",
      wrap && boxed && "py-0",
      className,
    ),
    ref: chipRef,
    ...props,
  };

  if (
    asChild &&
    React.isValidElement<{ children?: React.ReactNode }>(children)
  ) {
    return (
      <Slot.Root {...chipProps}>
        {React.cloneElement(
          children,
          undefined,
          content(children.props.children),
        )}
      </Slot.Root>
    );
  }
  return <a {...chipProps}>{content(children)}</a>;
}
