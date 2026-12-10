import { TAG_COLORS, type TagColor } from "@orz/themes";
import { cva, type VariantProps } from "class-variance-authority";
import type { ClassValue } from "clsx";
import { Slot } from "radix-ui";
import type * as React from "react";
import { parseColor } from "../lib/color.ts";
import { autoTagColor, tagInk } from "../lib/tag-color.ts";
import { cn } from "../lib/utils.ts";

// Under raymond a badge that is not filled is a static edge, Windows 2000's
// one-pixel sunken border, and no tint: a tinted badge keeps its tinted text
// on whatever face it sits on.
const STATIC_EDGE =
  "raymond:border-transparent raymond:bg-transparent raymond:shadow-[inset_1px_1px_var(--3d-shadow),inset_-1px_-1px_var(--3d-highlight)] raymond:dark:bg-transparent raymond:[a]:hover:bg-transparent";

// A marker in a tag's colour, `--tag-ink`, which Badge sets: the name and the
// edge in it, on it mixed into the page at TAG_FILL's share (16% light, 24%
// dark). Important, so a menu row that recolours every descendant on
// highlight leaves the tag its colour. Under raymond the colour is a swatch
// before the name, edged in the name's colour, and the name takes the text
// around it, so a row filled with the highlight turns both white and the
// swatch keeps its colour. The swatch holds a kept space on a line as tall as
// its inside, which gives it the name's baseline: empty, its baseline would be
// its bottom edge, and as the badge's first item it sets the badge's, so a tag
// set in running text would sit off the line.
const TAG_MARKER = [
  "border-(color:--tag-ink)/35 bg-[color-mix(in_oklab,var(--tag-ink)_16%,var(--background))] text-(color:--tag-ink)! dark:bg-[color-mix(in_oklab,var(--tag-ink)_24%,var(--background))] [a]:hover:border-(color:--tag-ink)",
  "raymond:border-transparent raymond:bg-transparent raymond:text-inherit! raymond:dark:bg-transparent raymond:[a]:hover:border-transparent raymond:[a]:hover:bg-transparent",
  "raymond:before:size-[9px] raymond:before:shrink-0 raymond:before:border raymond:before:border-current raymond:before:bg-(color:--tag-ink) raymond:before:whitespace-pre raymond:before:leading-[7px] raymond:before:content-['_']",
];

// A tag as a dot of its colour before its name in it, with no edge or fill, for tags set among
// an item's own words, a card's on a board say, where a chip would outweigh the item's title.
// Under raymond it is the tag marker's swatch and name. The dot holds the swatch's kept space,
// for the same baseline.
const TAG_DOT = [
  "rounded-none border-0 bg-transparent px-0 gap-1.5 text-(color:--tag-ink)! before:size-1.5 before:shrink-0 before:rounded-full before:bg-(color:--tag-ink) before:whitespace-pre before:leading-1.5 before:content-['_']",
  "raymond:text-inherit! raymond:before:size-[9px] raymond:before:rounded-none raymond:before:border raymond:before:border-current raymond:before:leading-[7px]",
];

/**
 * A status a badge says: `success` finished as it should, `warning` wants the
 * reader before it can go on, `danger` failed.
 */
type BadgeIntent = "success" | "warning" | "danger";

// A status as a tint of its colour, edged in it, its words the colour mixed
// with 65% foreground, the same mix as Button's destructive variant, for the
// same reason. Never the colour filled: a verdict button is the one solid
// fill of a status colour.
const STATUS: Record<BadgeIntent, ClassValue> = {
  success: [
    "border-success/35 bg-success/10 text-[color-mix(in_oklab,var(--success),var(--foreground)_65%)] focus-visible:outline-success dark:bg-success/20 [a]:hover:bg-success/20",
    STATIC_EDGE,
  ],
  warning: [
    "border-warning/35 bg-warning/10 text-[color-mix(in_oklab,var(--warning),var(--foreground)_65%)] focus-visible:outline-warning dark:bg-warning/20 [a]:hover:bg-warning/20",
    STATIC_EDGE,
  ],
  danger: [
    "border-destructive/35 bg-destructive/10 text-[color-mix(in_oklab,var(--destructive),var(--foreground)_65%)] focus-visible:outline-destructive dark:bg-destructive/20 [a]:hover:bg-destructive/20",
    STATIC_EDGE,
  ],
};

