import "#base/button.css";
import "#look/button.css";
import { Slot } from "radix-ui";
import type * as React from "react";

import type { PartInput, PartState } from "../contract.ts";
import { cls, partClass, slotOf } from "../names/index.ts";

type ButtonPart = PartState<"button">;
export type ButtonVariant = ButtonPart["variant"];
export type ButtonSize = ButtonPart["size"];
export type ButtonIntent = NonNullable<ButtonPart["intent"]>;

/**
 * A button inside a field's well (a search's clear button, a password's
 * eye): on touch it keeps an `xs` icon button's size and room, which the
 * field, a field's height, holds inside its border. Given in `className`,
 * it replaces the size every button takes on touch; a size class of the
 * caller's own beside it replaces it in turn, on touch too. Its rule is in
 * `css/button.base.css`, so it holds with the look turned off.
 */
const BUTTON_IN_FIELD = cls("orz-field-button");

/**
 * A button's classes, for an element drawn as one that is not a `Button`
 * (a router's link): the part's class and one per look, size and intent,
 * then `className`. Its look is in `css/button.css`.
 */
function buttonVariants({
  className,
  ...input
}: PartInput<"button"> & { className?: string } = {}): string {
  const classes = partClass("button", input);
  return className ? `${classes} ${className}` : classes;
}

function Button({
  className,
  variant = "default",
  size = "default",
  intent,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & {
  /**
   * The look: `default` filled in the primary colour, `secondary` a tint of
   * it, edged in it, `outline` a plain key, `ghost` bare until hovered,
   * `link` as underlined text. `destructive` is `secondary` in the `danger`
   * intent.
   */
  variant?: ButtonVariant | null;
  /**
   * A status colour in place of the primary: `success`, `warning`, or
   * `danger` (the palette's destructive). `default` is filled with it, its
   * words reversed out of it; `secondary` is its tint; `outline` and
   * `ghost` keep their own look, the icon in the colour and the words in
   * its ink; `link` is written in it.
   */
  intent?: ButtonIntent | null;
  /**
   * The height, one of the control sizes (`xs`, `sm`, `default`,
   * `lg`); an `icon` size is the square of the same height, for a button
   * that holds only an icon, which it draws as large as the text size does.
   * On a coarse pointer every size is drawn a field's height there, so it
   * lines up with a field beside it (a `link` keeps its own), with a hit area
   * the touch spacing tall around it. An icon size is that height square and
   * reserves the rest of that spacing beside it as margin, so two of them side
   * by side never share a tap; a margin given in `className` replaces it on
   * its side. A text size
   * is drawn at least that spacing wide, so a short label shares no tap with
   * its neighbour either.
   */
  size?: ButtonSize | null;
  /** Render the single child element (an `<a>`, a router's link) as the button. */
  asChild?: boolean;
}) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot={slotOf("button")}
      className={buttonVariants({ variant, size, intent, className })}
      {...props}
    />
  );
}

export { BUTTON_IN_FIELD, Button, buttonVariants };
