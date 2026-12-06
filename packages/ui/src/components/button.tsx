import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type * as React from "react";

import { cn } from "../lib/utils.ts";

// On touch every size of a key is drawn a field's height (theme.css,
// `field-touch`), which a field takes there for its 16px text, so a button
// lines up with the field beside it under every style; a link, words on a
// line, keeps its own. Its hit area is the touch spacing P (`hit-area`). An
// icon button is that height square and reserves the rest of P as margin,
// half on each side, so a row or a toolbar of them needs no touch spacing of
// its own and is as wide as at its own size. Only the room's value
// (`--hit-room`) is set on touch, and the margin reads it on any pointer, so
// a caller's margin, which places the button (`ml-auto` pushing it to a
// bar's end), replaces the room on that side rather than losing to a touch:
// rule. In a button group the faces join, and margin would part them: there
// the button is drawn P wide instead. A text button's width is its words',
// which CSS cannot read to leave the rest of P beside it, so a short one is
// drawn P wide.
const ICON_ROOM =
  "mx-(--hit-room) in-data-[slot=button-group]:mx-0 in-data-[slot=button-group]:touch:min-w-touch";
/**
 * A button inside a field's well (a search's clear button, a password's
 * eye): on touch it keeps an `xs` icon button's size and room, which the
 * field, a field's height, holds inside its border. Given in `className`
 * after a size, it replaces the size every button takes on touch.
 */
const BUTTON_IN_FIELD =
  "touch:size-control-xs touch:[--hit-room:var(--spacing-hit-xs)]";

// The secondary button ranks between the primary, solid, and an outline key,
// grey: the primary's tint, edged in it, its words the primary's ink
// (theme.css, --color-tint-edge). It steps as a key does, through more of
// the primary under the pointer and more again held down (on dark, back
// toward the card), and open on its menu it stays held, its edge a step
// further into the primary. Under raymond a plain push button.
const SECONDARY =
  "border-tint-edge bg-tint text-tint-ink shadow-raised hover:bg-tint-hover active:not-aria-[haspopup]:translate-y-press active:bg-tint-held active:shadow-pressed aria-expanded:border-tint-held-edge aria-expanded:bg-tint-held aria-expanded:shadow-pressed raymond:bg-(--3d-face) raymond:text-foreground raymond:hover:bg-(--3d-face) raymond:aria-expanded:bg-(--3d-face) raymond:aria-expanded:text-foreground";

