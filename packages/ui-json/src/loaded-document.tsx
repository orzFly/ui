import {
  type ContentProps,
  ContentTitleBarControls,
  ContentTitleBarCopy,
  type ContentTitleBarSlot,
} from "@orz/ui-content";
import type { FileSource } from "./document-shell.tsx";
import { JsonView } from "./json-view.tsx";
import type { JsonDocument } from "./types.ts";

export type TreeDocumentProps = ContentProps & {
  source: FileSource;
  document: JsonDocument;
  /** The file's text, which a lent bar copies. */
  text: string;
  /** The bar a surface lent; without one the view draws its own frame and header. */
  slot: ContentTitleBarSlot | undefined;
  /** Where in that bar the view's commands go, ahead of Source. */
  tools: ContentTitleBarSlot | undefined;
};

/**
 * A parsed file drawn as a `JsonView`, for the content renderers: in the viewer it fills the
 * pane; in a card it grows with its rows up to the card's cut and scrolls there, so the card never
 * cuts it, as a `JsonView` alone in a document grows to its `maxHeight`.
 */
export function TreeDocument({
  source,
  placement,
  className,
  document,
  text,
  slot,
  tools,
}: TreeDocumentProps) {
  const lent = slot !== undefined;
  const card = placement === "document";
  // A lent bar copies the file's text itself, at the end of its own
  // commands, so the view's Copy is left out of what it lends.
  return (
    <div
      data-content-flush={lent ? "" : undefined}
      className={className}
      style={card ? undefined : { height: "var(--orz-attachment-pane-height)" }}
    >
      {lent && <ContentTitleBarCopy slot={slot} text={text} />}
      <JsonView
        document={document}
        name={source.name}
        fill={!card}
        maxHeight={card ? CARD_CUT : undefined}
        toolbar={
          tools === undefined
            ? undefined
            : (parts) => (
                <ContentTitleBarControls slot={tools}>
                  {parts}
                </ContentTitleBarControls>
              )
        }
        frame={!lent}
      />
    </div>
  );
}

/** A card's cut (`ContentCollapseBody`), which a tree in one grows to and scrolls past. */
const CARD_CUT = "min(416px, 50vh)";
