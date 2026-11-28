import { type ContentProps, useContentTitleBar } from "@orz/ui-content";
import { fenceFilename } from "./code-block.tsx";
import { FileText } from "./file-text.tsx";
import { PatchView } from "./patch-view.tsx";

export function Patch({ source, placement, className }: ContentProps) {
  const titleBar = useContentTitleBar(source);
  if (source.kind === "inline") {
    return (
      <div className={className}>
        <PatchView
          filename={fenceFilename(source.lang)}
          text={source.text}
          collapsible={source.collapse !== false}
          fit={placement === "viewer" ? "pane" : undefined}
          titleBar={titleBar}
          title={source.title}
          lang={source.lang}
        />
      </div>
    );
  }
  return (
    <FileText source={source} placement={placement} className={className}>
      {(text) => (
        <PatchView
          filename={source.name}
          text={text}
          lineNumbers
          invalidNote
          // In a card, the card's collapse picks the box.
          fit={placement === "viewer" ? "pane" : undefined}
          titleBar={titleBar}
        />
      )}
    </FileText>
  );
}
