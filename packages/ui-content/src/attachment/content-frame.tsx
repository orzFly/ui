import { ModuleMarker } from "@orz/ui/components/card";
import {
  TITLE_KEEP_CHARS,
  Toolbar,
  ToolbarItem,
  ToolbarItemText,
} from "@orz/ui/components/toolbar";
import { cn } from "@orz/ui/lib/utils";
import * as React from "react";

/**
 * The edge around a block in a document: a ring, and under raymond a sunken well in the window
 * colour, which sets `--background` to it for what is drawn inside.
 */
export function ContentFrame({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="content-frame"
      {...props}
      className={cn(
        "relative overflow-hidden rounded-frame ring-1 ring-border raymond:bg-(--window) raymond:p-0.5 raymond:shadow-sunken raymond:ring-0 raymond:[--background:var(--window)]",
        className,
      )}
    />
  );
}

export type ContentHeaderProps = {
  /** The kind's icon, drawn in the module marker. */
  icon: React.ReactNode;
  /**
   * The block's name: text, or the link or button it is, wrapped in `ToolbarFocusable` (`link`
   * for a link) so the arrow keys reach it, with `relative touch:hit-area-inline` so a finger
   * does and `outline-none focus-visible:focus-ring` so the keyboard's focus shows; the name
   * leaves the ring room where it is cut. Monospace, cut short to fit.
   */
  name?: React.ReactNode;
  /** Shown in place of a name, muted: a fence's language. */
  lang?: string;
  /** A short muted note after the name, such as a size. */
  meta?: React.ReactNode;
  /**
   * The block's commands, as toolbar parts themselves (`ToolbarButton`, `ToolbarItem`, a
   * renderer's title-bar outlet), wrapped in nothing: short of room they go into the header's ⋯.
   * They take the header's colour for its controls, under every style.
   */
  children?: React.ReactNode;
  className?: string;
};

/**
 * A block's header: its marker, name and commands, the one strip every named block takes. It is
 * an `xs` `Toolbar` named by the block's name, which keeps its first `TITLE_KEEP_CHARS`
 * characters while the commands give way by the toolbar's rules.
 */
export function ContentHeader({
  icon,
  name,
  lang,
  meta,
  children,
  className,
}: ContentHeaderProps) {
  const nameId = React.useId();
  const named = name !== undefined || (lang !== undefined && lang !== "");
  return (
    <Toolbar
      size="xs"
      pane={false}
      data-slot="content-header"
      aria-labelledby={named ? nameId : undefined}
      // On touch as tall as a hit area, since the frame clips; its buttons'
      // own margins leave the room at its end. Under raymond a band of the
      // face along the top of the well. A ghost button takes the colour it
      // sits in until hovered: muted on the strip, the text colour on
      // raymond's face.
      className={cn(
        "min-h-row border-b bg-muted py-0.5 pr-1 pl-2 text-ui-sm text-muted-foreground select-none touch:min-h-touch raymond:border-b-0 raymond:bg-(--3d-face) raymond:text-foreground",
        className,
      )}
    >
      <ToolbarItem flex keepChars={TITLE_KEEP_CHARS} className="gap-2 pe-1.5">
        <ModuleMarker icon={icon} />
        {name !== undefined ? (
          <ToolbarItemText
            id={nameId}
            // Cut at its height, it would cut off a link's or a button's hit
            // area there; the header is as tall as one. Its padding is room
            // inside the cut for a focused link's or button's ring, and the
            // margin gives that room back to the row.
            className="-m-(--ring-room) p-(--ring-room) font-mono text-foreground [--ring-room:calc(var(--focus-offset)+var(--focus-width))] touch:overflow-x-clip touch:overflow-y-visible"
          >
            {name}
          </ToolbarItemText>
        ) : (
          named && (
            <ToolbarItemText
              id={nameId}
              className="font-mono text-muted-foreground"
            >
              {lang}
            </ToolbarItemText>
          )
        )}
        {meta !== undefined && (
          <span className="shrink-0 text-muted-foreground">{meta}</span>
        )}
      </ToolbarItem>
      {children}
    </Toolbar>
  );
}
