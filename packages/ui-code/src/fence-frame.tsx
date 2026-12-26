import "#base/fence-frame.css";
import "#look/fence-frame.css";
import { ModuleMarker } from "@orz/ui/components/card";
import { slotOf } from "@orz/ui/names";
import {
  ContentCollapse,
  ContentCollapseBody,
  ContentCopy,
  ContentDownload,
  ContentFrame,
  ContentHeader,
  ContentName,
  ContentOpen,
  iconFor,
} from "@orz/ui-content/attachment";
import { clsx } from "clsx";
import { createContext, type ReactNode, useContext } from "react";
import { partClass } from "./names.ts";

/** Lines past which a code block in a document is cut at the shared cap, behind Show all. */
export const FENCE_COLLAPSE_LINES = 30;

const InFrameContext = createContext(false);

/**
 * Whether this is drawn inside a `FenceFrame`'s content: a code view there leaves the frame, the
 * copy and the box to it.
 */
export function useInFenceFrame(): boolean {
  return useContext(InFrameContext);
}

/** What an untitled block shows in place of a name: its tag as written, or `text` without one. */
function tagOf(lang: string | undefined): string {
  return lang === undefined || lang === "" ? "text" : lang;
}

const FRAME = partClass("fence-frame");
const TOOLS = partClass("fence-tools");
const LANG = partClass("fence-lang");

/**
 * The strip of a block whose one command is Copy. It is no `Toolbar`: with one command there is
 * nothing to rove or give up to a ⋯, and a page holds dozens of these.
 */
function FenceStrip({ text, lang }: { text: string; lang?: string }) {
  const Icon = iconFor({ inline: { lang } });
  return (
    <div data-slot={slotOf("fence-tools")} className={TOOLS}>
      <ModuleMarker icon={<Icon />} />
      <span data-slot={slotOf("fence-lang")} className={LANG}>
        {tagOf(lang)}
      </span>
      <ContentCopy text={text} />
    </div>
  );
}

export type FenceFrameProps = {
  /** What Copy and Download hand over: the block as written. Without it, neither. */
  text?: string;
  /** The block's tag as written: its name without a `title`, and what picks its marker. */
  lang?: string;
  /** A filename: the header's name, with a Download of `text` saved under it. */
  title?: string;
  /**
   * The address of the file the block is (`useViewHref`). Given, the `title` and ⤢ are links to
   * it, whose plain click runs `onOpen`; a modified or middle click follows the link.
   */
  href?: string;
  /** Where the file's bytes live: Download saves them, rather than `text`, under the `title`. */
  downloadUrl?: string;
  /** The marker's icon. Default: the one the tag, or the title's extension, calls for. */
  icon?: ReactNode;
  /** A short muted note after the name, such as a one-file patch's counts. */
  meta?: ReactNode;
  /**
   * Cuts a long block at the shared cap, with a bar that shows the rest. `true` (a count known
   * up front): from the first frame, the bar naming `text`'s line count. `"measure"`: once the
   * content proves taller than 1.5 times the cap.
   */
  collapsible?: boolean | "measure";
  /**
   * Opens the block in the viewer: from ⤢ in the header, and from a plain click on a linked name.
   */
  onOpen?: () => void;
  /**
   * Sends the cut bar to the viewer rather than expanding in place, for a block the viewer draws
   * better than the page does, such as a patch. Text that reads in place leaves it unset.
   */
  openOnCut?: () => void;
  /** The view's own commands, before Download, ⤢ and Copy. */
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
};

/**
 * A code block's frame: the block code lies on with a groove round it, and the header every block
 * takes, with its marker, its name (the `title`, else its tag) and its commands in the one order:
 * `actions`, Download, ⤢, Copy. A block whose one command is Copy has a chip over its corner in
 * place of the header where the pointer hovers, and the header elsewhere. The content is the
 * children's alone, with no padding or fill of its own, so a highlighted block, a diagram or a diff
 * sits in it on its own terms; a code view inside reads `useInFenceFrame` and leaves the frame and
 * Copy to it.
 */
export function FenceFrame({
  text,
  lang,
  title,
  href,
  downloadUrl,
  icon,
  meta,
  collapsible = false,
  onOpen,
  openOnCut,
  actions,
  className,
  children,
}: FenceFrameProps) {
  const headed =
    title !== undefined ||
    icon !== undefined ||
    actions !== undefined ||
    onOpen !== undefined;
  const Marker = iconFor({ inline: { lang, title } });
  return (
    <ContentFrame
      data-slot={slotOf("fence-frame")}
      className={clsx(FRAME, className)}
    >
      <ContentCollapse
        collapse={collapsible}
        onOpen={openOnCut}
        lines={
          collapsible === true && text !== undefined
            ? text.split("\n").length
            : undefined
        }
      >
        {headed ? (
          <ContentHeader
            icon={icon ?? <Marker />}
            name={
              title !== undefined && href !== undefined ? (
                <ContentName href={href} onOpen={onOpen}>
                  {title}
                </ContentName>
              ) : (
                title
              )
            }
            lang={title === undefined ? tagOf(lang) : undefined}
            meta={meta}
          >
            {actions}
            {title !== undefined &&
              (downloadUrl !== undefined ? (
                <ContentDownload name={title} href={downloadUrl} />
              ) : (
                text !== undefined && (
                  <ContentDownload name={title} text={text} />
                )
              ))}
            {onOpen !== undefined && (
              <ContentOpen href={href} onOpen={onOpen} />
            )}
            {text !== undefined && <ContentCopy text={text} />}
          </ContentHeader>
        ) : (
          text !== undefined && <FenceStrip text={text} lang={lang} />
        )}
        <InFrameContext.Provider value={true}>
          {/* Cut here rather than through the code view's className: a view
              virtualizes against its own box, so this way every line stays
              in the DOM and find in page still reaches a line past the cut. */}
          <ContentCollapseBody>{children}</ContentCollapseBody>
        </InFrameContext.Provider>
      </ContentCollapse>
    </ContentFrame>
  );
}
