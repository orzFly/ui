import { PULL_REQUEST } from "@orz/fixtures/pull-request.ts";
import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@orz/ui/components/segmented-control";
import { Textarea } from "@orz/ui/components/textarea";
import { CheckIcon, RotateCcwIcon, XIcon } from "lucide-react";
import { useState } from "react";

const VERDICTS = {
  approve: {
    intent: "success",
    badge: "success",
    icon: CheckIcon,
    choice: "Approve",
    sent: "Approved",
  },
  changes: {
    intent: "warning",
    badge: "warning",
    icon: RotateCcwIcon,
    choice: "Request changes",
    sent: "Changes requested",
  },
  reject: {
    intent: "danger",
    badge: "destructive",
    icon: XIcon,
    choice: "Reject",
    sent: "Rejected",
  },
} as const;

type Verdict = keyof typeof VERDICTS;

export function ReviewVerdict() {
  const [verdict, setVerdict] = useState<Verdict>("changes");
  const [sent, setSent] = useState<Verdict | null>(null);
  const shown = sent && VERDICTS[sent];
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2 text-ui">
        <span className="min-w-0 truncate font-medium">
          {PULL_REQUEST.title}
        </span>
        <span className="text-muted-foreground">#{PULL_REQUEST.number}</span>
        {shown && (
          <Badge variant={shown.badge} className="ml-auto">
            <shown.icon /> {shown.sent}
          </Badge>
        )}
      </div>
      <Textarea
        aria-label="Review comment"
        rows={3}
        defaultValue="Could a status error skip the second attempt?"
      />
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl
          aria-label="Verdict"
          value={verdict}
          onValueChange={(next) => setVerdict(next as Verdict)}
        >
          {(Object.keys(VERDICTS) as Verdict[]).map((key) => {
            const { intent, icon: Icon, choice } = VERDICTS[key];
            return (
              <SegmentedControlItem key={key} value={key} intent={intent}>
                <Icon /> {choice}
              </SegmentedControlItem>
            );
          })}
        </SegmentedControl>
        <Button className="ml-auto" onClick={() => setSent(verdict)}>
          Submit review
        </Button>
      </div>
    </div>
  );
}
