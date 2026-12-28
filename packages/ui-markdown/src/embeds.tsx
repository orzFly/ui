import "#base/markdown.css";
import "#look/markdown.css";
import { LinkChip } from "@orz/ui/components/link-chip";
import { slotOf } from "@orz/ui/names";
import {
  Content,
  type ContentSource,
  isImageFile,
  useContentDisplayOf,
} from "@orz/ui-content";
import {
  AttachmentLink,
  DeletedAttachmentMark,
  type FileSource,
  fileIcon,
  ImagePlace,
  MissingAttachmentMark,
  PendingAttachmentMark,
} from "@orz/ui-content/attachment";
import { clsx } from "clsx";
import type { Element, ElementContent, Root } from "hast";
import type { ComponentType, ReactNode } from "react";
import { isSoftBreak } from "./lib/markdown-processor.ts";
import { isPairImage } from "./lib/rehype-image-pairs.ts";
import { partClass } from "./names.ts";
import type { ElementProps, MarkdownPlugin } from "./plugin.ts";
import {
  type FileLinkOptions,
  type FileResolver,
  looked,
  lookupOf,
  markName,
} from "./resolver.ts";

type DisplayOf = ReturnType<typeof useContentDisplayOf>;

const PARAGRAPH = partClass("markdown-paragraph");
const EMBED = partClass("markdown-embed");

/**
 * Marks an `<img>` inside a link, as React hands it to an `img` override: `alone` when the image
 * is all the link holds, and so the link's only name.
 */
const LINKED_ATTR = "data-linked-image";

/**
 * Marks an `<img>` whose parent can hold a block once the wrappers below make room: a `<p>`, which
 * becomes the `markdown-paragraph` part, a tight `<li>`, and a table cell. The parents are an
 * allowlist: any other (emphasis, a heading, a link, a plugin's own phrasing) holds text alone.
 *
 * Both marks are set by a final pass, after every plugin's own: a pass listed after the embeds may
 * add an image or move one, and it is marked where it ends up (UI-437).
 */
const ROOM_ATTR = "data-embed-room";
const ROOM_PARENTS = new Set(["p", "li", "td", "th"]);

function rehypeLinkedImages() {
  const visit = (parent: Root | Element, linked: boolean): void => {
    const room = parent.type === "element" && ROOM_PARENTS.has(parent.tagName);
    for (const child of parent.children) {
      if (child.type !== "element") continue;
      if (child.tagName === "img") {
        if (linked) child.properties.dataLinkedImage = "";
        if (room) child.properties.dataEmbedRoom = "";
      }
      visit(child, linked || child.tagName === "a");
      if (child.tagName === "a") {
        const image = soleImage(child);
        if (image !== undefined) image.properties.dataLinkedImage = "alone";
      }
    }
  };
  return (tree: Root) => visit(tree, false);
}

/** The `<img>` a link holds, when it holds nothing else but whitespace. */
function soleImage(link: Element): Element | undefined {
  const kids = link.children.filter(
    (child) => !(child.type === "text" && child.value.trim() === ""),
  );
  const [only] = kids;
  return kids.length === 1 && only?.type === "element" && only.tagName === "img"
    ? only
    : undefined;
}

export type MarkdownEmbedsOptions = FileResolver & FileLinkOptions;

type ImageProps = ElementProps<"img">;

/**
 * Draws a markdown image through `@orz/ui-content` when its address resolves to a source some
 * registered renderer accepts, such as `![spec](attachment-address)` resolving to a markdown file.
 * A file no renderer accepts is an `AttachmentLink`, unless it is an image, which stays the
 * markdown's own `<img>`. A file `resolve` marks `deleted` is a `DeletedAttachmentMark` instead.
 * An image file inside a link stays a plain image of the file, and a click on it is the link's.
 * A source with `dimensions` holds the image's place until it arrives (`ImagePlace`).
 * A file drawn as a block where the markdown holds only text, in emphasis, a heading or a link, is
 * an `AttachmentLink`, and inside a link the same chip with no link of its own. `action` gives each
 * `AttachmentLink` its own, as it does those `attachmentLinks` draws.
 *
 * With `useSource`, the file is drawn as the app knows it: marked `pending` for the renderers
 * while the lookup runs, a `MissingAttachmentMark` when there is no such file, a
 * `DeletedAttachmentMark` when it was deleted. Whether a paragraph is a `<p>` is still decided by
 * `resolve` alone, so an answer arriving rebuilds nothing around the embed.
 *
 * Returns a new plugin on every call, so memoise the call along with the rest of the plugin list.
 */
