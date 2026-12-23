import { KNOWN_LOOKUP, SLOW_LOOKUP } from "@orz/fixtures/lookup.ts";
import { ATTACHMENT_RENDERERS } from "@orz/fixtures/renderers.ts";
import { Button } from "@orz/ui/components/button";
import { Frame } from "@orz/ui/components/frame";
import { Pane } from "@orz/ui/components/pane";
import { ContentRenderers } from "@orz/ui-content";
import { AttachmentViewerProvider } from "@orz/ui-content/attachment";
import {
  attachmentLinks,
  type FileResolver,
  imagePairs,
  Markdown,
  markdownEmbeds,
} from "@orz/ui-markdown";
import { useState } from "react";

const pluginsOver = (lookup: FileResolver) => [
  imagePairs(lookup),
  markdownEmbeds(lookup),
  attachmentLinks(lookup),
];
const KNOWN = pluginsOver(KNOWN_LOOKUP);
const SLOW = pluginsOver(SLOW_LOOKUP);

const NOTE = `Read [the appendix](files/appendix.md) before tagging; [the old plan](files/missing/plan.md) it replaced is gone. The new mark: ![mark](files/sprite.png)

![](files/appendix.md)

![v1](files/settings-before.svg) → ![v2](files/settings-after.svg)

The first logo, ![logo](files/deleted/logo.svg), is not coming back.
`;

export function FileReferences() {
  // The page opens on the answers. Each reload mounts the note afresh, and every lookup starts over.
  const [run, setRun] = useState(0);
  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="flex">
        <Button variant="outline" onClick={() => setRun((n) => n + 1)}>
          Reload
        </Button>
      </div>
      <ContentRenderers renderers={ATTACHMENT_RENDERERS}>
        <AttachmentViewerProvider>
          <Frame asChild>
            <Pane asChild className="min-h-32 p-4">
              <article>
                <Markdown key={run} plugins={run === 0 ? KNOWN : SLOW}>
                  {NOTE}
                </Markdown>
              </article>
            </Pane>
          </Frame>
        </AttachmentViewerProvider>
      </ContentRenderers>
    </div>
  );
}
