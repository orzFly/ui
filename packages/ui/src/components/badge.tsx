import "#base/badge.css";
import "#look/badge.css";
import { TAG_COLORS, type TagColor } from "@orz/themes";
import { clsx } from "clsx";
import { Slot } from "radix-ui";
import type * as React from "react";
import type { PartInput, PartState } from "../contract.ts";
import { autoTagColor, tagInkOf } from "../lib/tag-color.ts";
import { partClass, slotOf } from "../names/index.ts";

type BadgePart = PartState<"badge">;
export type BadgeVariant = BadgePart["variant"];
/**
 * A status a badge says: `success` finished as it should, `warning` wants the
 * reader before it can go on, `danger` failed.
 */
type BadgeIntent = NonNullable<BadgePart["intent"]>;

// The status variants, by the intent each is the old name of.
const ALIAS: Partial<Record<string, BadgeIntent>> = {
  success: "success",
  warning: "warning",
  destructive: "danger",
};

/**
 * A badge's classes, for an element drawn as one that is not a `Badge`: the
 * part's class and one per look and intent, then `className`. An old status
 * look (`destructive`, `success`, `warning`) brings the intent it names. Its
 * look is in `css/badge.css`.
 */
function badgeVariants({
  className,
  variant,
  intent,
}: PartInput<"badge"> & { className?: string } = {}): string {
  const classes = partClass("badge", {
    variant,
    intent: variant == null || variant === "default" ? intent : ALIAS[variant],
  });
  return className ? `${classes} ${className}` : classes;
}

type BadgeProps = Omit<React.ComponentProps<"span">, "color"> & {
  asChild?: boolean;
} & (
    | {
        variant: "marker" | "dot";
        /**
         * A tag's colour: a name from `TAG_COLORS`, which the theme draws, or
         * any CSS colour value, drawn from the theme's tag colours at its hue.
         * Absent, or a value that does not parse, the marker or the dot is the
         * accent's.
         */
        color?: TagColor | (string & {});
        /**
         * Draw a colour value as it is, not from the theme's tag colours, where
         * a tag must show the very colour the user picked. The theme no longer
         * keeps it readable then: a colour close to the page's fades into it,
         * a marker's name with it. A name from `TAG_COLORS` is the theme's
         * either way.
         */
        exact?: boolean;
        intent?: never;
      }
    | {
        variant?: "default";
        color?: never;
        exact?: never;
        /**
         * A status in place of the primary's fill: the words in the status
         * colour on a tint of it, and `warning`, which waits for the reader,
         * filled with it whole. The words say the status; the colour backs
         * them up.
         */
        intent?: BadgeIntent;
      }
    | {
        /**
         * `success`, `warning` and `destructive` are the old names of
         * `intent` `success`, `warning` and `danger`, drawn alike.
         */
        variant: Exclude<BadgeVariant, "marker" | "dot" | "default">;
        color?: never;
        exact?: never;
        intent?: never;
      }
  );

/**
 * A short label or count. `marker` is the accent on the marker tint, square
 * cornered where the others are pills; with a `color`, a tag in it. `dot` is
 * the same tag drawn as a small square of its colour before its name, which
 * is set as the words around it are. Either takes its colour `exact`, as
 * given.
 */
function Badge({
  className,
  variant = "default",
  intent,
  asChild = false,
  color,
  exact = false,
  style,
  ...props
}: BadgeProps) {
  const Comp = asChild ? Slot.Root : "span";
  const ink =
    variant === "marker" || variant === "dot"
      ? tagInkOf(color, exact)
      : undefined;
  const named = (TAG_COLORS as readonly (string | undefined)[]).includes(color);

  return (
    <Comp
      data-slot={slotOf("badge")}
      data-color={ink === undefined ? undefined : named ? color : "value"}
      className={clsx(badgeVariants({ variant, intent }), className)}
      style={
        ink === undefined
          ? style
          : ({ "--orz-tag-ink": ink, ...style } as React.CSSProperties)
      }
      {...props}
    />
  );
}

export {
  autoTagColor,
  Badge,
  type BadgeIntent,
  badgeVariants,
  TAG_COLORS,
  type TagColor,
};
