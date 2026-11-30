"use client";

import { Tabs as TabsPrimitive } from "radix-ui";
import * as React from "react";

import { cn } from "../lib/utils.ts";
import { Frame, FrameBar } from "./frame.tsx";

// A panel reads its own set's variant: a set nested in a framed one's panel
// is not framed.
const TabsVariantContext = React.createContext<"default" | "framed">("default");

// A tab reads its own strip's variant: a default strip's tabs nested in a
// panel under a line are still a default strip's.
const TabsListVariantContext = React.createContext<"default" | "line">(
  "default",
);

/**
 * Tabs and their panels. `variant="framed"` draws the set as one `Frame`: the strip on a
 * `FrameBar`, its lid, which may carry the module's marker, its name and its own controls beside
 * the tabs, and the panels below it: a live example and its source, a sample's states.
 */
function Tabs({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root> & {
  variant?: "default" | "framed";
}) {
  return (
    <TabsVariantContext.Provider value={variant}>
      {variant === "framed" ? (
        <Frame
          asChild
          className={cn("group/tabs flex flex-col gap-0", className)}
        >
          <TabsPrimitive.Root
            data-slot="tabs"
            data-variant={variant}
            {...props}
          />
        </Frame>
      ) : (
        <TabsPrimitive.Root
          data-slot="tabs"
          data-variant={variant}
          className={cn("group/tabs flex flex-col gap-2", className)}
          {...props}
        />
      )}
    </TabsVariantContext.Provider>
  );
}

/**
 * The tabs' strip: a raised grey band, the current tab cut out of it into the panel below. On a
 * `FrameBar` the bar is the band, and the tabs stand in it at its full height. `variant="line"`
 * is for tabs whose panel does not lie directly under them, as in a toolbar over a pane with its
 * own surface: no band, the current tab underlined on the strip's rule. A strip that may not fit
 * scrolls in an element around it, never on itself: the current tab reaches over the strip's
 * rule, which the strip's own scroller would clip, and a pixel's overflow would give it a
 * vertical scroll bar.
 */
function TabsList({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> & {
  variant?: "default" | "line";
}) {
  return (
    <TabsListVariantContext.Provider value={variant}>
      <TabsPrimitive.List
        data-slot="tabs-list"
        data-variant={variant}
        className={cn(
          // Under raymond either strip is the face, its rule the lit edge.
          "group/tabs-list inline-flex w-fit items-stretch text-muted-foreground raymond:border-(--3d-highlight) raymond:bg-(--3d-face) raymond:px-0.5 raymond:pt-0.5 raymond:text-foreground",
          // On a frame's bar the bar is the band. The strip gives back the
          // bar's padding above and below, so its tabs run from the bar's top
          // to its rule, and the current one over the rule into the panel.
          // Under raymond the panel's top edge is the rule.
          variant === "default"
            ? "rounded-t-surface border border-key-edge bg-key shadow-raised in-data-frame-bar:-my-0.5 in-data-frame-bar:self-stretch in-data-frame-bar:rounded-none in-data-frame-bar:border-0 in-data-frame-bar:bg-transparent in-data-frame-bar:shadow-none raymond:in-data-frame-bar:-mb-0.5 raymond:in-data-frame-bar:z-1"
            : "-mb-px self-stretch border-b in-data-frame-bar:border-b-0",
          className,
        )}
        {...props}
      />
    </TabsListVariantContext.Provider>
  );
}

function TabsTrigger({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  const line = React.useContext(TabsListVariantContext) === "line";
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        // On touch drawn as with a pointer, with a hit area the touch spacing
        // tall, and at least that wide, so a tab holding only an icon shares
        // no tap with the next.
        "relative -mb-px inline-flex min-h-control items-center justify-center gap-1.5 rounded-item px-3 text-ui font-medium whitespace-nowrap transition-colors outline-none hover:text-foreground focus-visible:focus-ring disabled:pointer-events-none disabled:opacity-50 data-[state=active]:text-foreground touch:hit-area touch:min-w-touch",
        line
          ? // A line's current tab has nothing to join, so it is underlined.
            "data-[state=active]:tab-line-cue"
          : // The tabs are words on the band. The current one is cut out of
            // it: the card's colour, edged in the key's edge, and reaching
            // over the band's rule so it joins the panel. A frame's bar hands
            // its band down as the card, so on one the tab takes the frame's
            // ground, which is the frame's card. Each tab
            // keeps the edges' width when it is not current, so none moves.
            // Alone, the first and last tabs lie over the strip's own edge,
            // rounded with its corners. On a frame's bar they are as tall as
            // it, the touch spacing on touch, which the pixel each reaches
            // over its rule fits them into.
            "border-x border-transparent data-[state=active]:z-1 data-[state=active]:border-key-edge data-[state=active]:font-semibold not-in-data-frame-bar:data-[state=active]:bg-card in-data-frame-bar:data-[state=active]:bg-background not-in-data-frame-bar:first:-ml-px not-in-data-frame-bar:first:rounded-tl-[calc(var(--radius-surface)-1px)] not-in-data-frame-bar:last:-mr-px not-in-data-frame-bar:last:rounded-tr-[calc(var(--radius-surface)-1px)] in-data-frame-bar:min-h-row in-data-frame-bar:touch:min-h-touch",
        // Under raymond each tab, of either strip, is raised from the strip with
        // rounded top corners, and the current one stands two pixels larger
        // every way but down, over its neighbours' edges: raymond has no
        // underlined tab.
        "raymond:mt-0.5 raymond:[--tab-line-cue:var(--tab-cue)] raymond:rounded-t-[3px] raymond:border-0 raymond:[--focus-offset:-3px] raymond:shadow-[inset_1px_1px_var(--3d-highlight),inset_-1px_0_var(--3d-dark-shadow),inset_-2px_0_var(--3d-shadow)] raymond:data-[state=active]:z-1 raymond:data-[state=active]:-mx-0.5 raymond:data-[state=active]:mt-0 raymond:data-[state=active]:bg-(--3d-face) raymond:data-[state=active]:px-[calc(var(--spacing)*3+2px)] raymond:data-[state=active]:shadow-[inset_1px_1px_var(--3d-highlight),inset_-1px_0_var(--3d-dark-shadow),inset_-2px_0_var(--3d-shadow)]",
        className,
      )}
      {...props}
    />
  );
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  const framed = React.useContext(TabsVariantContext) === "framed";
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn(
        "flex-1 rounded-item outline-none focus-visible:focus-ring",
        // Under raymond a framed set's panel is raised, its top edge the
        // strip's rule.
        framed && "rounded-none raymond:shadow-raised",
        className,
      )}
      {...props}
    />
  );
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
