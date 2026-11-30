import { PULL_REQUEST } from "@orz/fixtures/pull-request.ts";
import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import { CheckIcon, RotateCcwIcon, XIcon } from "lucide-react";
import { useState } from "react";

type Decision = "approved" | "changes" | "rejected";

const DECIDED = {
  approved: { variant: "success", icon: CheckIcon, words: "Approved" },
  changes: {
    variant: "warning",
    icon: RotateCcwIcon,
    words: "Changes requested",
  },
  rejected: { variant: "destructive", icon: XIcon, words: "Rejected" },
} as const;

export function DecideReview() {
  const [decision, setDecision] = useState<Decision | null>(null);
  const decided = decision && DECIDED[decision];
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2 text-ui">
        <span className="min-w-0 truncate font-medium">
          {PULL_REQUEST.title}
        </span>
        <span className="text-muted-foreground">#{PULL_REQUEST.number}</span>
        {decided && (
          <Badge variant={decided.variant} className="ml-auto">
            <decided.icon /> {decided.words}
          </Badge>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button intent="success" onClick={() => setDecision("approved")}>
          <CheckIcon /> Approve
        </Button>
        <Button
          variant="secondary"
          intent="warning"
          onClick={() => setDecision("changes")}
        >
          <RotateCcwIcon /> Request changes
        </Button>
        <Button
          variant="secondary"
          intent="danger"
          onClick={() => setDecision("rejected")}
        >
          <XIcon /> Reject
        </Button>
      </div>
    </div>
  );
}