// An intent stands a status colour in for the primary, so every look that
// draws in the primary draws in it instead: solid, the tint, a link.
const INTENT = {
  success: "[--primary:var(--success)]",
  warning: "[--primary:var(--warning)]",
  danger: "[--primary:var(--destructive)]",
} as const;
const INTENTS = Object.keys(INTENT) as (keyof typeof INTENT)[];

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
        // a field is typed into: the primary one is the primary itself,
        // reversed (theme.css, --color-primary-hover), which a tint of it
        // could not stand apart from the page in every palette. Held, every
        // key goes darker, as anything pressed does, and an outline key
        // takes the held step. One that stays
        // down, open on its menu, also steps its edge toward the words, so
        // it reads apart from the primary; a press that lets go at once
        // keeps its edge.
        // Under raymond the default button is on the face, never in the
        // highlight colour. Inside a dialog it is the one Enter presses, so
        // it wears the black frame of the window's default, which a
        // disabled one gives up; elsewhere it is a plain push button.
        default:
          "bg-primary text-primary-foreground shadow-raised hover:bg-primary-hover active:not-aria-[haspopup]:translate-y-press active:bg-primary-held active:shadow-pressed aria-expanded:bg-primary-held aria-expanded:shadow-pressed raymond:shadow-raised raymond:active:shadow-pressed raymond:[--primary-foreground:var(--foreground)] raymond:[--primary:var(--3d-face)] raymond:in-[[role=dialog],[role=alertdialog]]:not-disabled:[--shadow-raised:inset_0_0_0_1px_var(--foreground),inset_-2px_-2px_var(--3d-dark-shadow),inset_2px_2px_var(--3d-highlight),inset_-3px_-3px_var(--3d-shadow),inset_3px_3px_var(--3d-light)]",
        // Under raymond an outline button is a plain push button: the face,
        // its bevel, no border, and the window text whatever colour the
        // line around it is set in.
        outline:
          "border-key-edge bg-key shadow-raised hover:bg-key-hover hover:text-foreground active:not-aria-[haspopup]:translate-y-press active:bg-key-held active:shadow-pressed aria-expanded:border-key-held-edge aria-expanded:bg-key-held aria-expanded:text-foreground aria-expanded:shadow-pressed raymond:[--background:var(--3d-face)] raymond:[--card:var(--3d-face)] raymond:[--input:transparent] raymond:bg-(--3d-face) raymond:text-foreground raymond:hover:bg-(--3d-face) raymond:aria-expanded:bg-(--3d-face)",
        secondary: SECONDARY,
        // A ghost button is bare until the pointer comes to it, then a key as
        // an outline button is, and held down it sinks as one does. One that
        // stays on (`aria-pressed`) is the held key at rest, so no caller
        // draws it; Tailwind writes aria-* after hover:, so it stays held
        // under the pointer. One that is a link to the page on screen marks
        // it as current. Under raymond a ghost button is a flat toolbar
        // button, as ToolbarButton is: raised a pixel under the pointer, sunk
        // a pixel while held or while its menu is open, and the current
        // page's latched, sunk over the face dithered with its highlight.
        ghost:
          "hover:border-key-edge hover:bg-key hover:text-foreground hover:shadow-raised active:not-aria-[haspopup]:translate-y-press active:bg-key-held active:shadow-pressed aria-expanded:border-key-held-edge aria-expanded:bg-key-held aria-expanded:text-foreground aria-expanded:shadow-pressed aria-pressed:pressed-cue aria-[current=page]:bg-muted raymond:hover:shadow-[inset_1px_1px_var(--3d-highlight),inset_-1px_-1px_var(--3d-shadow)] raymond:active:shadow-[inset_1px_1px_var(--3d-shadow),inset_-1px_-1px_var(--3d-highlight)] raymond:aria-expanded:shadow-[inset_1px_1px_var(--3d-shadow),inset_-1px_-1px_var(--3d-highlight)] raymond:aria-[current=page]:bg-(--3d-highlight) raymond:aria-[current=page]:bg-[conic-gradient(var(--3d-face)_25%,transparent_0_50%,var(--3d-face)_0_75%,transparent_0)] raymond:aria-[current=page]:bg-size-[2px_2px] raymond:aria-[current=page]:shadow-[inset_1px_1px_var(--3d-shadow),inset_-1px_-1px_var(--3d-highlight)]",
        // The secondary button in the danger intent, so a tint of a status
        // colour is drawn one way, ranked as the secondary is; its words
        // keep more of the red than the foreground mixed into it before
        // did, and read on it in every palette as the tint's do
        // (test/intent-contrast.test.ts). Under raymond, as secondary, a
        // plain push button: the wording carries the danger.
        destructive: `${SECONDARY} ${INTENT.danger}`,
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
      intent: INTENT,
    },
    compoundVariants: [
      {
        variant: ["default", "outline", "secondary", "ghost", "destructive"],
        size: ["default", "xs", "sm", "lg"],
        className: "touch:h-field-touch",
      },
      {
        variant: ["default", "outline", "secondary", "ghost", "destructive"],
        size: ["icon", "icon-xs", "icon-sm", "icon-lg"],
        className:
          "touch:size-field-touch touch:[--hit-room:var(--spacing-hit-field)]",
      },
      // A status colour brings no foreground of its own, and the primary's
      // may not read on it (Prohibitorum Citrus's dark ink on its red): the words are
      // reversed out of the colour itself.
      { variant: "default", intent: INTENTS, className: "text-reversed" },
      // Neither key draws the primary, so neither draws the intent's colour
      // as a fill: an outline key stays grey, a bare one bare. Its icon
      // takes the colour, and its words the colour's ink, the tint's words,
      // which read on a key where the colour itself falls short.
      {
        variant: ["outline", "ghost"],
        intent: INTENTS,
        className:
          "text-tint-ink hover:text-tint-ink aria-expanded:text-tint-ink [&_svg]:text-primary",
      },
    ],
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
  intent,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & {
  /**
   * The look: `default` filled in the primary colour, `secondary` a tint of
   * it, edged in it, `outline` a grey key, `ghost` bare until hovered,
   * `link` as underlined text. `destructive` is `secondary` in the `danger`
   * intent.
   */
  variant?: VariantProps<typeof buttonVariants>["variant"];
  /**
   * A status colour in place of the primary: `success`, `warning`, or
   * `danger` (the palette's destructive). `default` is filled with it, its
   * words reversed out of it; `secondary` is its tint; `outline` and
   * `ghost` keep their own look, the icon in the colour and the words in
   * its ink; `link` is written in it.
   */
  intent?: VariantProps<typeof buttonVariants>["intent"];
  /**
   * The height, one of the style's control sizes (`xs`, `sm`, `default`,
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
      data-intent={intent ?? undefined}
      className={cn(buttonVariants({ variant, size, intent, className }))}
      {...props}
    />
  );
}

export { BUTTON_IN_FIELD, Button, buttonVariants };
