import { Frame } from "@orz/ui/components/frame";
import {
  SegmentedControl,
  SegmentedControlCount,
  SegmentedControlItem,
} from "@orz/ui/components/segmented-control";
import {
  Toolbar,
  ToolbarButton,
  ToolbarCount,
  ToolbarLabel,
  ToolbarSpacer,
} from "@orz/ui/components/toolbar";
import { BellOffIcon, StarIcon } from "lucide-react";
import { useState } from "react";

export function CountedViews() {
  const [state, setState] = useState("open");
  const [starred, setStarred] = useState(false);
  return (
    <Frame inset className="w-lg min-w-40 max-w-full resize-x overflow-hidden">
      <Toolbar aria-label="Issues" className="px-2 py-1.5">
        <SegmentedControl
          aria-label="State"
          value={state}
          onValueChange={setState}
        >
          <SegmentedControlItem value="open">
            Open<SegmentedControlCount>12</SegmentedControlCount>
          </SegmentedControlItem>
          <SegmentedControlItem value="closed">
            Closed<SegmentedControlCount>340</SegmentedControlCount>
          </SegmentedControlItem>
        </SegmentedControl>
        <ToolbarSpacer />
        <ToolbarButton
          aria-pressed={starred}
          onClick={() => setStarred((on) => !on)}
        >
          <StarIcon />
          <ToolbarLabel>Starred</ToolbarLabel>
          <ToolbarCount>5</ToolbarCount>
        </ToolbarButton>
        <ToolbarButton asChild>
          <a href="#muted">
            <BellOffIcon />
            <ToolbarLabel>Muted</ToolbarLabel>
            <ToolbarCount>3</ToolbarCount>
          </a>
        </ToolbarButton>
      </Toolbar>
    </Frame>
  );
}
