import { Button } from "@orz/ui/components/button";
import { ModuleMarker } from "@orz/ui/components/card";
import { Frame, FrameBar } from "@orz/ui/components/frame";
import { GroupHeading } from "@orz/ui/components/group-heading";
import { Label } from "@orz/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@orz/ui/components/radio-group";
import {
  TITLE_KEEP_CHARS,
  ToolbarFocusable,
  ToolbarItem,
  ToolbarItemText,
  ToolbarSpacer,
} from "@orz/ui/components/toolbar";
import { MessageCircleQuestionMarkIcon } from "lucide-react";

const OPTIONS = [
  { value: "wait", label: "Wait for the migration" },
  { value: "now", label: "Ship now, on the old columns" },
];

export function AwaitingAnswer() {
  return (
    <Frame intent="warning" asChild>
      <form
        aria-labelledby="awaiting-answer-title"
        onSubmit={(event) => event.preventDefault()}
      >
        <FrameBar aria-labelledby="awaiting-answer-title">
          <ToolbarItem flex keepChars={TITLE_KEEP_CHARS} className="gap-2">
            <ModuleMarker icon={<MessageCircleQuestionMarkIcon />} />
            <ToolbarItemText>
              <span id="awaiting-answer-title" className="font-medium">
                Awaiting your answer
              </span>{" "}
              · 1 question
            </ToolbarItemText>
          </ToolbarItem>
        </FrameBar>
        <div className="grid gap-3 p-3 text-ui">
          <div className="grid gap-0.5">
            <GroupHeading>Release order</GroupHeading>
            <p id="awaiting-answer-question">
              Should the release wait for the migration to finish?
            </p>
          </div>
          <RadioGroup
            defaultValue="wait"
            aria-labelledby="awaiting-answer-question"
          >
            {OPTIONS.map(({ value, label }) => (
              <div key={value} className="flex items-center gap-2">
                <RadioGroupItem value={value} id={`awaiting-answer-${value}`} />
                <Label htmlFor={`awaiting-answer-${value}`}>{label}</Label>
              </div>
            ))}
          </RadioGroup>
        </div>
        <FrameBar side="bottom" aria-label="Answer">
          <ToolbarSpacer />
          <ToolbarItem>
            <ToolbarFocusable>
              <Button variant="ghost" size="sm">
                Skip unanswered…
              </Button>
            </ToolbarFocusable>
          </ToolbarItem>
          <ToolbarItem>
            <ToolbarFocusable>
              <Button type="submit" size="sm">
                Submit answers
              </Button>
            </ToolbarFocusable>
          </ToolbarItem>
        </FrameBar>
      </form>
    </Frame>
  );
}
