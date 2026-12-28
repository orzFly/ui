import "#base/link-chip.css";
import "#look/link-chip.css";
import { clsx } from "clsx";
import { Slot } from "radix-ui";
import * as React from "react";

import { useClonedEdgeRoom } from "../hooks/use-cloned-edge-room.ts";
import { isPlainClick } from "../lib/link.ts";
import { mergeRefs } from "../lib/utils.ts";
import { partClass, slotOf } from "../names/index.ts";

/** @deprecated Use `isPlainClick` from `@orz/ui/lib/link`. */
export const isPlainLeftClick = isPlainClick;

export type LinkChipProps = React.ComponentProps<"a"> & {
  /** Drawn before the label, at the label's font size. */
  icon?: React.ComponentType<{ className?: string }>;
  /**
   * A bordered chip; default false: words in the colour of a link, round which
   * a ground comes up under the pointer.
   */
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
  onPointerEnter,
  ...props
}: LinkChipProps) {
  const room = useClonedEdgeRoom(wrap);
  const chipRef = React.useMemo(() => mergeRefs(ref, room), [ref, room]);
  const content = (label: React.ReactNode) => (
    <>
      {Icon && (
        <Icon
          data-slot={slotOf("link-chip-icon")}
          className={partClass("link-chip-icon")}
        />
      )}
      <span
        dir="auto"
        data-slot={slotOf("link-chip-label")}
        className={partClass("link-chip-label")}
      >
        {label}
      </span>
    </>
  );
  const chipProps = {
    "data-slot": slotOf("link-chip"),
    "data-boxed": boxed ? "" : undefined,
    "data-wrap": wrap ? "" : undefined,
    className: clsx(partClass("link-chip"), className),
    ref: chipRef,
    ...props,
    onPointerEnter: (event: React.PointerEvent<HTMLAnchorElement>) => {
      onPointerEnter?.(event);
      if (!wrap) return;
      // Read as the pointer comes rather than kept up to date: only the ground
      // it brings up asks, and a page of chips would be measured at each
      // resize for one of them.
      const chip = event.currentTarget;
      chip.toggleAttribute("data-broken", chip.getClientRects().length > 1);
    },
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