// The status variants, by the intent each is the old name of.
const ALIAS: Partial<Record<string, BadgeIntent>> = {
  success: "success",
  warning: "warning",
  destructive: "danger",
};

const badgeVariants = cva(
  "group/badge inline-flex h-chip w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-chip border border-transparent px-2 py-0.5 text-ui-xs font-medium whitespace-nowrap transition-all focus-visible:focus-ring has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
        secondary:
          "border-border bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80",
        destructive: STATUS.danger,
        success: STATUS.success,
        warning: STATUS.warning,
        outline: [
          "border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground",
          STATIC_EDGE,
        ],
        // Under raymond the marker keeps its fill inside the static edge, as
        // raymond's module marker square does.
        marker: [
          "border-primary/35 bg-marker text-primary [a]:hover:border-primary",
          STATIC_EDGE,
          "raymond:bg-marker raymond:dark:bg-marker raymond:[a]:hover:bg-marker",
        ],
        dot: "rounded-none border-0 bg-transparent px-0 gap-1.5 text-primary before:size-1.5 before:shrink-0 before:rounded-full before:bg-primary before:whitespace-pre before:leading-1.5 before:content-['_'] raymond:text-inherit raymond:before:size-[9px] raymond:before:rounded-none raymond:before:border raymond:before:border-current raymond:before:leading-[7px]",
        ghost:
          "hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50",
        link: "text-primary underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

type BadgeProps = Omit<React.ComponentProps<"span">, "color"> & {
  asChild?: boolean;
} & (
    | {
        variant: "marker" | "dot";
        /**
         * A tag's colour: a name from `TAG_COLORS`, which the theme draws, or
         * any CSS colour value, drawn from the theme's tag colours at its hue.
         * Absent, or a value that does not parse, the marker is the accent's.
         */
        color?: TagColor | (string & {});
        /**
         * Draw a colour value as it is, not from the theme's tag colours, where
         * a tag must show the very colour the user picked. The theme no longer
         * keeps the name readable then: a colour close to the page's fades
         * into it. A name from `TAG_COLORS` is the theme's either way.
         */
        exact?: boolean;
        intent?: never;
      }
    | {
        variant?: "default" | null;
        color?: never;
        exact?: never;
        /**
         * A status in place of the primary's fill: a tint of the status
         * colour, edged in it, the words in the colour mixed with the
         * foreground. The words say the status; the colour backs them up.
         */
        intent?: BadgeIntent;
      }
    | {
        /**
         * `success`, `warning` and `destructive` are the old names of
         * `intent` `success`, `warning` and `danger`, drawn alike.
         */
        variant: Exclude<
          NonNullable<VariantProps<typeof badgeVariants>["variant"]>,
          "marker" | "dot" | "default"
        >;
        color?: never;
        exact?: never;
        intent?: never;
      }
  );

// The colour a tag is drawn in: from the theme's tag colours, or with `exact`
// a value as it is, once it parses as a colour.
function inkOf(
  color: TagColor | (string & {}) | undefined,
  exact: boolean,
): string | undefined {
  if (!exact || color === undefined) return tagInk(color);
  if ((TAG_COLORS as readonly string[]).includes(color)) return tagInk(color);
  return parseColor(color) === null ? undefined : color;
}

/**
 * A short label or count. `marker` is in the module marker's colours: the
 * accent on the marker tint, edged in the accent; with a `color`, a tag's.
 * `dot` is the same tag drawn as a dot of its colour before its name. Either
 * takes its colour `exact`, as given.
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
    variant === "marker" || variant === "dot" ? inkOf(color, exact) : undefined;
  const named = (TAG_COLORS as readonly (string | undefined)[]).includes(color);
  const status =
    variant === "default" || variant == null ? intent : ALIAS[variant];

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      data-intent={status}
      data-color={ink === undefined ? undefined : named ? color : "value"}
      className={cn(
        ink !== undefined
          ? [
              badgeVariants({ variant: null }),
              variant === "dot" ? TAG_DOT : TAG_MARKER,
            ]
          : status !== undefined
            ? [badgeVariants({ variant: null }), STATUS[status]]
            : badgeVariants({ variant }),
        className,
      )}
      style={
        ink === undefined
          ? style
          : ({ "--tag-ink": ink, ...style } as React.CSSProperties)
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
