import { afterglow } from "./themes/afterglow.ts";
import { catppuccin } from "./themes/catppuccin.ts";
import { defaultTheme } from "./themes/default.ts";
import { dracula } from "./themes/dracula.ts";
import { enterpriseAi } from "./themes/enterprise-ai.ts";
import { github } from "./themes/github.ts";
import { gruvbox } from "./themes/gruvbox.ts";
import { monokai } from "./themes/monokai.ts";
import { nord } from "./themes/nord.ts";
import { oneDark } from "./themes/one-dark.ts";
import { picotera } from "./themes/picotera.ts";
import { prohibitorum } from "./themes/prohibitorum.ts";
import { solarized } from "./themes/solarized.ts";
import { tokyoNight } from "./themes/tokyo-night.ts";
import { vs } from "./themes/vs.ts";
import { warmInk } from "./themes/warm-ink.ts";
import { windowsStandard } from "./themes/windows-standard.ts";
import type { Theme } from "./types.ts";

/**
 * Every built-in theme: the default style's, two-palette themes first, then
 * raymond's.
 */
export const builtinThemes: readonly Theme[] = [
  defaultTheme,
  enterpriseAi,
  warmInk,
  picotera,
  solarized,
  vs,
  github,
  catppuccin,
  gruvbox,
  prohibitorum,
  dracula,
  nord,
  tokyoNight,
  oneDark,
  monokai,
  afterglow,
  windowsStandard,
];
