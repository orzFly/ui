import "#base/document-card.css";
import "#look/document-card.css";
import { slotOf } from "@orz/ui/names";
import { type ComponentType, Fragment, type ReactNode } from "react";
import { partClass } from "../names.ts";
import {
  ContentTitleBar,
  ContentTitleBarOutlet,
  useContentTitleBarMeta,
  useContentTitleBarSlot,
} from "../title-bar.tsx";
import type { ContentSource } from "../types.ts";
import type { ContentView } from "../view.ts";
import { ContentCollapse, ContentCollapseBody } from "./content-collapse.tsx";
import {
  ContentDownload,
  ContentName,
  ContentOpen,
} from "./content-commands.tsx";
import { ContentFrame, ContentHeader } from "./content-frame.tsx";
import { fileIcon } from "./icon.ts";

const BODY = partClass("document-card-body");

/**
 * What a card's body will be once it has come: `"cut"`, longer than the card shows, or `"view"`, a
 * view as tall as the cut that scrolls in itself.
 */
export type DocumentCardWait = "cut" | "view";

export type DocumentCardProps = {
  name: string;
  /** Default: `fileIcon({ name })`. */
  icon?: ComponentType<{ className?: string }>;
  /**
   * Short muted note next to the name (e.g. a size). A renderer lent the header adds its own
   * after it (`ContentTitleBarMeta`).
   */
  meta?: ReactNode;
  /**
   * The app's own header commands, standing after the body's and before Download: toolbar parts
   * themselves (`ToolbarButton`, `ToolbarItem`, …), wrapped in nothing, so they go into the
   * header's ⋯ when short of room. A small piece that never moves (a version's `Badge`) may stand
   * as it is.
   */
  headerActions?: ReactNode;
  /**
   * The source the body draws, when its renderer may put controls in the header
   * (`useContentTitleBar`) and lend it the text to copy (`ContentTitleBarCopy`). The controls sit
   * after the name, before `headerActions`; Copy is the header's last command.
   */
  titleBarFor?: ContentSource;
  /**
   * The document's own address (`useViewHref`). Given, the name and ⤢ are links to it, whose plain
   * click runs `onExpand`; without it the name is plain text.
   */
  href?: string;
  downloadUrl?: string;
  /**
   * Opens the full document, in the view the card shows: the one its body reports
   * (`useContentView`), undefined when it reports none. Without it the card draws no expand
   * controls.
   */
  onExpand?: (options: { view?: ContentView }) => void;
  /**
   * Opens the document from a plain click on its name alone, for a card with nothing drawn to
   * show bigger (a file waiting to be asked for), so no ⤢ is added. `onExpand` wins when both are
   * given. Only a linked name (`href`) takes it.
   */
  onOpenName?: () => void;
  /**
   * The body's line count, given where it shows its text line for line: the bar that shows the
   * rest in place names it.
   */
  lines?: number;
  /**
   * What the body will be, where that is known before it has come: while it holds a
   * `ContentLoading`, the card is as tall as it will be with that. Without it the wait is as tall
   * as its three lines.
   */
  wait?: DocumentCardWait;
  className?: string;
  children: ReactNode;
};

/**
 * A bordered card with a filename header and a body cut at the shared cap, whose bar opens
 * `onExpand` (the viewer) or, without it, shows the rest in place. Generic on purpose: an
 * attachment embed puts the drawn file in it, and an app can put anything else there, with
 * version chips or review state in `headerActions`.
 *
 * The body keeps a padding around what it holds, except around a renderer whose root carries
 * `data-content-flush`, a view that fills the frame edge to edge.
 */
export function DocumentCard({
  name,
  icon,
  meta,
  headerActions,
  titleBarFor,
  href,
  downloadUrl,
  onExpand,
  onOpenName,
  lines,
  wait,
  className,
  children,
}: DocumentCardProps) {
  const slot = useContentTitleBarSlot();
  const notes = useContentTitleBarMeta(slot);
  const Icon = icon ?? fileIcon({ name });
  const lent = titleBarFor !== undefined;
  const metas =
    meta === undefined || meta === null
      ? notes
      : [["own", meta] as const, ...notes];
  // Read at the click: what the body shows then is what opens.
  const expand =
    onExpand === undefined
      ? undefined
      : () => onExpand({ view: slot.viewSnapshot() });

  return (
    <ContentFrame className={className}>
      <ContentCollapse collapse="measure" onOpen={expand} lines={lines}>
        <ContentHeader
          icon={<Icon />}
          name={
            <ContentName href={href} onOpen={expand ?? onOpenName}>
              {name}
            </ContentName>
          }
          meta={
            notes.length === 0
              ? meta
              : metas.map(([key, note], i) => (
                  <Fragment key={key}>
                    {i > 0 && " · "}
                    {note}
                  </Fragment>
                ))
          }
        >
          {lent && <ContentTitleBarOutlet slot={slot} />}
          {headerActions}
          {downloadUrl !== undefined && (
            <ContentDownload name={name} href={downloadUrl} />
          )}
          {expand && <ContentOpen href={href} onOpen={expand} />}
          {lent && <ContentTitleBarOutlet slot={slot} part="copy" />}
        </ContentHeader>
        <ContentCollapseBody>
          <div
            data-slot={slotOf("document-card-body")}
            data-wait={wait}
            className={BODY}
          >
            {lent ? (
              <ContentTitleBar source={titleBarFor} slot={slot}>
                {children}
              </ContentTitleBar>
            ) : (
              children
            )}
          </div>
        </ContentCollapseBody>
      </ContentCollapse>
    </ContentFrame>
  );
}