export function markdownEmbeds({
  resolve,
  useSource,
  action,
}: MarkdownEmbedsOptions): MarkdownPlugin {
  const useLookup = lookupOf(useSource);
  const sourceOf = (src: unknown): ContentSource | null =>
    typeof src === "string" ? resolve(src) : null;

  /**
   * Whether `resolve`'s source for an image is drawn as a block. Answered from the markdown,
   * `resolve` and the renderers' synchronous `accepts`, never from loaded data: an element type
   * that flipped when data arrived would unmount and rebuild the whole paragraph (T-60).
   */
  const isBlockSource = (source: ContentSource, displayOf: DisplayOf) =>
    // A deleted file is an inline mark, whatever would draw it.
    !(source.kind === "file" && source.deleted) &&
    displayOf(source, "document") === "block";

  /** Whether a paragraph's child is an image drawn as a block. */
  const isBlockEmbed = (child: ElementContent, displayOf: DisplayOf) => {
    if (child.type !== "element" || child.tagName !== "img") return false;
    const source = sourceOf(child.properties.src);
    return source !== null && isBlockSource(source, displayOf);
  };

  /**
   * An image `resolve` turned into a source, drawn as the app knows it. Its own component, so
   * the lookup is a hook of the element that draws the address, and the paragraph around it
   * calls none.
   */
  function ResolvedEmbed({
    href,
    resolved,
    linked,
    namesLink,
    room,
    node,
    props,
    Next,
  }: {
    href: string;
    resolved: ContentSource;
    linked: boolean;
    /** The image is all the link around it holds. */
    namesLink: boolean;
    /** The markdown holds room for a block where the image stands. */
    room: boolean;
    node: ImageProps["node"];
    props: Omit<ImageProps, "node">;
    Next: ComponentType<ImageProps>;
  }) {
    const displayOf = useContentDisplayOf();
    const look = looked(useLookup(href, resolved), resolved);
    const { className } = props;
    if (look.state === "missing") {
      return (
        <MissingAttachmentMark
          name={markName(resolved, href)}
          className={className}
        />
      );
    }
    if (look.state === "deleted") {
      return (
        <DeletedAttachmentMark name={look.source.name} className={className} />
      );
    }
    const { source } = look;
    const display = displayOf(source, "document");
    if (display === null) {
      // An <img> of a file that is no image is a broken picture: the file
      // nothing draws is a link to it, as `<Content>` draws one (UI-298).
      if (source.kind === "file" && !isImageFile(source)) {
        return (
          <FileLink
            file={source}
            linked={linked}
            action={action}
            className={className}
          />
        );
      }
      return (
        <ImagePlace
          src={href}
          dimensions={source.kind === "file" ? source.dimensions : undefined}
        >
          {(placed) => <Next node={node} {...props} {...placed} />}
        </ImagePlace>
      );
    }
    if (linked && source.kind === "file" && isImageFile(source)) {
      // The image renderer draws a link of its own, which a link cannot
      // hold (UI-249).
      const { url, dimensions } = source;
      const pending = look.state === "pending";
      if (pending && (url === undefined || dimensions === undefined)) {
        return (
          <PendingAttachmentMark
            file={source}
            link={false}
            className={className}
          />
        );
      }
      if (url !== undefined) {
        // The author's alt, an empty one included (UI-299), unless it would
        // leave the link around the image with no name.
        const alt = namesLink
          ? props.alt || source.name
          : (props.alt ?? source.name);
        return (
          <ImagePlace
            src={pending ? undefined : url}
            dimensions={dimensions}
            alt={alt}
          >
            {(placed) => (
              <Next node={node} {...props} {...placed} src={url} alt={alt} />
            )}
          </ImagePlace>
        );
      }
    }
    // A block the markdown holds no room for, in emphasis, a heading or a
    // link, or in a paragraph the address laid out for a picture, is drawn
    // as a link to the file, never as a box inside text.
    if (display === "block" && (!room || !isBlockSource(resolved, displayOf))) {
      if (source.kind !== "file") return <Next node={node} {...props} />;
      return (
        <FileLink
          file={source}
          linked={linked}
          action={action}
          className={className}
        />
      );
    }
    // The <img>'s class survives the swap: a decoration pass marks the
    // element the embed was written as (T-223). Its alt goes along, so the
    // picture keeps the author's words for it (UI-299).
    const described =
      source.kind === "file" && typeof props.alt === "string"
        ? { ...source, alt: props.alt }
        : source;
    const drawn = (
      <Content source={described} placement="document" className={className} />
    );
    // A block is spaced in the document as a fence is, by a box of the
    // document's: the same block is drawn in a viewer too, where a margin
    // of its own would be out of place.
    return display === "block" ? (
      <div data-slot={slotOf("markdown-embed")} className={EMBED}>
        {drawn}
      </div>
    ) : (
      drawn
    );
  }

  return {
    name: "embeds",
    finalRehypePlugins: [rehypeLinkedImages],
    components: {
      img: function EmbedImage({ Next, node, ...marked }) {
        const {
          [LINKED_ATTR]: linked,
          [ROOM_ATTR]: room,
          ...props
        } = marked as typeof marked & {
          [LINKED_ATTR]?: string;
          [ROOM_ATTR]?: string;
        };
        // A pair `imagePairs` folded into one image is its comparison to draw.
        if (isPairImage(node)) return <Next node={node} {...props} />;
        const source = sourceOf(props.src);
        if (source === null) return <Next node={node} {...props} />;
        return (
          <ResolvedEmbed
            href={props.src as string}
            resolved={source}
            linked={linked !== undefined}
            namesLink={linked === "alone"}
            room={room !== undefined}
            node={node}
            props={props}
            Next={Next}
          />
        );
      },
      // Block content is forbidden inside a <p>, so a paragraph carrying a
      // block embed becomes a <div> with the paragraph's typography. The
      // cost of deciding it before any data loads: a paragraph whose embed
      // turns out to point nowhere stays a `markdown-paragraph`.
      p: function EmbedParagraph({ Next, node, ...props }) {
        const displayOf = useContentDisplayOf();
        const isBlock = (child: ElementContent) =>
          isBlockEmbed(child, displayOf);
        const kids = node?.children ?? [];
        if (!kids.some(isBlock)) return <Next node={node} {...props} />;
        const { children, className, ...rest } = props;
        return (
          <div
            data-slot={slotOf("markdown-paragraph")}
            {...rest}
            className={clsx(PARAGRAPH, className)}
          >
            {withoutBreaksAfterBlocks(kids, children, isBlock)}
          </div>
        );
      },
      // A tight list item has no <p>: its opening line sits in the <li>,
      // which may hold a block as it is.
      li: function EmbedItem({ Next, node, ...props }) {
        const displayOf = useContentDisplayOf();
        const isBlock = (child: ElementContent) =>
          isBlockEmbed(child, displayOf);
        const kids = node?.children ?? [];
        if (!kids.some(isBlock)) return <Next node={node} {...props} />;
        const { children, ...rest } = props;
        return (
          <Next node={node} {...rest}>
            {withoutBreaksAfterBlocks(kids, children, isBlock)}
          </Next>
        );
      },
    },
  };
}

