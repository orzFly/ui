import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type * as React from "react";

import { cn } from "../lib/utils.ts";

// On touch a button keeps the size its style draws it at; only its hit area
// grows, to the touch spacing P (theme.css, `hit-area`). An icon button
// reserves the rest of P as margin, half on each side, so a row or a toolbar
// of them needs no touch spacing of its own. Only the room's value
// (`--hit-room`) is set on touch, and the margin reads it on any pointer, so
// a caller's margin, which places the button (`ml-auto` pushing it to a
// bar's end), replaces the room on that side rather than losing to a touch:
// rule. In a button group the faces join, and margin would part them: there
// the button is drawn P wide instead. A text button's width is its words',
// which CSS cannot read to leave the rest of P beside it, so a short one is
// drawn P wide.
const ICON_ROOM =
  "mx-(--hit-room) in-data-[slot=button-group]:mx-0 in-data-[slot=button-group]:touch:min-w-touch";

// Under raymond a push button's focus rectangle sits inside its bevel, and
// the focused button takes the black frame of the window's default; in a
// message box the button holding the focus takes it however it got there,
// as the period's message boxes always show one framed button. A
// disabled one keeps its bevel and embosses its text in grey, not faded.
const buttonVariants = cva(
  "group/button relative inline-flex shrink-0 items-center justify-center rounded-control border border-transparent text-ui font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:focus-ring disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 touch:hit-area raymond:rounded-none raymond:bg-clip-padding raymond:[--focus-offset:-4px] raymond:disabled:opacity-100 raymond:disabled:text-(--3d-shadow) raymond:disabled:[text-shadow:1px_1px_var(--3d-highlight)] raymond:focus-visible:[--shadow-raised:inset_0_0_0_1px_var(--foreground),inset_-2px_-2px_var(--3d-dark-shadow),inset_2px_2px_var(--3d-highlight),inset_-3px_-3px_var(--3d-shadow),inset_3px_3px_var(--3d-light)] raymond:in-[[role=alertdialog]]:focus:[--shadow-raised:inset_0_0_0_1px_var(--foreground),inset_-2px_-2px_var(--3d-dark-shadow),inset_2px_2px_var(--3d-highlight),inset_-3px_-3px_var(--3d-shadow),inset_3px_3px_var(--3d-light)]",
  {
    variants: {
      variant: {
        // Every style draws a button raised and sinks it while held or
        // open; the default style keeps both inside the button's box, so it
        // stands as tall as a field beside it. Its keys are never the white
        // a field is typed into: the primary one is the primary's tint
        // (theme.css, --color-tint), or solid where the primary has no hue
        // to tint with. Held, every key goes darker, as anything pressed
        // does: the tint deepens on light and sinks back toward the card on
        // dark, and an outline key takes the held step. One that stays
        // down, open on its menu, also steps its edge toward the words, so
        // it reads apart from the primary; a press that lets go at once
        // keeps its edge.
        // Under raymond the default button is on the face, never in the
        // highlight colour. Inside a dialog it is the one Enter presses, so
        // it wears the black frame of the window's default, which a
        // disabled one gives up; elsewhere it is a plain push button.
        default:
          "border-primary-key-edge bg-tint bg-linear-to-b from-primary-solid to-primary-solid text-primary-key-ink shadow-raised hover:bg-tint-hover hover:from-primary-solid-hover hover:to-primary-solid-hover active:not-aria-[haspopup]:translate-y-press active:bg-tint-held active:from-primary-solid-held active:to-primary-solid-held active:shadow-pressed aria-expanded:bg-tint-held aria-expanded:from-primary-solid-held aria-expanded:to-primary-solid-held aria-expanded:shadow-pressed raymond:shadow-raised raymond:active:shadow-pressed raymond:[--primary-foreground:var(--foreground)] raymond:[--primary:var(--3d-face)] raymond:in-[[role=dialog],[role=alertdialog]]:not-disabled:[--shadow-raised:inset_0_0_0_1px_var(--foreground),inset_-2px_-2px_var(--3d-dark-shadow),inset_2px_2px_var(--3d-highlight),inset_-3px_-3px_var(--3d-shadow),inset_3px_3px_var(--3d-light)]",
        // Under raymond an outline button is a plain push button: the face,
        // its bevel, no border, and the window text whatever colour the
        // line around it is set in.
        outline:
          "border-key-edge bg-key shadow-raised hover:bg-key-hover hover:text-foreground active:not-aria-[haspopup]:translate-y-press active:bg-key-held active:shadow-pressed aria-expanded:border-key-held-edge aria-expanded:bg-key-held aria-expanded:text-foreground aria-expanded:shadow-pressed raymond:[--background:var(--3d-face)] raymond:[--card:var(--3d-face)] raymond:[--input:transparent] raymond:text-foreground",
        secondary:
          "bg-secondary text-secondary-foreground shadow-raised hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] active:not-aria-[haspopup]:translate-y-press active:shadow-pressed aria-expanded:bg-secondary aria-expanded:text-secondary-foreground aria-expanded:shadow-pressed raymond:bg-(--3d-face) raymond:text-foreground raymond:hover:bg-(--3d-face) raymond:aria-expanded:bg-(--3d-face) raymond:aria-expanded:text-foreground",
        // A ghost button is bare until the pointer comes to it, then a key as
        // an outline button is, and held down it sinks as one does. One that
        // is a link to the page on screen marks it as current. Under raymond a ghost button is a flat toolbar button, as
        // ToolbarButton is: raised a pixel under the pointer, sunk a pixel
        // while held or while its menu is open, and the current page's
        // latched, sunk over the face dithered with its highlight.
        ghost:
          "hover:border-key-edge hover:bg-key hover:text-foreground hover:shadow-raised active:not-aria-[haspopup]:translate-y-press active:bg-key-held active:shadow-pressed aria-expanded:border-key-held-edge aria-expanded:bg-key-held aria-expanded:text-foreground aria-expanded:shadow-pressed aria-[current=page]:bg-muted raymond:hover:shadow-[inset_1px_1px_var(--3d-highlight),inset_-1px_-1px_var(--3d-shadow)] raymond:active:shadow-[inset_1px_1px_var(--3d-shadow),inset_-1px_-1px_var(--3d-highlight)] raymond:aria-expanded:shadow-[inset_1px_1px_var(--3d-shadow),inset_-1px_-1px_var(--3d-highlight)] raymond:aria-[current=page]:bg-(--3d-highlight) raymond:aria-[current=page]:bg-[conic-gradient(var(--3d-face)_25%,transparent_0_50%,var(--3d-face)_0_75%,transparent_0)] raymond:aria-[current=page]:bg-size-[2px_2px] raymond:aria-[current=page]:shadow-[inset_1px_1px_var(--3d-shadow),inset_-1px_-1px_var(--3d-highlight)]",
        // Not bare text-destructive: on its own 10-30% tint that measured
        // 3.2-4.5:1 in 15 of the 19 themes. Mixing 65% of --foreground in
        // clears 4.5:1 in every theme at rest and on hover; the tint keeps the
        // red. test/destructive-contrast.test.ts pins it. Under raymond, as
        // secondary, a plain push button: the wording carries the danger.
        destructive:
          "bg-destructive/10 text-[color-mix(in_oklab,var(--destructive),var(--foreground)_65%)] shadow-raised hover:bg-destructive/20 active:not-aria-[haspopup]:translate-y-press active:shadow-pressed focus-visible:outline-destructive dark:bg-destructive/20 dark:hover:bg-destructive/30 raymond:bg-(--3d-face) raymond:text-foreground raymond:hover:bg-(--3d-face) raymond:focus-visible:outline-ring",
        // Under raymond a link is underlined at rest, as a web view's are.
        link: "text-primary underline-offset-4 hover:underline raymond:underline",
      },
      size: {
        default:
          "h-control gap-1.5 px-2.5 touch:min-w-touch has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-control-xs gap-1 touch:min-w-touch rounded-[min(var(--radius-control),8px)] px-2 text-ui-sm in-data-[slot=button-group]:rounded-control has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-control-sm gap-1 touch:min-w-touch rounded-[min(var(--radius-control),8px)] px-2.5 text-ui-sm in-data-[slot=button-group]:rounded-control has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-control-lg gap-1.5 px-2.5 touch:min-w-touch has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        icon: `size-control touch:[--hit-room:var(--spacing-hit)] ${ICON_ROOM}`,
        "icon-xs": `size-control-xs rounded-[min(var(--radius-control),8px)] in-data-[slot=button-group]:rounded-control [&_svg:not([class*='size-'])]:size-3 touch:[--hit-room:var(--spacing-hit-xs)] ${ICON_ROOM}`,
        "icon-sm": `size-control-sm rounded-[min(var(--radius-control),8px)] in-data-[slot=button-group]:rounded-control [&_svg:not([class*='size-'])]:size-3.5 touch:[--hit-room:var(--spacing-hit-sm)] ${ICON_ROOM}`,
        "icon-lg": `size-control-lg touch:[--hit-room:var(--spacing-hit-lg)] ${ICON_ROOM}`,
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & {
  /**
   * The look: `default` filled in the primary colour, `outline` and
   * `secondary` quieter, `ghost` bare until hovered, `destructive` in the
   * destructive colour, `link` as underlined text.
   */
  variant?: VariantProps<typeof buttonVariants>["variant"];
  /**
   * The height, one of the style's control sizes (`xs`, `sm`, `default`,
   * `lg`); an `icon` size is the square of the same height, for a button
   * that holds only an icon, which it draws as large as the text size does.
   * On a coarse pointer every size keeps its drawn height, with a hit area
   * the touch spacing tall around it. An icon size reserves the rest of that
   * spacing beside it as margin, so two of them side by side never share a
   * tap; a margin given in `className` replaces it on its side. A text size
   * is drawn at least that spacing wide, so a short label shares no tap with
   * its neighbour either.
   */
  size?: VariantProps<typeof buttonVariants>["size"];
  /** Render the single child element (an `<a>`, a router's link) as the button. */
  asChild?: boolean;
}) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
