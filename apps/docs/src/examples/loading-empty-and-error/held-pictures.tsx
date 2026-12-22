import { SIZED_LOOKUP, useSlowLookup } from "@orz/fixtures/lookup.ts";
import { ATTACHMENT_RENDERERS } from "@orz/fixtures/renderers.ts";
import { Button } from "@orz/ui/components/button";
import { Frame } from "@orz/ui/components/frame";
import { Label } from "@orz/ui/components/label";
import { Pane } from "@orz/ui/components/pane";
import { Switch } from "@orz/ui/components/switch";
import { ContentRenderers, type ContentSource } from "@orz/ui-content";
import { AttachmentViewerProvider } from "@orz/ui-content/attachment";
import {
  type FileResolver,
  imagePairs,
  Markdown,
  markdownEmbeds,
} from "@orz/ui-markdown";
import { useId, useState } from "react";

/** The same files, of an app that never learned how large its pictures are. */
const UNSIZED_LOOKUP: FileResolver = {
  resolve: (href) => withoutSize(SIZED_LOOKUP.resolve(href)),
  useSource: (href, source) => withoutSize(useSlowLookup(href, source)),
};

function withoutSize<T extends ContentSource | null | undefined>(source: T): T {
  return source?.kind === "file"
    ? { ...source, dimensions: undefined }
    : source;
}

const SIZED = [imagePairs(SIZED_LOOKUP), markdownEmbeds(SIZED_LOOKUP)];
const UNSIZED = [imagePairs(UNSIZED_LOOKUP), markdownEmbeds(UNSIZED_LOOKUP)];

const NOTE = `The palette the mark is drawn from:

![gradient](files/gradient.png)

And the screen it goes on, which gained a field:

![v1](files/settings-before.svg) → ![v2](files/settings-after.svg)

Ship both together.
`;

export function HeldPictures() {
  // Each reload mounts the note afresh, and every lookup starts over.
  const [run, setRun] = useState(0);
  const [sized, setSized] = useState(true);
  const id = useId();
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button variant="outline" onClick={() => setRun((n) => n + 1)}>
          Reload
        </Button>
        <Label htmlFor={id}>
          <Switch id={id} checked={sized} onCheckedChange={setSized} />
          Sizes known
        </Label>
      </div>
      <ContentRenderers renderers={ATTACHMENT_RENDERERS}>
        <AttachmentViewerProvider>
          <Frame asChild>
            <Pane asChild className="p-4">
              <article>
                <Markdown
                  key={`${run}:${sized}`}
                  plugins={sized ? SIZED : UNSIZED}
                >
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
