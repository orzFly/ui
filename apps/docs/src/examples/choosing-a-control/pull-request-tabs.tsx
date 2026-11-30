import { CI_RUN } from "@orz/fixtures/ci-run.ts";
import { PULL_REQUEST } from "@orz/fixtures/pull-request.ts";
import { FrameBar } from "@orz/ui/components/frame";
import { InlineCode } from "@orz/ui/components/inline-code";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@orz/ui/components/tabs";

const comments = PULL_REQUEST.timeline.filter(
  (event) => event.kind === "comment",
);
const pushes = PULL_REQUEST.timeline.filter((event) => event.kind === "push");

export function PullRequestTabs() {
  return (
    <Tabs variant="framed" defaultValue="conversation" className="min-w-0">
      <FrameBar>
        <TabsList>
          <TabsTrigger value="conversation">Conversation</TabsTrigger>
          <TabsTrigger value="commits">Commits</TabsTrigger>
          <TabsTrigger value="checks">Checks</TabsTrigger>
        </TabsList>
      </FrameBar>
      <TabsContent value="conversation" className="p-3">
        <p className="text-ui">
          {comments.length} comments on “{PULL_REQUEST.title}”.
        </p>
      </TabsContent>
      <TabsContent value="commits" className="p-3">
        <ul className="grid gap-1 text-ui">
          {pushes.map((push) => (
            <li key={push.commit}>
              <InlineCode>{push.commit}</InlineCode> pushed by {push.author}
            </li>
          ))}
        </ul>
      </TabsContent>
      <TabsContent value="checks" className="p-3">
        <ul className="grid gap-1 text-ui">
          {CI_RUN.jobs.map((job) => (
            <li key={job.id}>
              {CI_RUN.workflow} / {job.name}: {job.status}
            </li>
          ))}
        </ul>
      </TabsContent>
    </Tabs>
  );
}
