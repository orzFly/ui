import session from "@orz/fixtures/asciinema/session.cast?raw";
import { bytesFile, file, textFile } from "@orz/fixtures/files.ts";
import { syntheticBytes } from "@orz/fixtures/hex.ts";
import { largeLog } from "@orz/fixtures/logs.ts";
import { SERIES_EML } from "@orz/fixtures/mail.ts";
import pipelineYaml from "@orz/fixtures/yaml/pipeline.yaml?raw";
import {
  Content,
  ContentTitleBar,
  type ContentTitleBarSlot,
  formatSize,
} from "@orz/ui-content";
import {
  DocumentCard,
  type FileSource,
  useAttachmentViewer,
} from "@orz/ui-content/attachment";

/**
 * A file embedded in a document as an app embeds one: `attachmentCard` frames it, and the
 * package's own renderer draws it, with Source and ⤢ in the card's header where it has them.
 */
function embedded(source: FileSource) {
  return function Embedded() {
    return (
      <div className="p-2">
        <Content source={source} placement="document" />
      </div>
    );
  };
}

export const AnsiContentBody = embedded(
  textFile("server.log", "text/plain", largeLog(40)),
);

/** A recording draws its own strip over the player, with its name, Download and ⤢. */
export const AsciinemaContentBody = embedded(
  textFile("session.cast", "application/x-asciicast", session),
);

export const CodeContentBody = embedded(file("series.patch"));

export const JsonContentBody = embedded(
  textFile("pipeline.yaml", "application/yaml", pipelineYaml),
);

export const MailContentBody = embedded(
  textFile("v2-retry-once.eml", "message/rfc822", SERIES_EML),
);

export const MarkdownContentBody = embedded(file("appendix.md"));

export const MermaidContentBody = embedded(
  textFile(
    "pipeline.mmd",
    "text/plain",
    `flowchart TD
  push[git push] --> ci[CI]
  ci --> build[Build] & test[Test]
  build --> deploy[Deploy]
  test --> deploy
`,
  ),
);

const CACHE = bytesFile(
  "cache.bin",
  "application/octet-stream",
  syntheticBytes(12 * 1024),
);

/**
 * `hexContent` draws only in a viewer's placement, where a document keeps a binary file's link:
 * so the card here is the app's own, holding the dump the viewer would show, and ⤢ opens it.
 */
export function HexContentBody() {
  const viewer = useAttachmentViewer();
  return (
    <div className="p-2">
      <DocumentCard
        name={CACHE.name}
        meta={formatSize(CACHE.size ?? 0)}
        titleBarFor={CACHE}
        onExpand={viewer === null ? undefined : () => viewer.show(CACHE)}
      >
        <Content source={CACHE} placement="viewer" />
      </DocumentCard>
    </div>
  );
}

const PAGE = file("demo.html");

/**
 * The tile's lid lent to the page's renderer, which puts its Source there, as it would in a
 * viewer's title bar: in a document, a card would take the page and lend its own header.
 */
export function ContentTitleBarBody({ slot }: { slot: ContentTitleBarSlot }) {
  return (
    <div className="h-full [--orz-attachment-pane-height:100%]">
      <ContentTitleBar source={PAGE} slot={slot}>
        <Content source={PAGE} placement="viewer" />
      </ContentTitleBar>
    </div>
  );
}