/**
 * An embedded file drawn as a link to it. Inside a link of the document's own, which an anchor
 * cannot sit in, it is the same chip as a `span`, as `PendingAttachmentMark` draws one there.
 */
function FileLink({
  file,
  linked,
  action,
  className,
}: {
  file: FileSource;
  linked: boolean;
  action: FileLinkOptions["action"];
  className?: string;
}) {
  if (!linked) {
    return (
      <AttachmentLink
        file={file}
        action={action?.(file)}
        className={className}
      />
    );
  }
  return (
    <LinkChip
      asChild
      icon={fileIcon(file)}
      title={file.name}
      className={className}
    >
      <span>{file.name}</span>
    </LinkChip>
  );
}

/**
 * `children` without the soft breaks (`<Markdown breaks>`) that follow a block embed. The embed
 * ends its own line, so such a `<br>` would only leave a blank line under it; a break before one
 * ends a line of text, which the block's edge adds nothing to, and stays. `children` are
 * react-markdown's, one for each of `kids`; where they are not, nothing is dropped.
 */
function withoutBreaksAfterBlocks(
  kids: ElementContent[],
  children: ReactNode,
  isBlock: (child: ElementContent) => boolean,
): ReactNode {
  if (!Array.isArray(children) || children.length !== kids.length) {
    return children;
  }
  let previous: ElementContent | undefined;
  const kept = children.filter((_, index) => {
    const child = kids[index];
    if (child === undefined) return true;
    if (isSoftBreak(child) && previous !== undefined && isBlock(previous)) {
      return false;
    }
    if (!(child.type === "text" && child.value.trim() === "")) previous = child;
    return true;
  });
  return kept.length === children.length ? children : kept;
}
