import "#base/link-chip.css";
import "#look/link-chip.css";
import { clsx } from "clsx";
import { Slot } from "radix-ui";
import * as React from "react";

import { useClonedEdgeRoom } from "../hooks/use-cloned-edge-room.ts";
import { isPlainClick } from "../lib/link.ts";
import { mergeRefs } from "../lib/utils.ts";
import { partClass } from "../names/index.ts";

// A link chip's look is css/link-chip.css. These are that look as Tailwind classes, for a package
// that draws a chip of its own out of them (ui-codemirror's staged tokens) until it joins the
// contract; LinkChip itself carries none of them.

/** The boxed chip's frame and fill, with its states. */
export const RICH_CHIP_SKIN =
  "rounded-[min(var(--radius-chip),6px)] border bg-muted/40 px-[0.3em] py-px no-underline hover:border-ring hover:bg-muted focus-visible:focus-ring focus-visible:outline-offset-1";

/** A chip cut to one line, on the line of the text around it. */
export const RICH_CHIP_STRUCTURE =
  "inline-block max-w-full overflow-x-clip text-ellipsis align-baseline -my-[2px] leading-[1.2] whitespace-nowrap";

/** An icon before a chip's label, at its font size, centred on its line. */
export const RICH_CHIP_ICON =
  "inline size-[1em] align-top mt-[0.1em] mr-[0.24em]";

// The rows not in the contract yet size each svg in them whose class names no size (a menu's, a
// select's, a toggle's), with a utility a look's rule loses to: the icon keeps its size class,
// which leaves it out, until they join.
const HELD_ICON_SIZE = "size-[1em]";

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
          className={clsx(partClass("link-chip-icon"), HELD_ICON_SIZE)}
        />
      )}
      <span
        data-slot="link-chip-label"
        className={partClass("link-chip-label")}
      >
        {label}
      </span>
    </>
  );
  const chipProps = {
    "data-slot": "link-chip",
    "data-boxed": boxed ? "" : undefined,
    "data-wrap": wrap ? "" : undefined,
    className: clsx(partClass("link-chip"), className),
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
