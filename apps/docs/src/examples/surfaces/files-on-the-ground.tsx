import { file } from "@orz/fixtures/files.ts";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ModuleGrid,
} from "@orz/ui/components/card";
import { ToolbarButton, ToolbarLabel } from "@orz/ui/components/toolbar";
import {
  type AttachmentItem,
  AttachmentList,
} from "@orz/ui-content/attachment";
import { DownloadIcon } from "lucide-react";

const FILES: AttachmentItem[] = [
  "paper.pdf",
  "gradient.png",
  "clip.webm",
  "tone.ogg",
  "bundle.zip",
].map((name, i) => ({
  ...file(name),
  key: name,
  createdAt: `2026-09-0${i + 1}T09:30:00Z`,
}));

export function FilesOnTheGround() {
  return (
    <ModuleGrid>
      <Card>
        <CardHeader>
          <CardTitle>Retry a fetch that times out</CardTitle>
        </CardHeader>
        <CardContent>
          The sync job gives up on the first timeout and waits an hour for the
          next run. Retry three times, a few seconds apart, before it gives up.
        </CardContent>
      </Card>
      <AttachmentList
        items={FILES}
        variant="card"
        listActions={() => (
          <ToolbarButton>
            <DownloadIcon />
            <ToolbarLabel>Download all</ToolbarLabel>
          </ToolbarButton>
        )}
      />
    </ModuleGrid>
  );
}
