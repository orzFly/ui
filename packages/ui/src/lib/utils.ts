import { type ClassValue, clsx } from "clsx";
import type * as React from "react";
import { extendTailwindMerge } from "tailwind-merge";

// The style tokens' utilities (theme.css), named to tailwind-merge for the
// class lists `cn` still merges: a sibling package's own, until its parts
// join the contract (UI-535), and an app's. No @orz/ui part goes through it:
// each draws from its look, and a caller's class wins over that by layer.
// Named, a caller's `rounded-none` replaces `rounded-control`, a caller's
// `p-0` a `p-hit`, a caller's `touch:min-h-0` a `touch:min-h-touch`, and
// `text-ui-sm` or `text-prose-sm` is not taken for a colour. Unnamed, a token
// goes wrong quietly: `p-hit` stays beside the caller's `p-0` and wins by
// stylesheet order, and `text-prose-sm` is dropped as a colour beside
// `text-muted-foreground`. test/utils.test.ts reads every token in theme.css
// and fails on one this list leaves out, or on a name here theme.css does not
// declare.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      spacing: [
        "control-xs",
        "control-sm",
        "control",
        "control-lg",
        "row",
        "row-dense",
        "chip",
        "hit-xs",
        "hit-sm",
        "hit",
        "hit-lg",
        "touch",
        "field-touch",
        "hit-field",
      ],
      radius: ["control", "item", "frame", "surface", "overlay", "chip"],
      text: [
        "ui",
        "ui-sm",
        "ui-xs",
        "ui-2xs",
        "ui-3xs",
        "data",
        "title",
        "prose",
        "prose-sm",
        "prose-xs",
        "prose-lg",
        "heading-3",
        "heading-2",
        "heading-1",
        "heading-1-wide",
        "display",
        "display-wide",
      ],
      leading: ["prose", "prose-sm"],
      font: ["ui", "ui-face"],
      shadow: [
        "raised",
        "raised-solid",
        "lid",
        "sunken",
        "pressed",
        "lift",
        "seam",
        "menu",
        "overlay",
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** One ref callback that hands its element to every ref given, and clears each on cleanup. */
export function mergeRefs<T>(
  ...refs: (React.Ref<T> | undefined)[]
): React.RefCallback<T> {
  return (value) => {
    const cleanups = refs.map((ref) => {
      if (typeof ref === "function") {
        const cleanup = ref(value);
        return typeof cleanup === "function" ? cleanup : () => ref(null);
      }
      if (ref) {
        ref.current = value;
        return () => {
          ref.current = null;
        };
      }
      return undefined;
    });
    return () => {
      for (const cleanup of cleanups) cleanup?.();
    };
  };
}
