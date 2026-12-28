import "#base/link-chip.css";
import "#look/link-chip.css";
import { clsx } from "clsx";
import { Slot } from "radix-ui";
import * as React from "react";

import { useClonedEdgeRoom } from "../hooks/use-cloned-edge-room.ts";
import { isPlainClick } from "../lib/link.ts";
import { mergeRefs } from "../lib/utils.ts";
import { partClass, slotOf } from "../names/index.ts";
import { LinkChipGroup } from "./link-chip/group.tsx";
import { CommandTooltip } from "./toolbar/command.tsx";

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
  /**
   * A control of its own at the chip's end: a `LinkChipAction`, or a menu whose
   * trigger is one. A pointer that hovers slides it out of the label's end over
   * the words after it; on touch it stands in the line. Everything else given
   * here (`className`, `ref`) stays the link's.
   */
  action?: React.ReactNode;
};

/**
 * An inline link that sits on the line of the text around it, with an
 * optional icon and a label cut to one line, or, with `wrap`, broken across
 * lines with the text around it. `action` puts one control after it.
 */
export function LinkChip({
  icon: Icon,
  boxed = false,
  wrap = false,
  asChild = false,
  action,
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

  const chip =
    asChild &&
    React.isValidElement<{ children?: React.ReactNode }>(children) ? (
      <Slot.Root {...chipProps}>
        {React.cloneElement(
          children,
          undefined,
          content(children.props.children),
        )}
      </Slot.Root>
    ) : (
      <a {...chipProps}>{content(children)}</a>
    );
  // A boolean too, so a caller may write `action={canDownload && …}`.
  if (action == null || typeof action === "boolean") return chip;
  return (
    <LinkChipGroup boxed={boxed} action={action}>
      {chip}
    </LinkChipGroup>
  );
}

export type LinkChipActionProps = React.ComponentProps<"button"> & {
  /** What it does and to what: it is read on its own, after the link. */
  "aria-label": string;
  /** Default: the `aria-label`. */
  tooltip?: React.ReactNode;
  /**
   * Render the single child element as the action: an `a[href]`, for one that
   * goes somewhere or downloads.
   */
  asChild?: boolean;
};

/**
 * The control at a `LinkChip`'s end, given to it as `action`: one icon. A press
 * on it is not a press on the link.
 */
export function LinkChipAction({
  tooltip,
  asChild = false,
  className,
  ...props
}: LinkChipActionProps) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <CommandTooltip enabled text={tooltip ?? props["aria-label"]}>
      <Comp
        {...(asChild ? {} : { type: "button" })}
        {...props}
        data-slot={slotOf("link-chip-action")}
        className={clsx(partClass("link-chip-action"), className)}
      />
    </CommandTooltip>
  );
}
