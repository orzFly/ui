import { ModuleMarker } from "@orz/ui/components/card";
import { Frame, FrameBar } from "@orz/ui/components/frame";
import {
  TITLE_KEEP_CHARS,
  ToolbarItem,
  ToolbarItemText,
  ToolbarSpacer,
} from "@orz/ui/components/toolbar";
import { cn } from "@orz/ui/lib/utils";
import * as React from "react";

/**
 * The edge around a block in a document: a `Frame`, whose lid is its `ContentHeader` and whose
 * foot is its cut bar; the content runs edge to edge between them. Under raymond a sunken well in
 * the window colour, handed down as the ground; a block with a ground of its own, such as a
 * terminal's, sets it under `raymond:` too, or the well's colour wins.
 */
export function ContentFrame({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <Frame
      data-slot="content-frame"
      {...props}
      className={cn(
        "raymond:bg-(--window) raymond:p-0.5 raymond:shadow-sunken raymond:ring-0 raymond:[--background:var(--window)]",
        className,
      )}
    />
  );
}

export type ContentHeaderProps = {
  /** The kind's icon, drawn in the module marker. */
  icon: React.ReactNode;
  /**
   * The block's name: text, which carries its whole value in `title`, or a `ContentName`, the
   * link to the block. Anything else that takes the focus is wrapped in `ToolbarFocusable`
   * (`link` for a link) so the arrow keys reach it, with `relative touch:hit-area-inline` so a
   * finger does and `outline-none focus-visible:focus-ring` so the keyboard's focus shows; the
   * name leaves the ring room where it is cut. Cut short to fit.
   */
  name?: React.ReactNode;
  /**
   * Whether the name is set in monospace, as a file name or a title written as one is. `false`
   * for an author's own words, such as a recording's title. Default `true`.
   */
  mono?: boolean;
  /** Shown in place of a name, muted: a fence's tag as written. */
  lang?: string;
  /** A short muted note after the name, such as a size. */
  meta?: React.ReactNode;
  /**
   * The header's name for assistive technology where it shows neither a name nor a tag, as a
   * comparison of two untitled pictures does.
   */
  "aria-label"?: string;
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
 * its frame's lid, a `FrameBar`, named by the block's name, which keeps its first
 * `TITLE_KEEP_CHARS` characters while the commands give way by the toolbar's rules.
 */
export function ContentHeader({
  icon,
  name,
  mono = true,
  lang,
  meta,
  "aria-label": label,
  children,
  className,
}: ContentHeaderProps) {
  const nameId = React.useId();
  const named = name !== undefined || (lang !== undefined && lang !== "");
  return (
    <FrameBar
      data-slot="content-header"
      aria-labelledby={named ? nameId : undefined}
      aria-label={named ? undefined : label}
      // Under raymond a band of the face along the top of the well. A ghost
      // button takes the colour it sits in until hovered: muted on the band,
      // the text colour on raymond's face.
      className={cn(
        "raymond:border-b-0 raymond:bg-(--3d-face) raymond:text-foreground raymond:shadow-none",
        className,
      )}
    >
      {/* With no words to cut, the item is as wide as its marker, which the
          bar then counts, and the room after it is a spacer's: a flexible
          item with no text counts as nothing, and the bar would draw its
          commands over the marker rather than fold them. */}
      <ToolbarItem
        flex={named}
        keepChars={named ? TITLE_KEEP_CHARS : undefined}
        className="gap-2 pe-1.5"
      >
        <ModuleMarker icon={icon} />
        {name !== undefined ? (
          <ToolbarItemText
            id={nameId}
            title={typeof name === "string" ? name : undefined}
            // Cut at its height, it would cut off a link's or a button's hit
            // area there; the header is as tall as one. Its padding is room
            // inside the cut for a focused link's or button's ring, and the
            // margin gives that room back to the row.
            className={cn(
              "-m-(--ring-room) p-(--ring-room) font-semibold text-foreground [--ring-room:calc(var(--focus-offset)+var(--focus-width))] touch:overflow-x-clip touch:overflow-y-visible",
              mono && "font-mono",
            )}
          >
            {name}
          </ToolbarItemText>
        ) : (
          named && (
            // A tag stands in for a name the block does not have, so it
            // reads quieter than one.
            <ToolbarItemText
              id={nameId}
              className="font-mono font-normal text-muted-foreground"
            >
              {lang}
            </ToolbarItemText>
          )
        )}
        {meta !== undefined && (
          <span className="shrink-0 text-muted-foreground tabular-nums">
            {meta}
          </span>
        )}
      </ToolbarItem>
      {!named && <ToolbarSpacer />}
      {children}
    </FrameBar>
  );
}
