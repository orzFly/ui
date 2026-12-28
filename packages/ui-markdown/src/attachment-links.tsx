import type { ContentSource } from "@orz/ui-content";
import {
  AttachmentLink,
  DeletedAttachmentMark,
  type FileSource,
  MissingAttachmentMark,
} from "@orz/ui-content/attachment";
import type { ComponentType } from "react";
import type { ElementProps, MarkdownPlugin } from "./plugin.ts";
import {
  type FileLinkOptions,
  type FileResolver,
  looked,
  lookupOf,
} from "./resolver.ts";

export type AttachmentLinksOptions = FileResolver &
  FileLinkOptions & {
    /** Draw the chips with a border. Default false: links with a ground under the pointer. */
    boxed?: boolean;
  };

type AnchorProps = ElementProps<"a">;

/**
 * Draws a markdown link to a file as an `AttachmentLink` chip, which opens the nearest attachment
 * viewer on a plain click, or as a `DeletedAttachmentMark` when `resolve` marks the file
 * `deleted`. Links that do not resolve to a file go on to the plugins after this one. Takes the
 * resolver `markdownEmbeds` takes, so an app passes one object to both.
 *
 * With `useSource`, the link is the chip while the lookup runs, as it is once the file is found,
 * but a plain click on it is the browser's until then; a file the app knows is not there is a
 * `MissingAttachmentMark`, and one it knows was deleted a `DeletedAttachmentMark`.
 *
 * Returns a new plugin on every call, so memoise the call along with the rest of the plugin list.
 */
export function attachmentLinks({
  resolve,
  useSource,
  boxed,
  action,
}: AttachmentLinksOptions): MarkdownPlugin {
  const useLookup = lookupOf(useSource);

  /**
   * A link `resolve` turned into a file, drawn as the app knows it: its own component, so the
   * lookup is a hook of the element that draws the address.
   */
  function ResolvedAnchor({
    href,
    resolved,
    node,
    props,
    Next,
  }: {
    href: string;
    resolved: FileSource;
    node: AnchorProps["node"];
    props: Omit<AnchorProps, "node">;
    Next: ComponentType<AnchorProps>;
  }) {
    const look = looked(useLookup(href, resolved), resolved);
    const { className, children } = props;
    if (look.state === "missing") {
      return (
        <MissingAttachmentMark name={resolved.name} className={className} />
      );
    }
    if (look.state === "deleted") {
      return (
        <DeletedAttachmentMark name={look.source.name} className={className} />
      );
    }
    const source: ContentSource = look.source;
    if (source.kind !== "file") return <Next node={node} {...props} />;
    return (
      <AttachmentLink
        file={source}
        boxed={boxed}
        action={action?.(source)}
        className={className}
      >
        {children}
      </AttachmentLink>
    );
  }

  return {
    name: "attachment-links",
    components: {
      a: function AttachmentAnchor({ Next, node, ...props }) {
        const source =
          typeof props.href === "string" ? resolve(props.href) : null;
        if (source === null || source.kind !== "file") {
          return <Next node={node} {...props} />;
        }
        return (
          <ResolvedAnchor
            href={props.href as string}
            resolved={source}
            node={node}
            props={props}
            Next={Next}
          />
        );
      },
    },
  };
}
