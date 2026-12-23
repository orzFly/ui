import "#base/content-frame.css";
import "#look/content-frame.css";
import { ModuleMarker } from "@orz/ui/components/card";
import { Frame, FrameBar } from "@orz/ui/components/frame";
import {
  TITLE_KEEP_CHARS,
  ToolbarItem,
  ToolbarItemText,
  ToolbarSpacer,
} from "@orz/ui/components/toolbar";
import { slotOf } from "@orz/ui/names";
import { clsx } from "clsx";
import * as React from "react";
import { partClass } from "../names.ts";

const HEADING = partClass("content-frame-heading");
const NAME = partClass("content-frame-name");
const TAG = partClass("content-frame-tag");
const META = partClass("content-frame-meta");

/**
 * The edge around a block in a document: a `Frame`, whose lid is its `ContentHeader` and whose
 * foot is its cut bar; the content runs edge to edge between them.
 */
export function ContentFrame(props: React.ComponentProps<"div">) {
  return <Frame data-slot={slotOf("content-frame")} {...props} />;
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
   * They take the header's colour for its controls.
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
      data-slot={slotOf("content-header")}
      aria-labelledby={named ? nameId : undefined}
      aria-label={named ? undefined : label}
      className={clsx(partClass("content-header"), className)}
    >
      {/* With no words to cut, the item is as wide as its marker, which the
          bar then counts, and the room after it is a spacer's: a flexible
          item with no text counts as nothing, and the bar would draw its
          commands over the marker rather than fold them. */}
      <ToolbarItem
        flex={named}
        keepChars={named ? TITLE_KEEP_CHARS : undefined}
        className={HEADING}
      >
        <ModuleMarker icon={icon} />
        {name !== undefined ? (
          <ToolbarItemText
            id={nameId}
            title={typeof name === "string" ? name : undefined}
            data-mono={mono ? "" : undefined}
            className={NAME}
          >
            {name}
          </ToolbarItemText>
        ) : (
          named && (
            <ToolbarItemText id={nameId} className={TAG}>
              {lang}
            </ToolbarItemText>
          )
        )}
        {meta !== undefined && (
          <span data-slot={slotOf("content-frame-meta")} className={META}>
            {meta}
          </span>
        )}
      </ToolbarItem>
      {!named && <ToolbarSpacer />}
      {children}
    </FrameBar>
  );
}
