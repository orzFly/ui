import { SLOW_LOOKUP } from "@orz/fixtures/lookup.ts";
import { ATTACHMENT_RENDERERS } from "@orz/fixtures/renderers.ts";
import { Button } from "@orz/ui/components/button";
import { Frame } from "@orz/ui/components/frame";
import { Pane } from "@orz/ui/components/pane";
import { ContentRenderers } from "@orz/ui-content";
import { AttachmentViewerProvider } from "@orz/ui-content/attachment";
import {
  attachmentLinks,
  imagePairs,
  Markdown,
  markdownEmbeds,
} from "@orz/ui-markdown";
import { useState } from "react";

const PLUGINS = [
  imagePairs(SLOW_LOOKUP),
  markdownEmbeds(SLOW_LOOKUP),
  attachmentLinks(SLOW_LOOKUP),
];

const NOTE = `Read [the appendix](files/appendix.md) before tagging; [the old plan](files/missing/plan.md) it replaced is gone. The new mark: ![mark](files/sprite.png)

![](files/appendix.md)

![v1](files/settings-before.svg) → ![v2](files/settings-after.svg)

The first logo, ![logo](files/deleted/logo.svg), is not coming back.
`;

export function FileReferences() {
  // Each reload mounts the note afresh, and every lookup starts over.
  const [run, setRun] = useState(0);
  return (
    <div className="grid gap-3">
      <div className="flex">
        <Button variant="outline" onClick={() => setRun((n) => n + 1)}>
          Reload
        </Button>
      </div>
      <ContentRenderers renderers={ATTACHMENT_RENDERERS}>
        <AttachmentViewerProvider>
          <Frame asChild>
            <Pane purpose="document" asChild className="min-h-32 p-4">
              <article>
                <Markdown key={run} plugins={PLUGINS}>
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
