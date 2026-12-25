import { fileURLToPath } from "node:url";
import type { StorybookConfig } from "@storybook/react-vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { mergeConfig } from "vite";
// By relative path: Storybook imports this file in Node, where @orz/ui/vite would be dist/,
// which a fresh clone has not built. The plugin is given the contracts from source for the same
// reason: a package's own is in its dist/.
import { orz } from "../../../packages/ui/src/vite/index.ts";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { guardMemory } from "../../../scripts/memory-guard.ts";
import { optimizedTailwind } from "../../../scripts/optimized-tailwind.ts";
import { MANAGER_FONTS_AT, managerFonts } from "./manager-fonts.ts";
import { SKINS } from "./skins.ts";
import { buildToolbar, VITE_SHARED } from "./toolbar/build.ts";

const fonts = managerFonts();

// The docs site's icon: Storybook is deployed as part of the site, under
// storybook/. Served as /favicon.ico, it is the one Storybook's favicon preset
// picks for the manager over its own.
const ICON = fileURLToPath(
  new URL("../../docs/public/favicon.ico", import.meta.url),
);

// StorybookConfig does not declare the managerEntries preset, which is the
// one hook that runs before the manager's esbuild bundle.
type Config = StorybookConfig & {
  managerEntries?: (
    entries: string[] | undefined,
    options: { configType?: string },
  ) => Promise<string[]>;
};

const config: Config = {
  framework: "@storybook/react-vite",
  stories: ["../src/**/*.stories.tsx"],
  addons: ["@storybook/addon-docs", "@storybook/addon-a11y"],
  core: { disableTelemetry: true, disableWhatsNewNotifications: true },
  // The checklist walks a new Storybook project's author through its setup;
  // a visitor here came to read the components.
  features: {
    sidebarOnboardingChecklist: false,
    menuOnboardingChecklist: false,
  },
  staticDirs: [
    { from: fonts.dir, to: MANAGER_FONTS_AT },
    { from: ICON, to: "/favicon.ico" },
  ],
  managerHead: (head = "") => `${head}\n${fonts.head}`,
  // The canvas, opened in a tab of its own, would otherwise ask the host's
  // root for /favicon.ico, which under the site's base is not Storybook's.
  previewHead: (head = "") =>
    `${head}\n<link rel="icon" href="./favicon.ico" />`,
  // Edge, perf and regression stories: out of the sidebar until its tag
  // filter selects them; their own "!autodocs" keeps them off the docs page.
  tags: { edge: { defaultFilterSelection: "exclude" } },
  // First, so the island has set globalThis.__ORZ_TOOLBAR__ by the time
  // manager.ts, the last entry, reads it.
  managerEntries: async (entries = [], options) => [
    await buildToolbar(options.configType),
    ...entries,
  ],
  viteFinal: (base, { configType }) => {
    // A build runs once and exits, which ends the guard with it; the dev server is left alone.
    if (configType === "PRODUCTION") guardMemory("the Storybook build");
    return mergeConfig(base, {
      // Readable names and each part's data-slot in the build too: a skin's author reads the parts'
      // names here, and the stories that look for a part, as style-probe.ts, do by its slot. The
      // docs site is built as an app is.
      plugins: [
        react(),
        optimizedTailwind(tailwindcss),
        orz({ contracts: CONTRACTS, hash: false, skins: SKINS }),
      ],
      resolve: VITE_SHARED,
    });
  },
};

export default config;
