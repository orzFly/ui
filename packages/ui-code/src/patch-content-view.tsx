import { type ContentProps, useContentTitleBar } from "@orz/ui-content";
import { fenceFilename } from "./code-block.tsx";
import { FileText } from "./file-text.tsx";
import { highlightName } from "./highlight-name.ts";
import { PatchViewOf } from "./patch-view.tsx";

export function Patch({ source, placement, className }: ContentProps) {
  const titleBar = useContentTitleBar(source);
  if (source.kind === "inline") {
    return (
      // Lent a bar, the patch is the surface's whole body and fills it edge
      // to edge, as a file does; otherwise it draws its own frame.
      <div
        data-content-flush={titleBar !== undefined ? "" : undefined}
        className={className}
      >
        <PatchViewOf
          filename={fenceFilename(source.lang)}
          text={source.text}
          collapsible={source.collapse !== false}
          fit={placement === "viewer" ? "pane" : undefined}
          titleBar={titleBar}
          title={source.title}
          lang={source.lang}
          of={source}
        />
      </div>
    );
  }
  return (
    <FileText source={source} placement={placement} className={className}>
      {(text) => (
        <PatchViewOf
          filename={highlightName(source)}
          text={text}
          lineNumbers
          invalidNote
          // In a card, the card's collapse picks the box.
          fit={placement === "viewer" ? "pane" : undefined}
          titleBar={titleBar}
          file={source}
          of={source}
        />
      )}
    </FileText>
  );
}
