import { CopyButton } from "@orz/ui/components/copy-button";
import {
  ToolbarButton,
  ToolbarFocusable,
  ToolbarLabel,
  useToolbar,
} from "@orz/ui/components/toolbar";
import { isPlainClick } from "@orz/ui/lib/link";
import { CodeIcon, DownloadIcon, Maximize2Icon } from "lucide-react";
import { type MouseEvent, type ReactNode, useEffect, useState } from "react";

// The commands every block draws from: each fixes its own icon, words, place
// in the bar's order (`priority`) and look, and takes its size from the bar
// it stands in, so a block picks which it carries and nothing else.

export type ContentCopyProps = {
  /**
   * The text as written, or a function that reads it at the press. A function that gives `null`
   * or `undefined` copies nothing.
   */
  text: string | (() => string | null | undefined);
  /**
   * Its name, tooltip and row in the ⋯, for a block whose strings are translated. Default
   * "Copy".
   */
  label?: string;
  /** What a screen reader hears once the text is on the clipboard. Default "Copied". */
  copiedLabel?: string;
};

/**
 * Copy: the text as written, in either view. In a bar it is the last command, and the last to go
 * into the ⋯, being what a block is most often used for; there it copies and toasts. Outside a
 * bar (a block's floating chip) it is a button of its own at the chip's size.
 */
export function ContentCopy({
  text,
  label = "Copy",
  copiedLabel,
}: ContentCopyProps) {
  const inBar = useToolbar() !== null;
  return (
    <CopyButton text={text} copiedLabel={copiedLabel} asChild>
      <ToolbarButton
        type="button"
        size={inBar ? undefined : "icon-xs"}
        aria-label={label}
        tooltip={label}
        priority={1}
      />
    </CopyButton>
  );
}

/**
 * `text` as a file to download or open, while it is mounted; undefined until the first effect,
 * and for undefined text. A blob URL rather than `data:`, because a same-origin blob can be
 * opened top-level in a new tab and `data:` cannot. Made in an effect, not a memo: StrictMode's
 * remount runs the cleanup and would revoke a memoized URL the second mount still renders.
 */
export function useTextFileUrl(text: string | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (text === undefined) {
      setUrl(undefined);
      return;
    }
    const next = URL.createObjectURL(
      new Blob([`${text}\n`], { type: "text/plain;charset=utf-8" }),
    );
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [text]);
  return url;
}

export type ContentDownloadProps = {
  /** The name the file is saved under. */
  name: string;
} & (
  | {
      /** Where the file lives. */
      href: string;
      text?: never;
    }
  | {
      /** Text written into the document, saved as a file of its own. */
      text: string;
      href?: never;
    }
);

/**
 * Download: the file at `href`, or `text` saved as a file. A link, so its context menu and a
 * modified click do what they do for any link. Among the first commands into the ⋯, where it is
 * a link row.
 */
export function ContentDownload({ name, href, text }: ContentDownloadProps) {
  const url = useTextFileUrl(href === undefined ? text : undefined);
  const inBar = useToolbar() !== null;
  return (
    <ToolbarButton
      asChild
      size={inBar ? undefined : "icon-xs"}
      tooltip="Download"
      priority={-1}
    >
      <a href={href ?? url} download={name} aria-label="Download">
        <DownloadIcon />
      </a>
    </ToolbarButton>
  );
}

/**
 * Hands a plain click on a link to `onOpen` rather than the browser; any other click is the
 * browser's. In the ⋯ the row's own select never runs once the click is handled, so the menu is
 * closed here, as a select would, for the viewer to take the focus over.
 */
function useOpenInPlace(onOpen: (() => void) | undefined) {
  const bar = useToolbar();
  return (event: MouseEvent<HTMLElement>) => {
    if (onOpen === undefined || !isPlainClick(event)) return;
    event.preventDefault();
    if (event.currentTarget.getAttribute("role") === "menuitem")
      bar?.closeOverflow();
    onOpen();
  };
}

export type ContentOpenProps = {
  /**
   * The block's own address (`useViewHref`), which a modified or middle click opens in a new tab;
   * without one, a button.
   */
  href?: string;
  /** Opens the block in the viewer. */
  onOpen: () => void;
};

/**
 * Open in the viewer: the block drawn bigger or whole. With an `href`, the link the block's name
 * is, whose plain click opens the viewer. It opens no menu of its own, so it can go into the ⋯
 * like any command.
 */
export function ContentOpen({ href, onOpen }: ContentOpenProps) {
  const inBar = useToolbar() !== null;
  const open = useOpenInPlace(onOpen);
  const size = inBar ? undefined : "icon-xs";
  if (href === undefined || href === "") {
    return (
      <ToolbarButton
        type="button"
        size={size}
        aria-label="Open in the viewer"
        tooltip="Open in the viewer"
        onClick={onOpen}
      >
        <Maximize2Icon />
      </ToolbarButton>
    );
  }
  return (
    <ToolbarButton asChild size={size} tooltip="Open in the viewer">
      <a href={href} aria-label="Open in the viewer" onClick={open}>
        <Maximize2Icon />
      </a>
    </ToolbarButton>
  );
}

export type ContentSourceToggleProps = {
  /** The text as written is showing. */
  on: boolean;
  onToggle: () => void;
};

/**
 * Source: switches a block between what its text draws and the text as written, held down while
 * the text shows. Its name stays the same either way; on a fine pointer short of room its word
 * hides and its tooltip says it. In a bar it goes into the ⋯ after a view's own tools, Download
 * and ⤢, and before Copy: it is how the reader gets at the text Copy copies.
 */
export function ContentSourceToggle({
  on,
  onToggle,
}: ContentSourceToggleProps) {
  const inBar = useToolbar() !== null;
  return (
    <ToolbarButton
      type="button"
      size={inBar ? undefined : "xs"}
      aria-pressed={on}
      onClick={onToggle}
      priority={0.5}
    >
      <CodeIcon />
      <ToolbarLabel>Source</ToolbarLabel>
    </ToolbarButton>
  );
}

export type ContentNameProps = {
  /**
   * The block's own address (`useViewHref`). Without one, or with an empty one, the name is
   * plain text.
   */
  href?: string;
  /** Takes over a plain click on the link: opening the viewer. */
  onOpen?: () => void;
  children: ReactNode;
};

/**
 * A block's name for `ContentHeader`: with an address, a link whose plain click opens the viewer
 * and whose modified or middle click follows it; else plain text. Either carries the whole name
 * in `title`, the header cutting it short.
 */
export function ContentName({ href, onOpen, children }: ContentNameProps) {
  const open = useOpenInPlace(onOpen);
  const title = typeof children === "string" ? children : undefined;
  if (href === undefined || href === "") {
    return <span title={title}>{children}</span>;
  }
  return (
    <ToolbarFocusable link>
      <a
        data-slot="content-frame-link"
        href={href}
        title={title}
        onClick={open}
        // It cuts its own words short, so its box and the focus ring around
        // it end where the words shown do; on touch only along the line,
        // which would cut its hit area off at their height.
        className="relative block truncate text-foreground no-underline outline-none hover:underline focus-visible:rounded-control focus-visible:focus-ring touch:overflow-x-clip touch:overflow-y-visible touch:hit-area-inline"
      >
        {children}
      </a>
    </ToolbarFocusable>
  );
}
