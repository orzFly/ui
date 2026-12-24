import { Header, OwnRoot, PageSample } from "@orz/fixtures/themes.tsx";
import { builtinThemes } from "@orz/themes";
import { Button } from "@orz/ui/components/button";
import { Frame } from "@orz/ui/components/frame";
import { Input } from "@orz/ui/components/input";
import { PaneGroup } from "@orz/ui/components/pane";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@orz/ui/components/segmented-control";
import { ThemeMenu } from "@orz/ui/components/theme-menu";
import type { ThemeMode } from "@orz/ui/theme";
import type { ReactNode } from "react";
import { retro } from "./theme.ts";

const themes = [retro, ...builtinThemes];

/** A root of its own in a theme, Retro among those its menu lists. */
export function RetroRoot({
  theme,
  mode = "light",
  className = "",
  children,
}: {
  theme: string;
  mode?: ThemeMode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <OwnRoot
      pref={{ ui: { theme, mode } }}
      themes={themes}
      className={`rounded-frame ${className}`}
    >
      <Frame inset asChild>
        <PaneGroup className="grid gap-4 p-4 md:gap-px">{children}</PaneGroup>
      </Frame>
    </OwnRoot>
  );
}

/** Parts whose look Retro draws beside some it leaves alone, a menu to change the theme over them. */
export function RetroPage() {
  return (
    <>
      <Header>
        <ThemeMenu />
      </Header>
      <PageSample />
      <div className="flex flex-wrap items-center gap-3">
        <Input aria-label="Title" defaultValue="A field" className="w-48" />
        <SegmentedControl aria-label="View" defaultValue="board">
          <SegmentedControlItem value="list">List</SegmentedControlItem>
          <SegmentedControlItem value="board">Board</SegmentedControlItem>
        </SegmentedControl>
        <Button variant="outline">Outline</Button>
        <Button variant="ghost">Ghost</Button>
      </div>
    </>
  );
}

/** A root in `inner` inside one in `outer`, and the same root alone, at one width. */
export function NestedAndAlone({
  outer,
  inner,
}: {
  outer: string;
  inner: string;
}) {
  const box = (
    <RetroRoot theme={inner} className="w-120">
      <RetroPage />
    </RetroRoot>
  );
  return (
    <div className="flex flex-wrap items-start gap-4">
      <RetroRoot theme={outer}>
        <RetroPage />
        {box}
      </RetroRoot>
      {box}
    </div>
  );
}
