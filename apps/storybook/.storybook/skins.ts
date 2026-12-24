import type { OrzOptions } from "../../../packages/ui/src/vite/index.ts";

/** The skins the themes in the stories bring, and the looks each draws in place of the library's. */
export const SKINS = {
  retro: {
    unstyled: [
      "button",
      "popover",
      "filter-menu",
      "segmented-control",
      "input",
    ],
    css: "src/retro/skin.css",
  },
} satisfies OrzOptions["skins"];
